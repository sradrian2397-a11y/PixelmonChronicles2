import {pool} from '../config/db.js';
import {getGameplaySeason as getSeason} from '../services/season.service.js';
import {enabled} from '../services/shopOrders.js';
import {createWeeklyGacha} from '../services/weeklyGacha.js';
const weekly=createWeeklyGacha({pool,getSeason,checkoutEnabled:enabled});
const endpoint=fn=>async(req,res)=>{
 try{res.json(await fn(req));}catch(e){
  if([400,403,404,409,415].includes(e.status))return res.status(e.status).json({message:e.message});
  if(['ER_DUP_ENTRY','ER_LOCK_DEADLOCK','ER_LOCK_WAIT_TIMEOUT'].includes(e.code))return res.status(409).json({message:'Reintenta la misma invocación.',retryable:true});
  console.error('[weekly gacha]',e.code||e.name);return res.status(500).json({message:'No se pudo confirmar. Recupera la misma invocación.'});
 }
};
const json=req=>{if(!req.is('application/json'))throw Object.assign(Error('Formato no aceptado.'),{status:415});};
export const weeklyStatus=endpoint(req=>weekly.status(req.user.id));
export const weeklyRoll=endpoint(req=>{json(req);return weekly.roll(req.user.id,req.body);});
export const weeklyGrant=endpoint(req=>{json(req);return weekly.grant(req.user.id,req.body);});
