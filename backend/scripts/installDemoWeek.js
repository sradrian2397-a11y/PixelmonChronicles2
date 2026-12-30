import 'dotenv/config';
import {pool} from '../config/db.js';
import {demoEnvironment} from '../services/demoWeek.js';
const args=process.argv.slice(2),apply=args.length===1&&args[0]==='--apply';
let c;
try{
 if(args.length&&!apply)throw Error('Uso: node scripts/installDemoWeek.js [--apply]');
 if(!demoEnvironment())throw Error('Solo base de pruebas local (DB_NAME).');
 c=await pool.getConnection();
 const [[db]]=await c.query('SELECT DATABASE() db');
 if(!demoEnvironment(process.env,db.db))throw Error('La base conectada no coincide con DB_NAME.');
 const [tables]=await c.query("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chronicles_seasons'");
 if(tables.length!==1||tables[0].ENGINE!=='InnoDB')throw Error('Tabla de temporada no disponible o no transaccional.');
 const [cols]=await c.query("SELECT COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chronicles_seasons' AND COLUMN_NAME='demo_week'");
 if(cols.length&&(cols.length!==1||!/^tinyint(?:\(\d+\))? unsigned$/i.test(cols[0].COLUMN_TYPE)||cols[0].IS_NULLABLE!=='NO'||String(cols[0].COLUMN_DEFAULT)!=='0'))throw Error('Columna demo_week incompatible.');
 const [seasons]=await c.query("SELECT id,start_date FROM chronicles_seasons WHERE code='chronicles-2'");
 if(seasons.length!==1)throw Error('Temporada no configurada.');
 console.log('Base de pruebas local:',db.db);
 if(!cols.length){
  console.log('Añadir chronicles_seasons.demo_week TINYINT UNSIGNED NOT NULL DEFAULT 0.');
  if(apply)await c.query('ALTER TABLE chronicles_seasons ADD COLUMN demo_week TINYINT UNSIGNED NOT NULL DEFAULT 0');
 }else console.log('Columna demo_week ya instalada.');
 console.log(apply?'Migración completada. No se han alterado fechas, saldos ni progreso.':'SIMULACION: no se ha modificado MariaDB.');
}catch(e){console.error(e.message);process.exitCode=1;}finally{c?.release();await pool.end();}
