import {readFileSync} from 'node:fs';
import {normalizeProduct} from './shopRules.js';
import {matches,plan as previous} from './economyV115.js';
export const catalog=JSON.parse(readFileSync(new URL('../data/shop-catalog-v11-5-1.json',import.meta.url),'utf8'));
const fail=message=>{throw Error(message);};
const forbidden=/diamond|netherite|ancient_debris|nether_star|spawn_egg|command_block|structure_block|barrier|bedrock|elytra|totem|enchanted|trial_key|heavy_core|mace|trident|dragon_egg|beacon|spawner|tnt|shulker_box|end_crystal|budding_amethyst|emerald|golden_apple|reinforced_deepslate/;
const query=async(c,sql,args=[])=>{const [r]=await c.execute(sql,args);return r;};
const one=(items,label)=>items.length===1?items[0]:fail('Fila ausente o duplicada: '+label);
const assertMatch=(row,expected,label)=>{if(!matches(row,expected))fail('BASE DISTINTA: '+label);};
export function validateCatalog(p=catalog){
 if(p.products.length!==948||p.products.filter(x=>x.before).length!==11||p.modImages.length!==39)fail('Catálogo incompleto.');
 const ids=new Set(),codes=new Set();
 for(const {before,after} of p.products){
  const reg=after.registry_id;
  if(!/^minecraft:[a-z0-9_]+$/.test(reg)||forbidden.test(reg)||ids.has(reg)||codes.has(after.code)||after.delivery!=='item'||after.active!==1||after.image!=='/img/shops/minecraft/'+reg.split(':')[1]+'.png'||after.npc_price!==null||Object.keys(after.components).length)fail('Artículo no permitido: '+reg);
  ids.add(reg);codes.add(after.code);
  if(before&&(before.shop_id!==2||before.active!==0||before.registry_id!==reg||before.code!==after.code||before.price!==null))fail('Borrador no verificable: '+reg);
  if(!before&&!/^v1151-[a-z0-9-]+$/.test(after.code))fail('Código de producto inválido.');
  normalizeProduct({...after,shop_id:2,active:true});
 }
 for(const {shop,before,image} of p.modImages){
  const old=previous.products.find(x=>x.shop===shop&&x.code===before.code);
  if(!old||old.image||!matches(old,before)||image!=='/img/shops/mods/'+before.registry_id.replace(':','/')+'.png')fail('Cambio de imagen no permitido: '+before.code);
 }
 return true;
}
export async function planCatalogChanges(c,p=catalog){
 validateCatalog(p);
 const season=one(await query(c,'SELECT id,code,name,start_date,duration_days,ultraspace_week,demo_week FROM chronicles_seasons WHERE code=? FOR UPDATE',[previous.season.code]),'temporada');
 assertMatch(season,previous.season,'temporada (preparación y demo desactivada)');
 const shops=await query(c,'SELECT id,code,name,currency,description,active FROM chronicles_shops FOR UPDATE');
 const mc=one(shops.filter(x=>x.code==='minecraft'),'tienda Minecraft');assertMatch(mc,p.minecraftShop,'tienda Minecraft');
 const rows=await query(c,'SELECT * FROM chronicles_shop_products FOR UPDATE');
 const changes={activate:[],insert:[],images:[]};
 for(const {before,after} of p.products){
  const same=rows.filter(r=>Number(r.shop_id)===Number(mc.id)&&(r.code===after.code||r.registry_id===after.registry_id));
  if(before){
   const row=one(same,after.registry_id);assertMatch(row,{id:before.id,shop_id:before.shop_id,code:after.code,registry_id:after.registry_id},after.registry_id);
   if(matches(row,after))continue;
   assertMatch(row,before,after.registry_id);changes.activate.push({id:before.id,after});
  }else if(same.length){assertMatch(one(same,after.registry_id),after,after.registry_id);}
  else changes.insert.push({shop_id:Number(mc.id),...after});
 }
 for(const {shop,before,image} of p.modImages){
  const s=one(shops.filter(x=>x.code===shop),'tienda '+shop);
  const expected=previous.shops.find(x=>x.after.code===shop);assertMatch(s,expected.after,'tienda '+shop);
  const row=one(rows.filter(r=>Number(r.shop_id)===Number(s.id)&&r.code===before.code),before.code);
  if(matches(row,{...before,image}))continue;
  assertMatch(row,before,before.code);changes.images.push({id:Number(row.id),image});
 }
 return {changes};
}
const dbValue=(k,v)=>k==='components'?JSON.stringify(v):v;
export async function applyCatalogChanges(c,{changes}){
 for(const {id,after} of changes.activate){
  const f=Object.keys(after);const [r]=await c.execute('UPDATE chronicles_shop_products SET '+f.map(k=>k+'=?').join(',')+' WHERE id=?',[...f.map(k=>dbValue(k,after[k])),id]);
  if(r.affectedRows!==1)fail('Borrador no actualizado: '+id);
 }
 for(const p of changes.insert){
  const f=Object.keys(p);const [r]=await c.execute('INSERT INTO chronicles_shop_products ('+f.join(',')+') VALUES ('+f.map(()=>'?').join(',')+')',f.map(k=>dbValue(k,p[k])));
  if(r.affectedRows!==1)fail('Producto no insertado: '+p.code);
 }
 for(const {id,image} of changes.images){const [r]=await c.execute('UPDATE chronicles_shop_products SET image=? WHERE id=?',[image,id]);if(r.affectedRows!==1)fail('Imagen no actualizada: '+id);}
}
