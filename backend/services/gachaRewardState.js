import {calendarWithDemo,demoProjection,gameplayState} from './demoWeek.js';
const parse=v=>typeof v==='string'?JSON.parse(v):v;
export const rewardProblem=(status,message)=>Object.assign(Error(message),{status});
// This check prevents a permissive SQL connection from silently persisting an invalid ENUM value.
export async function ensureRewardSchema(db){
 const [rows]=await db.execute("SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chronicles_shop_order_lines' AND COLUMN_NAME='state'");
 const type=rows[0]?.COLUMN_TYPE||'';
 if(!["'unclaimed'","'rejected'"].every(v=>type.includes(v)))throw rewardProblem(409,'Falta la migración de recompensas. No se ha gastado ninguna llave.');
}
export const requiredSql=(alias='l')=>`COALESCE(JSON_UNQUOTE(JSON_EXTRACT(${alias}.snapshot,'$.claimRequired')),'false')='true'`;
export const decisionSql=(alias='l')=>`COALESCE(JSON_UNQUOTE(JSON_EXTRACT(${alias}.snapshot,'$.claimDecision')),'undecided')`;
export const undecidedSql=(alias='l')=>`${alias}.state='unclaimed' AND ${alias}.delivered=0 AND ${requiredSql(alias)} AND ${decisionSql(alias)}='undecided'`;
export const deliveryAllowedSql=(alias='l')=>`(NOT (${requiredSql(alias)}) OR ${decisionSql(alias)}='claimed')`;
export function rewardDecisionOf(row){
 const snapshot=parse(row.snapshot)||{};
 const decision=snapshot.claimDecision;
 if(decision==='claimed'||decision==='rejected')return decision;
 if(row.state==='rejected')return 'rejected'; // older explicit rejections
 if(row.state==='unclaimed'&&Number(row.delivered)===0&&snapshot.claimRequired===true)return 'undecided';
 if(row.state==='unclaimed'&&Number(row.delivered)===0&&String(snapshot.claimRequired)==='true')return 'undecided';
 return null;
}
export function unlockLevelOf(snapshot){
 const n=parse(snapshot)?.weekly?.unlockLevel;
 if(n==null)return null; // pre-upgrade prizes keep the original snapshot
 if(!Number.isInteger(n)||n<1||n>100)throw rewardProblem(409,'Nivel de desbloqueo del premio inválido.');
 return n;
}
export function rewardAvailability(state,unlockLevel){
 if(unlockLevel==null)return {locked:false,unlockLevel:null,unlockWeek:null,maxLevel:null};
 const weeks=state?.weeks||[],week=state?.status==='finished'?6:state?.status==='active'?state.progression_week:['draft','scheduled'].includes(state?.status)?1:null;
 const maxLevel=Number(weeks.find(w=>Number(w.week_number)===week)?.max_level);
 if(!Number.isInteger(maxLevel)||maxLevel<1||maxLevel>100)throw rewardProblem(409,'No se pudo verificar el límite de nivel de la temporada.');
 const first=weeks.find(w=>Number(w.max_level)>=unlockLevel);
 return {locked:maxLevel<unlockLevel,unlockLevel,unlockWeek:first?Number(first.week_number):null,maxLevel};
}
export async function rewardSeason(db,seasonId,lock=false){
 const [rows]=await db.execute(`SELECT s.id,s.code,s.name,DATE_FORMAT(s.start_date,'%Y-%m-%d') start_date,s.duration_days,${demoProjection()},
 w.week_number,w.max_level FROM chronicles_seasons s JOIN chronicles_season_weeks w ON w.season_id=s.id
 WHERE s.id=? ORDER BY w.week_number${lock?' FOR UPDATE':''}`,[seasonId]);
 if(rows.length!==6)throw rewardProblem(409,'No se pudo verificar el calendario de este premio.');
 return gameplayState(calendarWithDemo(rows[0],rows.map(({week_number,max_level})=>({week_number,max_level}))));
}
