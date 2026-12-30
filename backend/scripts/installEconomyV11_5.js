import 'dotenv/config';
import {pool} from '../config/db.js';
import {demoEnvironment} from '../services/demoWeek.js';
import {ECONOMY_DB,planEconomyChanges,applyEconomyChanges} from '../services/economyV115.js';
let c,tx=false;
try{
 const args=process.argv.slice(2),apply=args.length===1&&args[0]==='--apply';
 if(args.length&&!apply)throw Error('Uso: node scripts/installEconomyV11_5.js [--apply]');
 if(!demoEnvironment()||process.env.DB_NAME!==ECONOMY_DB)throw Error('Solo base de pruebas local exportada: '+ECONOMY_DB);
 c=await pool.getConnection();
 const [[db]]=await c.query('SELECT DATABASE() db');
 if(db.db!==ECONOMY_DB||!demoEnvironment(process.env,db.db))throw Error('Base conectada no autorizada.');
 const tables=['gacha_items','chronicles_gacha_chamber_rates','chronicles_streak_rewards','chronicles_shop_products','chronicles_shops','chronicles_seasons','chronicles_season_weeks','chronicles_weekly_tickets'];
 const [engines]=await c.execute('SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('+tables.map(()=>'?').join(',')+')',tables);
 if(engines.length!==tables.length||engines.some(r=>r.ENGINE!=='InnoDB'))throw Error('Faltan tablas o no son InnoDB.');
 await c.query('SET TRANSACTION ISOLATION LEVEL SERIALIZABLE');
 await c.beginTransaction();tx=true;
 const state=await planEconomyChanges(c);
 console.log('Base de pruebas:',db.db);
 for(const [k,v] of Object.entries(state.changes))console.log(k+': '+v.length+' cambios pendientes');
 if(apply){
  await applyEconomyChanges(c,state);
  const verify=await planEconomyChanges(c);
  if(Object.values(verify.changes).some(v=>v.length))throw Error('Verificación incompleta; se revierte.');
  await c.commit();tx=false;
  console.log('Economía V11.5 aplicada. No se modificaron saldos, entregas, usuarios ni históricos.');
 }else{
  await c.rollback();tx=false;
  console.log('SIMULACION: no se ha modificado MariaDB. Hacer copia SQL antes de aplicar.');
 }
}catch(e){if(tx)await c.rollback();console.error(e.message);process.exitCode=1;}
finally{c?.release();await pool.end();}
