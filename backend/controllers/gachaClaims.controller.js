import {pool} from '../config/db.js';
import {createGachaClaims} from '../services/gachaClaims.js';
const decide=createGachaClaims(pool);
export async function rewardDecision(req,res){
 try{
  if(!req.is('application/json'))return res.status(415).json({message:'Formato no aceptado.'});
  res.json(await decide(req.user.id,req.body));
 }catch(e){
  if([400,403,404,409].includes(e.status))return res.status(e.status).json({message:e.message});
  if(['ER_LOCK_DEADLOCK','ER_LOCK_WAIT_TIMEOUT'].includes(e.code))return res.status(409).json({message:'Operación concurrente. Vuelve a intentarlo.'});
  console.error('[gacha rewards]',e.code||e.name);
  res.status(500).json({message:'No se pudo confirmar la decisión. Actualiza las recompensas o reintenta.'});
 }
}
