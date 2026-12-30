import {requiredSql,undecidedSql,rewardDecisionOf,unlockLevelOf,rewardAvailability,rewardSeason,rewardProblem as problem} from './gachaRewardState.js';
export function validateDecision(body){
 if(!body||!['claim','reject'].includes(body.action)||!Array.isArray(body.lineIds)||!body.lineIds.length||body.lineIds.length>100)throw problem(400,'Selecciona entre 1 y 100 premios.');
 const ids=body.lineIds.map(v=>{
  if(typeof v!=='string'||!/^\d{1,10}$/.test(v)||BigInt(v)<1n||BigInt(v)>4294967295n)throw problem(400,'Premio no válido.');
  return String(BigInt(v));
 });
 if(new Set(ids).size!==ids.length)throw problem(400,'Premios duplicados.');
 return {action:body.action,ids};
}
export function createGachaClaims(pool){
 return async function decide(userId,body){
  const {action,ids}=validateDecision(body),uid=String(userId),target=action==='claim'?'pending':'rejected',decision=action==='claim'?'claimed':'rejected',sqlIds=ids.map(()=>'?').join(',');
  const c=await pool.getConnection();
  try{
   await c.beginTransaction();
   const [user]=await c.execute('SELECT id FROM users WHERE id=? FOR UPDATE',[uid]);
   if(user.length!==1)throw problem(403,'Usuario no válido.');
   const [rows]=await c.execute(`SELECT l.id,l.state,l.delivered,l.snapshot,o.season_id
    FROM chronicles_shop_order_lines l JOIN chronicles_shop_orders o ON o.id=l.order_id
    WHERE o.user_id=? AND l.id IN (${sqlIds}) AND l.product_id=0
    AND ${requiredSql()}
    AND (EXISTS(SELECT 1 FROM chronicles_gacha_rolls g WHERE g.id=o.id AND g.user_id=o.user_id)
     OR EXISTS(SELECT 1 FROM chronicles_weekly_rolls w WHERE w.id=o.id AND w.user_id=o.user_id))
    ORDER BY l.id FOR UPDATE`,[uid,...ids]);
   if(rows.length!==ids.length)throw problem(404,'Algún premio no existe o no te pertenece.');
   const seasons=new Map(),changes=[];
   for(const r of rows){
    const snap=typeof r.snapshot==='string'?JSON.parse(r.snapshot):r.snapshot;
    if(action==='reject'&&[true,'true'].includes(snap?.claimOnly))throw problem(409,'Los premios de objetos se conservan hasta reclamarlos; no se pueden rechazar.');
    const old=rewardDecisionOf(r);
    if(old===decision)continue; // idempotent retry of an explicit decision
    if(old!=='undecided'||r.state!=='unclaimed'||Number(r.delivered)!==0)throw problem(409,'Algún premio ya tiene una decisión distinta o no está disponible. Actualiza la lista.');
    if(action==='claim'){
     const level=unlockLevelOf(r.snapshot);
     if(level!=null){
      if(!seasons.has(r.season_id))seasons.set(r.season_id,await rewardSeason(c,r.season_id,true));
      const availability=rewardAvailability(seasons.get(r.season_id),level);
      if(availability.locked)throw problem(409,'Algún Pokémon necesita nivel '+level+' para poder reclamarlo. Conserva el premio hasta su desbloqueo.');
     }
    }
    changes.push(String(r.id));
   }
   if(changes.length){
    const [updated]=await c.execute(`UPDATE chronicles_shop_order_lines l SET state=?,snapshot=JSON_SET(snapshot,'$.claimDecision',?,'$.claimDecidedAt',DATE_FORMAT(NOW(),'%Y-%m-%d %H:%i:%s')) WHERE id IN (${changes.map(()=>'?').join(',')}) AND ${undecidedSql()}`,[target,decision,...changes]);
    if(updated.affectedRows!==changes.length)throw problem(409,'La decisión no pudo guardarse completamente. Reintenta.');
   }
   await c.commit();
   return {action,count:ids.length,changed:changes.length};
  }catch(e){await c.rollback();throw e;}finally{c.release();}
 };
}
