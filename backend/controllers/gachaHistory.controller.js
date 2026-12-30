import {pool} from '../config/db.js';
import {getGachaHistory} from '../services/gachaHistory.js';
export async function historyPage(req,res){
 try{res.json(await getGachaHistory(pool,req.user.id,req.query));}
 catch(e){
  if(e.status===400)return res.status(400).json({message:e.message});
  console.error('[gacha history]',e.code||e.name);
  res.status(500).json({message:'No se pudo cargar el historial.'});
 }
}
