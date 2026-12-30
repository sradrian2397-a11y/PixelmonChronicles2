import {getGachaHistory} from './gachaHistory.js';
import {requiredSql,rewardDecisionOf,unlockLevelOf,rewardAvailability,rewardSeason,rewardProblem as problem} from './gachaRewardState.js';
const validId=v=>typeof v==='string'&&/^\d{1,20}$/.test(v)&&BigInt(v)>0n;
export function validateAdminChange(body){
 if(!validId(body?.userId)||!validId(body?.lineId)||BigInt(body.lineId)>4294967295n||!['restore','claim'].includes(body.action)||typeof body.reason!=='string'||body.reason.trim().length<3||body.reason.trim().length>250)
  throw problem(400,'Selecciona usuario, premio, acción y motivo de 3 a 250 caracteres.');
 return {...body,reason:body.reason.trim()};
}
async function assertAdmin(db,adminId,lock=false){
 const [rows]=await db.execute('SELECT rol FROM users WHERE id=?'+(lock?' FOR UPDATE':''),[adminId]);
 if(rows.length!==1||rows[0].rol!=='administrador')throw problem(403,'Acceso denegado.');
}
export function createGachaAdmin(pool){
 async function users(adminId,query=''){
  await assertAdmin(pool,adminId);
  if(typeof query!=='string'||query.length>100)throw problem(400,'Búsqueda no válida.');
  const q=query.trim().replace(/[!%_]/g,x=>'!'+x);
  const [rows]=await pool.execute("SELECT CAST(id AS CHAR) id,username,minecraftuser FROM users WHERE username LIKE ? ESCAPE '!' OR minecraftuser LIKE ? ESCAPE '!' ORDER BY username LIMIT 50",['%'+q+'%','%'+q+'%']);
  return rows;
 }
 async function history(adminId,userId,query){
  await assertAdmin(pool,adminId);
  if(!validId(userId))throw problem(400,'Selecciona un usuario.');
  const [rows]=await pool.execute('SELECT id FROM users WHERE id=?',[userId]);if(rows.length!==1)throw problem(404,'Usuario no encontrado.');
  return getGachaHistory(pool,userId,query);
 }
 async function change(adminId,body){
  const {userId,lineId,action,reason}=validateAdminChange(body);
  const c=await pool.getConnection();
  try{
   await c.beginTransaction();await assertAdmin(c,adminId,true);
   const [user]=await c.execute('SELECT id FROM users WHERE id=? FOR UPDATE',[userId]);if(user.length!==1)throw problem(404,'Usuario no encontrado.');
   const [rows]=await c.execute(`SELECT l.id,l.state,l.delivered,l.snapshot,l.attempt,l.attempt_at,l.completed_by,o.season_id
     FROM chronicles_shop_order_lines l JOIN chronicles_shop_orders o ON o.id=l.order_id
     WHERE o.user_id=? AND l.id=? AND l.product_id=0 AND ${requiredSql()}
     AND (EXISTS(SELECT 1 FROM chronicles_gacha_rolls g WHERE g.id=o.id AND g.user_id=o.user_id)
       OR EXISTS(SELECT 1 FROM chronicles_weekly_rolls w WHERE w.id=o.id AND w.user_id=o.user_id))
     FOR UPDATE`,[userId,lineId]);
   const row=rows[0];if(rows.length!==1)throw problem(404,'Premio no encontrado para este usuario.');
   const previous=rewardDecisionOf(row);
   // Only untouched prizes: never reopen delivery in progress, delivered or explicitly claimed.
   if(!['rejected','unclaimed','pending'].includes(row.state)||Number(row.delivered)!==0||row.attempt||row.attempt_at||row.completed_by||previous==='claimed')
    throw problem(409,'El premio ya está reclamado, entregado o en proceso. No se puede modificar.');
   const [receipts]=await c.execute('SELECT attempt FROM chronicles_shop_delivery_receipts WHERE line_id=? LIMIT 1',[lineId]);
   if(receipts.length)throw problem(409,'El premio tiene un intento de entrega registrado.');
   if(action==='restore'&&row.state==='unclaimed'&&previous==='undecided')throw problem(409,'El premio ya está disponible para decidir.');
   if(action==='claim'){
    const level=unlockLevelOf(row.snapshot);
    if(level!=null&&rewardAvailability(await rewardSeason(c,row.season_id,true),level).locked)throw problem(409,'El Pokémon todavía supera el nivel permitido. Puedes restaurarlo y esperar su desbloqueo.');
   }
   const next=action==='restore'?'unclaimed':'pending',decision=action==='restore'?'undecided':'claimed';
   const [updated]=await c.execute("UPDATE chronicles_shop_order_lines SET state=?,snapshot=JSON_SET(snapshot,'$.claimDecision',?,'$.claimDecidedAt',DATE_FORMAT(NOW(),'%Y-%m-%d %H:%i:%s')) WHERE id=? AND delivered=0",[next,decision,lineId]);
   if(updated.affectedRows!==1)throw problem(409,'No se pudo guardar el cambio.');
   await c.execute('INSERT INTO chronicles_gacha_admin_audit(line_id,user_id,admin_id,action,previous_state,previous_decision,reason) VALUES(?,?,?,?,?,?,?)',[lineId,userId,String(adminId),action,row.state,previous,reason]);
   await c.commit();return {state:next,decision};
  }catch(e){await c.rollback();throw e;}finally{c.release();}
 }
 return {users,history,change};
}
