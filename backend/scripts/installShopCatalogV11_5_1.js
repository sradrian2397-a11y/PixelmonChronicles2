import 'dotenv/config';
import {pool} from '../config/db.js';
import {demoEnvironment} from '../services/demoWeek.js';
import {ECONOMY_DB} from '../services/economyV115.js';
import {planCatalogChanges,applyCatalogChanges} from '../services/shopCatalogV1151.js';
let c,tx=false;
try{
 const args=process.argv.slice(2),apply=args.length===1&&args[0]==='--apply';
 if(args.length&&!apply)throw Error('Uso: node scripts/installShopCatalogV11_5_1.js [--apply]');
 if(!demoEnvironment()||process.env.DB_NAME!==ECONOMY_DB)throw Error('Solo base de pruebas local: '+ECONOMY_DB);
 c=await pool.getConnection();const [[db]]=await c.query('SELECT DATABASE() db');
 if(db.db!==ECONOMY_DB||!demoEnvironment(process.env,db.db))throw Error('Base conectada no autorizada.');
 const names=['chronicles_seasons','chronicles_shops','chronicles_shop_products'];
 const [engines]=await c.execute('SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (?,?,?)',names);
 if(engines.length!==names.length||engines.some(r=>r.ENGINE!=='InnoDB'))throw Error('Faltan tablas o no son InnoDB.');
 await c.query('SET TRANSACTION ISOLATION LEVEL SERIALIZABLE');await c.beginTransaction();tx=true;
 const state=await planCatalogChanges(c);console.log('Base de pruebas:',db.db);
 for(const [k,v] of Object.entries(state.changes))console.log(k+': '+v.length+' cambios pendientes');
 if(apply){
  await applyCatalogChanges(c,state);const check=await planCatalogChanges(c);if(Object.values(check.changes).some(v=>v.length))throw Error('Verificación incompleta; se revierte.');
  await c.commit();tx=false;console.log('Catálogo V11.5.1 aplicado. Solo productos e imágenes. Sin cambios de saldos, pedidos, usuarios, precios de otras tiendas ni calendario.');
 }else{await c.rollback();tx=false;console.log('SIMULACION: no se ha modificado MariaDB. Respaldar SQL antes de aplicar.');}
}catch(e){if(tx)await c.rollback();console.error(e.message);process.exitCode=1;}
finally{c?.release();await pool.end();}
