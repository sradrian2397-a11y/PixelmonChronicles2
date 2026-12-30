import { pool } from '../config/db.js';
import { getSeason, getGameplaySeason } from './season.service.js';
import { localDate } from './seasonCalendar.js';
import { streakVisibility, visibleStreakRewards } from './streakVisibility.js';
import { ITEMS, readReward, rewardText, validateReward } from './streakCatalog.js';

import {canTestRewards} from './adminRewardTesting.js';
import {bridgeEnabled} from './shopOrders.js';
import {assertDailyEngines,lockDailyIdentity,queueDaily,dailyOrderIdentity,dailyDeliveryStatuses} from './streakDelivery.js';

const fail = (status,message) => Object.assign(new Error(message),{status});
async function canonicalUser(db,userId,admin=false) {
  const [rows]=await db.execute('SELECT CAST(id AS CHAR) AS id, rol FROM users WHERE id = ?', [userId]);
  if (rows.length!==1) throw fail(401,'Sesión inválida.');
  if (admin && rows[0].rol!=='administrador') throw fail(403,'Acceso denegado.');
  return rows[0].id;
}
async function progress(db,seasonId,userId,lock=false) {
  const [rows]=await db.execute(`SELECT days_count, DATE_FORMAT(last_visit, '%Y-%m-%d') AS last_visit
    FROM chronicles_streak_progress WHERE season_id=? AND user_id=?`+(lock?' FOR UPDATE':''),[seasonId,userId]);
  return rows[0] || {days_count:0,last_visit:null};
}
// GET /auth/account is read-only. Visits are recorded via guarded POST and login.
export async function readVisitProgress(userId) {
  const user=await canonicalUser(pool,userId);
  const {id}=await getSeason();
  return progress(pool,id,user);
}
export async function recordVisit(userId) {
  const user=await canonicalUser(pool,userId);
  const {id,state}=await getSeason();
  if (state.status==='active') {
    // Solo una vez por fecha de Madrid; un acceso atrasado nunca retrocede el contador.
    await pool.execute(`INSERT INTO chronicles_streak_progress (season_id,user_id,days_count,last_visit)
      VALUES (?,?,1,?) ON DUPLICATE KEY UPDATE
      days_count=IF(last_visit IS NULL OR last_visit<VALUES(last_visit), LEAST(days_count+1,?), days_count),
      last_visit=IF(last_visit IS NULL OR last_visit<VALUES(last_visit), VALUES(last_visit),last_visit)`,
      [id,user,state.today,state.duration_days]);
  }
  return progress(pool,id,user);
}
export async function playerStreak(userId) {
  const user=await canonicalUser(pool,userId);
  const {id,state}=await getGameplaySeason();
  const p=await progress(pool,id,user);
  const days=state.demo?state.day:Number(p.days_count);
  const visibility=streakVisibility(state,days);
  const rewards=await visibleStreakRewards(pool,id,visibility.revealedThrough);
  const [claims]=await pool.execute('SELECT day_number,status,reward_data FROM chronicles_streak_claims WHERE season_id=? AND user_id=? ORDER BY day_number',[id,user]);
  const [roles]=await pool.execute('SELECT rol FROM users WHERE id=?',[user]);
  const canTest=canTestRewards(state,roles[0]?.rol);
  const idFor=day=>dailyOrderIdentity(id,user,Number(day)).id;
  const testId=dailyOrderIdentity(id,user,1,true).id;
  const statuses=await dailyDeliveryStatuses(pool,user,[...claims.map(c=>idFor(c.day_number)),...(canTest?[testId]:[])]);
  const testReward=canTest?(await pool.execute('SELECT reward_data FROM chronicles_streak_rewards WHERE season_id=? AND day_number=1',[id]))[0][0]:null;
  return {
    canTest, testStatus:canTest?statuses.get(testId)||null:null,
    testReward: testReward?rewardText(testReward.reward_data):null,
    season:state, currentStreak:days, lastVisit:p.last_visit, ...visibility,
    claimedRewards:claims.map(c=>Number(c.day_number)),
    claims:claims.map(c=>({day:Number(c.day_number),status:statuses.get(idFor(c.day_number))||(c.status==='delivered'?'delivered':'legacy'),reward_text:readReward(c.reward_data).text})),
    rewardsConfig:rewards.map(r=>({day:Number(r.day_number),reward_text:rewardText(r.reward_data)}))
  };
}
export async function claimReward(userId,day,test=false) {
  if (!Number.isInteger(day) || day<1 || day>366) throw fail(400,'Día inválido.');
  if(typeof test!=='boolean'||(test&&day!==1))throw fail(400,'Prueba diaria inválida.');
  await assertDailyEngines(pool);
  const db=await pool.getConnection();
  try {
    await db.beginTransaction();
    const u=await lockDailyIdentity(db,userId),user=String(u.id);
    const {id,state}=await getGameplaySeason(db,true);
    if(test){
      if(!canTestRewards(state,u.rol))throw fail(403,'Prueba diaria no autorizada.');
      const [rows]=await db.execute('SELECT reward_data FROM chronicles_streak_rewards WHERE season_id=? AND day_number=1 FOR UPDATE',[id]);
      if(rows.length!==1)throw fail(409,'El día 1 no está configurado.');
      await queueDaily(db,{u,seasonId:id,day:1,raw:rows[0].reward_data,test:true,bridgeEnabled});
      await db.commit();
    }else{
    if (state.status!=='active') throw fail(409,'Solo puedes reclamar durante la temporada.');
    const p=await progress(db,id,user,true);
    if (day>state.duration_days || day>(state.demo?state.day:Number(p.days_count))) throw fail(409,'Todavía no has desbloqueado este día.');
    const [existing]=await db.execute('SELECT id FROM chronicles_streak_claims WHERE season_id=? AND user_id=? AND day_number=?',[id,user,day]);
    if (existing.length===0) {
      const [rows]=await db.execute('SELECT reward_data FROM chronicles_streak_rewards WHERE season_id=? AND day_number=? FOR UPDATE',[id,day]);
      if (rows.length!==1) throw fail(409,'Este día todavía no tiene una recompensa configurada.');
      if (localDate()!==state.today) throw fail(409,'Ha cambiado el día. Reintenta la operación.');
      const result=await queueDaily(db,{u,seasonId:id,day,raw:rows[0].reward_data,bridgeEnabled});
      if(result.replayed)throw fail(409,'La recompensa ya tiene una entrega registrada; requiere revisión.');
      const data=result.data;
      await db.execute('INSERT INTO chronicles_streak_claims (season_id,user_id,day_number,reward_data,status) VALUES (?,?,?,?,?)',
        [id,user,day,JSON.stringify(data),data.items.length?'pending':'delivered']);
    }
    await db.commit();
    }
  } catch(e) { await db.rollback(); throw e; } finally { db.release(); }
  return playerStreak(userId);
}
export async function adminStreak(userId) {
  await canonicalUser(pool,userId,true);
  const {id,state}=await getSeason();
  const [rows]=await pool.execute('SELECT day_number,reward_data FROM chronicles_streak_rewards WHERE season_id=? ORDER BY day_number',[id]);
  return {season:state, items:ITEMS, rewards:rows.map(r=>({day:Number(r.day_number),reward_data:readReward(r.reward_data),reward_text:rewardText(r.reward_data)}))};
}
export async function saveReward(userId,day,raw) {
  let reward;
  try { reward=validateReward(day,raw); } catch(e) { throw fail(400,e.message); }
  const db=await pool.getConnection();
  try {
    await db.beginTransaction();
    await canonicalUser(db,userId,true);
    const {id,state}=await getSeason(db,true);
    if (!state.can_edit || (state.start_date && state.start_date<=localDate())) throw fail(409,'El catálogo queda bloqueado al iniciar la temporada.');
    await db.execute(`INSERT INTO chronicles_streak_rewards (season_id,day_number,reward_data) VALUES (?,?,?)
      ON DUPLICATE KEY UPDATE reward_data=VALUES(reward_data)`,[id,day,JSON.stringify(reward)]);
    await db.commit();
  } catch(e) { await db.rollback(); throw e; } finally { db.release(); }
  return adminStreak(userId);
}
