import 'dotenv/config';
import {pool} from '../config/db.js';
const args=process.argv.slice(2);
const apply=args.length===1&&args[0]==='--apply';
try{
 if(args.length&&!apply)throw Error('Uso: node scripts/installWebSessions.mjs [--apply]');
 const [[r]]=await pool.query('SELECT DATABASE() AS db');
 const env=process.env;
 const local=['localhost','127.0.0.1','::1'].includes(env.DB_HOST||'localhost')&&/^s1_bot_pruebas(?:_[0-9_]+)?$/.test(r.db);
 const stage=env.CHRONICLES_STAGE_SIMULATION==='1'&&env.NODE_ENV==='production'&&env.DB_HOST==='db'&&env.DB_USER==='chronicles_stage'&&env.CHRONICLES_STAGE_ORIGIN==='https://pixelmon-staging.holehosting.net'&&r.db==='s1_stag';
 if(r.db!==env.DB_NAME||(!local&&!stage))throw Error('Migracion no autorizada fuera de DEV/STAGING. Produccion requiere su propio plan.');
 const [tables]=await pool.query("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chronicles_web_sessions'");
 const check=async()=>{
  const [cols]=await pool.query("SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chronicles_web_sessions' ORDER BY ORDINAL_POSITION");
  const expected=[['session_digest','char(64)'],['user_id','varchar(20)'],['created_at','datetime'],['expires_at','datetime']];
  if(cols.length!==4||cols.some((c,i)=>c.COLUMN_NAME!==expected[i][0]||c.COLUMN_TYPE!==expected[i][1]||c.IS_NULLABLE!=='NO'))throw Error('Tabla de sesiones incompatible.');
  const [idx]=await pool.query("SELECT INDEX_NAME,COLUMN_NAME,NON_UNIQUE FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chronicles_web_sessions'");
  if(!idx.some(i=>i.INDEX_NAME==='PRIMARY'&&i.COLUMN_NAME==='session_digest'&&Number(i.NON_UNIQUE)===0)||!idx.some(i=>i.INDEX_NAME==='ix_web_sessions_expiry'&&i.COLUMN_NAME==='expires_at')||!idx.some(i=>i.INDEX_NAME==='ix_web_sessions_user'&&i.COLUMN_NAME==='user_id'))throw Error('Indices de sesiones incompatibles.');
 };
 console.log('Base autorizada:',r.db);
 if(tables.length){
  if(tables.length!==1||tables[0].ENGINE!=='InnoDB')throw Error('Tabla de sesiones no transaccional.');
  await check();console.log('Tabla de sesiones ya instalada.'); 
 }else{
  console.log('Crear exclusivamente chronicles_web_sessions (sin cambiar usuarios ni saldos).');
  if(apply){
   await pool.query(`CREATE TABLE chronicles_web_sessions (
     session_digest CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
     user_id VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
     created_at DATETIME NOT NULL, expires_at DATETIME NOT NULL,
     PRIMARY KEY(session_digest), KEY ix_web_sessions_expiry(expires_at), KEY ix_web_sessions_user(user_id)
    ) ENGINE=InnoDB`);
   await check();
  }
 }
 console.log(apply?'Migracion verificada. Las sesiones antiguas requieren iniciar sesion de nuevo.':'SIMULACION: sin escrituras.');
}catch(e){console.error(e.message);process.exitCode=1;}
finally{await pool.end();}
