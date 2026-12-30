import 'dotenv/config';
import {pool} from '../config/db.js';
import {assertDailyEngines} from '../services/streakDelivery.js';

const apply=process.argv.includes('--apply');
const legacyFilter="g.key_type BETWEEN 1 AND 4 AND l.product_id=0 AND l.delivery='item' AND l.state='unclaimed' AND l.delivered=0 AND l.attempt IS NULL AND l.attempt_at IS NULL AND l.completed_by IS NULL AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(l.snapshot,'$.claimRequired')),'false')='true' AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(l.snapshot,'$.claimDecision')),'undecided')='undecided' AND NOT EXISTS(SELECT 1 FROM chronicles_shop_delivery_receipts r WHERE r.line_id=l.id)";
try{
 const [cols]=await pool.execute("SELECT COLUMN_TYPE,IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chronicles_bank_operations' AND COLUMN_NAME='kind'");
 const col=cols[0],type=col?.COLUMN_TYPE;
 if(typeof type!=='string'||!/^enum\('[a-z_]+'(?:,'[a-z_]+')*\)$/i.test(type)||col.IS_NULLABLE!=='NO')throw Error('Tipo de operación bancaria inesperado. No se realizará la migración.');
 const kindReady=type.includes("'daily'");
 const [[pending]]=await pool.query("SELECT COUNT(*) n FROM chronicles_shop_order_lines l JOIN chronicles_gacha_rolls g ON g.id=l.order_id WHERE "+legacyFilter);
 const [[daily]]=await pool.query("SELECT COUNT(*) n FROM chronicles_streak_claims WHERE status<>'delivered'");
 console.log('Registro bancario de diarios: '+(kindReady?'preparado':'añadir tipo daily'));
 console.log('Premios de objetos antiguos sin decidir, sin intentos: '+pending.n);
 console.log('Reclamaciones diarias existentes no completadas: '+daily.n+' (se conservan; no se reenvían sin verificación)');
 if(!apply)console.log('Simulación. Ejecuta con --apply para preparar diarios y poner en cola los objetos antiguos no decididos.');
 else{
  if(!kindReady)await pool.query("ALTER TABLE chronicles_bank_operations MODIFY kind "+type.slice(0,-1)+",'daily') NOT NULL");
  await assertDailyEngines(pool);
  const c=await pool.getConnection();
  try{
   await c.beginTransaction();
   const [r]=await c.query("UPDATE chronicles_shop_order_lines l JOIN chronicles_gacha_rolls g ON g.id=l.order_id SET l.state='pending',l.snapshot=JSON_SET(l.snapshot,'$.claimRequired',JSON_EXTRACT('false','$'),'$.claimDecision','automatic') WHERE "+legacyFilter);
   await c.commit();
   console.log('Objetos antiguos puestos en cola automática: '+r.affectedRows+'. Rechazados y premios de Pokémon intactos.');
  }catch(e){await c.rollback();throw e;}finally{c.release();}
  console.log('Entrega diaria preparada. Saldos y llaves sin cambios por la instalación.');
 }
}catch(e){console.error(e.message);process.exitCode=1;}finally{await pool.end();}
