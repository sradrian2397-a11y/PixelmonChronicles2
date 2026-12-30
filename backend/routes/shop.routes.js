import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { pool } from '../config/db.js';
import { verifyToken, verifyAdmin } from '../middlewares/auth.middleware.js';
import { getGameplaySeason as getSeason } from '../services/season.service.js';
import { available, normalizeProduct, normalizeShop } from '../services/shopRules.js';
import {previewGive,isVerifiedItem} from '../services/itemDelivery.js';
import {validateCart,createCartQuote,earnsHonorBall} from '../services/cartQuote.js';
import {checkout,orders,groupedOrders,manualComplete,manualReserve,enabled,bridgeEnabled,hashQuote} from '../services/shopOrders.js';
import {medallionAllowance,assertMedallionAllowance,isMedallion} from '../services/weeklyPurchaseLimit.js';
import {seasonPurchaseAllowances,assertSeasonPurchaseAllowance} from '../services/shopSeasonAllowance.js';
import {deleteShopProduct} from '../services/shopProductDeletion.js';
const router=Router();
router.use((req,res,next)=>{res.set('Cache-Control','private, no-store');res.vary('Cookie');next();});
router.use(verifyToken);
const safe=handler=>async(req,res)=>{
  try{await handler(req,res);}catch(e){
    if(['ER_DUP_ENTRY','ER_LOCK_DEADLOCK','ER_LOCK_WAIT_TIMEOUT'].includes(e.code))return res.status(409).json({message:'Operación concurrente. Recupera la misma compra.',retryable:true});
    if([400,403,404,409,415].includes(e.status))return res.status(e.status).json({message:e.message});
    console.error('[shops]',e.code||e.name);
    res.status(500).json({message:'No se pudieron cargar o guardar los datos de las tiendas.'});
  }
};
const error=(status,message)=>Object.assign(new Error(message),{status});
function idParam(req){const i=Number(req.params.id);if(!Number.isSafeInteger(i)||i<1)throw error(400,'Identificador inválido.');return i;}
function json(req){if(!req.is('application/json'))throw error(415,'Formato no aceptado.');}
const parse=row=>({...row,active:Boolean(row.active),shop_active:Boolean(row.shop_active),components:typeof row.components==='string'?JSON.parse(row.components):row.components});
const productSql='SELECT p.*,s.code AS shop_code,s.name AS shop_name,s.currency,s.active AS shop_active FROM chronicles_shop_products p JOIN chronicles_shops s ON s.id=p.shop_id';
async function wallet(userId){
  const [u]=await pool.execute('SELECT u.discordid,(SELECT COUNT(*) FROM users v WHERE v.discordid=u.discordid) AS matches_count FROM users u WHERE u.id=?',[userId]);
  if(!u[0]?.discordid||Number(u[0].matches_count)!==1)return null;
  const [r]=await pool.execute('SELECT CAST(pokedolares AS CHAR) AS PD,CAST(pokecoins AS CHAR) AS PC FROM coins WHERE id=? LIMIT 2',[u[0].discordid]);
  return r.length===1?r[0]:null;
}
router.get('/',safe(async(req,res)=>{
  const [{id:seasonId,state:season},[shops],[products],[favorites],balance,[evolutions]]=await Promise.all([
    getSeason(),pool.query('SELECT id,code,name,currency,description FROM chronicles_shops WHERE active=1 ORDER BY id'),
    pool.query(productSql+' WHERE p.active=1 AND p.price>0 AND s.active=1 ORDER BY p.id'),
    pool.execute('SELECT product_id FROM chronicles_shop_favorites WHERE user_id=?',[String(req.user.id)]),wallet(req.user.id),
    pool.query('SELECT DISTINCT i.registry_id, COALESCE(p.nombre_espanol,p.nombre_original) AS pokemon_from,COALESCE(d.nombre_espanol,d.nombre_original) AS pokemon_to FROM pdx_pokemon_evoluciones e JOIN pdx_item_variants v ON v.id=e.item_variant_id JOIN pdx_items i ON i.id=v.item_id JOIN pdx_pokemon_forms f ON f.id=e.form_id JOIN pdx_pokemon p ON p.id=f.pokemon_id JOIN pdx_pokemon d ON d.id=e.destino_pokemon_id')
  ]);
  const [[identity]]=await pool.execute('SELECT minecraftuuid FROM users WHERE id=?',[req.user.id]);
  const allowance=await medallionAllowance(pool,{userId:req.user.id,minecraftuuid:identity?.minecraftuuid});
  const seasonLimits=await seasonPurchaseAllowances(pool,{seasonId,userId:req.user.id,minecraftuuid:identity?.minecraftuuid},products);
  const favoriteIds=new Set(favorites.map(f=>f.product_id));
  const evolutionMap=new Map();for(const e of evolutions){const list=evolutionMap.get(e.registry_id)||[];list.push(e.pokemon_from,e.pokemon_to);evolutionMap.set(e.registry_id,list);}
  res.json({season,shops,products:products.map(row=>{
    const p=parse(row);
    const {components,delivery,player_limit,registry_id,...publicFields}=p;
    return {...publicFields,registry_id,...(isMedallion(p)?{weeklyPurchase:allowance}:{}),...(seasonLimits.has(Number(p.id))?{seasonPurchase:seasonLimits.get(Number(p.id))}:{}),honor_ball_bonus:earnsHonorBall(p),evolution_pokemon:[...new Set(evolutionMap.get(registry_id)||[])],available:available(p,season)&&(p.delivery!=='item'||isVerifiedItem(p.registry_id,p.components)),favorite:favoriteIds.has(p.id)};
  }),wallet:balance,checkoutEnabled:enabled(),itemDeliveryEnabled:bridgeEnabled()});
}));
// Server-side quote only: no money movements or game commands.
router.post('/cart/quote',safe(async(req,res)=>{
  json(req);const lines=validateCart(req.body?.lines);
  const ids=[...new Set(lines.map(l=>l.id))];
  const [{id:seasonId,state:season},[products]]=await Promise.all([
    getSeason(),pool.execute(productSql+' WHERE p.id IN ('+ids.map(()=>'?').join(',')+')',ids)
  ]);
  const q=createCartQuote(lines,products.map(parse),season);
  if(products.some(p=>isMedallion(p)||p.player_limit!=null)){
    const [[identity]]=await pool.execute('SELECT minecraftuuid FROM users WHERE id=?',[req.user.id]);
    if(products.some(isMedallion))assertMedallionAllowance(q,await medallionAllowance(pool,{userId:req.user.id,minecraftuuid:identity?.minecraftuuid}));
    assertSeasonPurchaseAllowance(q,await seasonPurchaseAllowances(pool,{seasonId,userId:req.user.id,minecraftuuid:identity?.minecraftuuid},products));
  }
  res.json({totals:q.totals,lines:q.lines.map(({delivery,...line})=>line),checkoutEnabled:enabled(),quote:hashQuote(q)});
}));
router.post('/cart/checkout',safe(async(req,res)=>{json(req);res.json(await checkout(req.user.id,req.body));}));
router.get('/orders',safe(async(req,res)=>res.json(req.query.grouped==='1'?await groupedOrders(req.user.id,req.query.page):await orders(req.user.id))));
router.put('/favorites/:id',safe(async(req,res)=>{
  json(req);const id=idParam(req);
  if(typeof req.body.favorite!=='boolean')throw error(400,'Favorito inválido.');
  if(req.body.favorite){
    const [r]=await pool.execute(productSql+' WHERE p.id=? AND p.active=1 AND s.active=1',[id]);
    if(!r.length)throw error(404,'Producto no disponible.');
    await pool.execute('INSERT INTO chronicles_shop_favorites(user_id,product_id) VALUES(?,?) ON DUPLICATE KEY UPDATE product_id=VALUES(product_id)',[String(req.user.id),id]);
  }else await pool.execute('DELETE FROM chronicles_shop_favorites WHERE user_id=? AND product_id=?',[String(req.user.id),id]);
  res.json({favorite:req.body.favorite});
}));
router.use('/admin',verifyAdmin,async(req,res,next)=>{
  try{
    const [r]=await pool.execute('SELECT rol FROM users WHERE id=?',[req.user.id]);
    if(r[0]?.rol!=='administrador')return res.status(403).json({message:'Acceso denegado.'});
    next();
  }catch(e){console.error('[shops]',e.code||e.name);res.status(500).json({message:'No se pudo comprobar el permiso.'});}
});
router.get('/admin',safe(async(req,res)=>{
  const [[shops],[products],{state:season}]=await Promise.all([pool.query('SELECT * FROM chronicles_shops ORDER BY id'),pool.query(productSql+' ORDER BY p.id'),getSeason()]);
  res.json({shops:shops.map(s=>({...s,active:Boolean(s.active)})),products:products.map(p=>({...parse(p),delivery_verified:p.delivery!=='item'||isVerifiedItem(p.registry_id,p.components),available:available(p,season)&&(p.delivery!=='item'||isVerifiedItem(p.registry_id,p.components))})),season});
}));
router.get('/admin/orders',safe(async(req,res)=>res.json((await orders(req.user.id,true)).map(r=>({...r,reservedByMe:String(r.completed_by)===String(req.user.id)})))));
router.post('/admin/orders/:id/reserve',safe(async(req,res)=>{json(req);res.json(await manualReserve(idParam(req),req.user.id));}));
router.post('/admin/orders/:id/complete',safe(async(req,res)=>{json(req);if(req.body?.confirmed!==true)throw error(400,'Confirma que el servicio se ha entregado en el juego.');res.json(await manualComplete(idParam(req),req.user.id));}));
router.get('/admin/items',safe(async(req,res)=>{
  const q=typeof req.query.q==='string'?req.query.q.trim().slice(0,100):'';
  if(q.length<2)return res.json([]);
  const [r]=await pool.execute(`SELECT i.registry_id,COALESCE(v.nombre_espanol,v.nombre_original,i.nombre_espanol,i.nombre_original,i.registry_id) AS name,
  i.descripcion_es AS description,v.componentes AS components,v.sprite AS image
  FROM pdx_items i JOIN pdx_item_variants v ON v.item_id=i.id
  WHERE LOCATE(?,i.registry_id)>0 OR LOCATE(?,i.nombre_espanol)>0 OR LOCATE(?,v.nombre_espanol)>0 OR LOCATE(?,v.nombre_original)>0
  ORDER BY i.registry_id,v.id LIMIT 40`,[q,q,q,q]);
  const parsed=r.map(v=>({...v,components:typeof v.components==='string'?JSON.parse(v.components):v.components}));
  const ids=[...new Set(parsed.map(v=>v.registry_id))];
  if(!ids.length)return res.json([]);
  const [images]=await pool.execute("SELECT registry_id,components,image FROM chronicles_shop_products WHERE registry_id IN ("+ids.map(()=>"?").join(",")+") AND image<>'' ORDER BY active DESC,id",ids);
  const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
  const key=(id,c)=>id+'|'+JSON.stringify(canonical(typeof c==='string'?JSON.parse(c):c||{}));
  const map=new Map();
  for(const p of images){const k=key(p.registry_id,p.components);if(!map.has(k))map.set(k,p.image);}
  res.json(parsed.map(v=>({...v,shop_image:map.get(key(v.registry_id,v.components))||''})));
}));
router.post('/admin/item-preview',safe(async(req,res)=>{
  json(req);
  res.json({command:previewGive(req.body?.registry_id,req.body?.components)});
}));
router.post('/admin/stores',safe(async(req,res)=>{
  json(req);const p=normalizeShop(req.body);
  if(p.currency!=='PD')throw error(400,'Las nuevas tiendas utilizan Pokédólares.');
  await pool.execute('INSERT INTO chronicles_shops(code,name,currency,description,active) VALUES(?,?,?,?,?)',['mod-'+randomUUID(),p.name,p.currency,p.description,p.active]);
  res.status(201).json({message:'Tienda creada.'});
}));
router.put('/admin/stores/:id',safe(async(req,res)=>{
  json(req);const id=idParam(req),p=normalizeShop(req.body);
  const [r]=await pool.execute('SELECT currency FROM chronicles_shops WHERE id=?',[id]);
  if(!r.length)throw error(404,'Tienda no encontrada.');
  if(r[0].currency!==p.currency)throw error(400,'La moneda de la tienda no puede cambiar.');
  await pool.execute('UPDATE chronicles_shops SET name=?,description=?,active=? WHERE id=?',[p.name,p.description,p.active,id]);
  res.json({message:'Tienda guardada.'});
}));
const fields=['shop_id','name','description','category','subcategory','registry_id','components','image','price','discount5','discount10','unlock_week','active','player_limit','delivery'];
async function saveProduct(req,res,editing){
  json(req);const p=normalizeProduct(req.body);
  const [store]=await pool.execute('SELECT id,currency FROM chronicles_shops WHERE id=?',[p.shop_id]);
  if(!store.length)throw error(400,'Tienda no válida.');
  if(p.delivery==='key' && store[0].currency!=='PC')throw error(400,'Las llaves pertenecen a la tienda del servidor.');
  if(editing){
    const id=idParam(req);
    const [r]=await pool.execute('SELECT shop_id,registry_id,components,move_generation,delivery FROM chronicles_shop_products WHERE id=?',[id]);
    if(!r.length)throw error(404,'Producto no encontrado.');
    // Las MT importadas conservan identificador y componentes para mantener su metadato.
    const old=r[0]; const oldComp=typeof old.components==='string'?JSON.parse(old.components):old.components;
    if((old.move_generation||(old.delivery==='item'&&isVerifiedItem(old.registry_id,oldComp))) &&
       (p.delivery!=='item'||p.registry_id!==old.registry_id||!isVerifiedItem(p.registry_id,p.components)||previewGive(p.registry_id,p.components)!==previewGive(old.registry_id,oldComp)))
      throw error(400,'Crea otro producto si quieres cambiar la identidad del objeto.');
    await pool.execute('UPDATE chronicles_shop_products SET '+fields.map(f=>f+'=?').join(',')+' WHERE id=?',[...fields.map(f=>p[f]),id]);
  }else await pool.execute('INSERT INTO chronicles_shop_products(code,'+fields.join(',')+') VALUES('+Array(fields.length+1).fill('?').join(',')+')',['custom-'+randomUUID(),...fields.map(f=>p[f])]);
  res.status(editing?200:201).json({message:'Producto guardado.'});
}
router.post('/admin/products',safe((req,res)=>saveProduct(req,res,false)));
router.put('/admin/products/:id',safe((req,res)=>saveProduct(req,res,true)));
router.delete('/admin/products/:id',safe(async(req,res)=>{
  res.json(await deleteShopProduct(pool,idParam(req)));
}));
export default router;
