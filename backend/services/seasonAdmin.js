import {demoEnvironment} from './demoWeek.js';
import {SEASON_CODE,localDate} from './seasonCalendar.js';
const error=(status,message)=>Object.assign(Error(message),{status});
export function createSeasonAdmin({pool,getSeason}){
 async function tx(userId,work){
  const c=await pool.getConnection();
  try{
   await c.beginTransaction();
   const [users]=await c.execute('SELECT rol FROM users WHERE id=? FOR UPDATE',[userId]);
   if(users.length!==1||users[0].rol!=='administrador')throw error(403,'Acceso denegado.');
   const result=await work(c);await c.commit();return result;
  }catch(e){await c.rollback();throw e;}finally{c.release();}
 }
 async function finish(userId,body){
  if(typeof body?.expected_start_date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(body.expected_start_date))throw error(400,'Confirma la fecha de la temporada actual.');
  return tx(userId,async c=>{
   const {id,state}=await getSeason(c,true);
   if(state.start_date!==body.expected_start_date||!['active','finished'].includes(state.status))throw error(409,'La temporada ha cambiado. Actualiza la página.');
   // Only the start date is reset. Existing season id, orders, streak, pity and calendar remain.
   await c.execute('UPDATE chronicles_seasons SET start_date=NULL'+(demoEnvironment()?',demo_week=0':'')+' WHERE id=?',[id]);
   return (await getSeason(c)).state;
  });
 }
 async function ultra(userId,body){
  if(body!==undefined&&(!Number.isInteger(body?.week)||body.week<0||body.week>6))throw error(400,'Elige una semana de 1 a 6 o cerrado.');
  return tx(userId,async c=>{
   const [rows]=await c.execute("SELECT id,DATE_FORMAT(start_date,'%Y-%m-%d') start_date,ultraspace_week FROM chronicles_seasons WHERE code=? FOR UPDATE",[SEASON_CODE]);
   if(rows.length!==1)throw error(409,'Temporada no configurada.');
   const s=rows[0],can_edit=!s.start_date||s.start_date>localDate();
   if(body!==undefined){
    if(!can_edit)throw error(409,'Acaba la temporada antes de cambiar el Ultraespacio.');
    await c.execute('UPDATE chronicles_seasons SET ultraspace_week=? WHERE id=?',[body.week,s.id]);
   }
   return {week:body===undefined?Number(s.ultraspace_week):body.week,can_edit};
  });
 }
 return {finish,ultra};
}
