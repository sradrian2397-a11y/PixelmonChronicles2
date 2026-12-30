import {pool} from '../config/db.js';
import {getGameplaySeason as getSeason} from '../services/season.service.js';
import {bridgeEnabled} from '../services/shopOrders.js';
import {createGachaService} from '../services/gachaService.js';
import {problem} from '../services/gachaRules.js';
import {CHAMBER_NAMES,chamberDistribution,describeItems,readShopFloors,validateChamberPrize} from '../services/gachaChambers.js';
import {readUltraWeek} from '../services/ultraSpace.js';
import {chamberPreview} from '../services/gachaChamberPreview.js';
import {canTestRewards} from '../services/adminRewardTesting.js';

const gacha=createGachaService({pool,getSeason,bridgeEnabled});
const endpoint=handler=>async(req,res)=>{
 try{await handler(req,res);}catch(e){
  if([400,403,404,409,415].includes(e.status))return res.status(e.status).json({message:e.message});
  if(e.code==='ER_DUP_ENTRY'||e.code==='ER_LOCK_DEADLOCK'||e.code==='ER_LOCK_WAIT_TIMEOUT')return res.status(409).json({message:'Operación concurrente. Reintenta la misma tirada.',retryable:true});
  console.error('[gacha]',e.code||e.name);
  res.status(500).json({message:'No se pudo confirmar la operación. Consulta el historial o reintenta la misma tirada.'});
 }
};
const json=req=>{if(!req.is('application/json'))throw problem(415,'Formato no aceptado.');};
export const rollGacha=endpoint(async(req,res)=>{json(req);res.json(await gacha.roll(req.user.id,req.body));});
export const getMyKeys=endpoint(async(req,res)=>{
 const {state}=await getSeason();
 const [users]=await pool.execute('SELECT rol FROM users WHERE id=?',[req.user.id]);
 const [products]=await pool.query("SELECT p.code,p.unlock_week,p.active,s.active shop_active FROM chronicles_shop_products p JOIN chronicles_shops s ON s.id=p.shop_id WHERE s.code='server' AND s.currency='PC' AND p.delivery='key' AND p.code IN ('key-1','key-2','key-3','key-4')");
 const chambers=Object.fromEntries(products.map(p=>[p.code.slice(4),{week:Number(p.unlock_week),published:Number(p.active)===1&&Number(p.shop_active)===1}]));
 res.json({...await gacha.keys(req.user.id),owner:String(req.user.id),chambers,seasonActive:state.status==='active',progressionWeek:state.progression_week,canTest:canTestRewards(state,users[0]?.rol)});
});
export const previewChamber=endpoint(async(req,res)=>res.json(await chamberPreview({pool,getSeason,userId:req.user.id,keyType:req.params.keyType,testWeek:req.query.testWeek})));
export const getHistory=endpoint(async(req,res)=>res.json({owner:String(req.user.id),rolls:await gacha.history(req.user.id)}));
// Legacy claim tokens were replayable and contained raw commands. Never execute them.
export const claimGacha=endpoint(async(req,res)=>res.status(410).json({message:'La confirmación anterior ya no es válida. Las nuevas tiradas se guardan automáticamente. Recarga la página.'}));
export const getGachaItems=endpoint(async(req,res)=>{
 const [rows]=await pool.query('SELECT * FROM gacha_items ORDER BY key_type,rareza,peso DESC,id');
 const [rates]=await pool.query('SELECT key_type,rareza,weight_bp FROM chronicles_gacha_chamber_rates ORDER BY key_type,rareza');
 const {id:seasonId,state}=await getSeason();
 const [keyProducts]=await pool.query("SELECT p.code,p.unlock_week,p.active,s.active shop_active FROM chronicles_shop_products p JOIN chronicles_shops s ON s.id=p.shop_id WHERE s.code='server' AND s.currency='PC' AND p.delivery='key' AND p.code IN ('key-1','key-2','key-3','key-4')");
 const floors=await readShopFloors(pool);
 const ultraWeek=await readUltraWeek(pool,seasonId);
 const items=describeItems(rows,floors,ultraWeek).map(p=>({...p,odds:Array(6).fill(null)}));
 const chambers=Object.keys(CHAMBER_NAMES).map(Number).map(key=>{
   const prizes=items.filter(p=>p.key_type===key);
   const config=rates.filter(r=>Number(r.key_type)===key);
   const keyProduct=keyProducts.find(p=>p.code==='key-'+key);
   const keyPublished=Number(keyProduct?.active)===1&&Number(keyProduct?.shop_active)===1;
   const weeks=[];
   for(let week=1;week<=6;week++){
    try{
     if(!keyPublished||week<Number(keyProduct.unlock_week)){
      for(const p of prizes)p.odds[week-1]=0;
      weeks.push({week,error:!keyPublished?'Llave sin publicar.':'Cámara cerrada hasta la semana '+keyProduct.unlock_week});continue;
     }
     const d=chamberDistribution(prizes,config,week);
     for(const p of prizes)p.odds[week-1]=d.odds.get(String(p.id))||0;
     weeks.push({week,rarities:d.rarities});
    }catch(e){if(e.status!==409)throw e;weeks.push({week,error:e.message});}
   }
   return {key_type:key,name:CHAMBER_NAMES[key],rates:config,weeks,keyWeek:keyProduct?Number(keyProduct.unlock_week):null,keyPublished:Number(keyProduct?.active)===1&&Number(keyProduct?.shop_active)===1};
 });
 res.json({items,chambers,week:state.status==='finished'?6:state.progression_week||1,ultraWeek});
});
export const manageGachaItem=endpoint(async(req,res)=>{
 json(req);const p=validateChamberPrize(req.body);
 const args=[p.name,p.rareza,p.peso,p.imagen,p.comando_mc,p.key_type,p.unlock_week,p.enabled];
 if(p.id!==null){
  const [r]=await pool.execute('UPDATE gacha_items SET name=?,rareza=?,peso=?,imagen=?,comando_mc=?,key_type=?,unlock_week=?,enabled=? WHERE id=?',[...args,p.id]);
  if(!r.affectedRows)throw problem(404,'Premio no encontrado.');
 }else await pool.execute('INSERT INTO gacha_items(name,rareza,peso,imagen,comando_mc,key_type,unlock_week,enabled) VALUES(?,?,?,?,?,?,?,?)',args);
 res.json({message:'Premio guardado.'});
});
export const deleteGachaItem=endpoint(async(req,res)=>{
 const id=Number(req.params.id);
 if(!Number.isSafeInteger(id)||id<1||id>2147483647)throw problem(400,'Identificador inválido.');
 const [r]=await pool.execute('DELETE FROM gacha_items WHERE id=?',[id]);
 if(!r.affectedRows)throw problem(404,'Premio no encontrado.');
 res.json({message:'Premio eliminado del catálogo.'});
});
