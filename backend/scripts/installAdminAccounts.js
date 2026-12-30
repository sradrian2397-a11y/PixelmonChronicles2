import 'dotenv/config';
import bcrypt from 'bcryptjs';
import {pool} from '../config/db.js';
import {newPassword} from '../services/adminAccounts.js';
const args=process.argv.slice(2),apply=args.includes('--apply'),split=args.includes('--split-adrian');
const name=process.env.DB_NAME,host=process.env.DB_HOST||'localhost';
let c;
try{
 if(args.some(a=>!['--apply','--split-adrian'].includes(a))||new Set(args).size!==args.length)throw Error('Uso: node scripts/installAdminAccounts.js [--split-adrian] [--apply]');
 if(!['localhost','127.0.0.1','::1'].includes(host)||!/^s1_bot_pruebas_[0-9_]+$/.test(name||''))throw Error('Solo base de pruebas local.');
 c=await pool.getConnection();
 const [[db]]=await c.query('SELECT DATABASE() db');
 if(db.db!==name)throw Error('Base no coincide con DB_NAME.');
 const [columns]=await c.query("SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,CHARACTER_SET_NAME,COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME IN ('minecraftuser','minecraftuuid','discordid')");
 if(columns.length!==3||columns.some(x=>x.COLUMN_TYPE!=='varchar(100)'||!/^\w+$/.test(x.CHARACTER_SET_NAME)||!/^\w+$/.test(x.COLLATION_NAME)))throw Error('Estructura de users distinta a la revisada.');
 const [engines]=await c.query("SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('users','coins','chronicles_account_admin_events')");
 if(engines.length<2||engines.some(r=>r.ENGINE!=='InnoDB'))throw Error('Tablas no transaccionales.');
 const [roles]=await c.query("SELECT id,username,rol FROM users WHERE rol IS NULL OR rol NOT IN ('usuario','entrenador','administrador')");
 if(roles.length)throw Error('Existen roles desconocidos. No se migran automáticamente.');
 const [emptyIds]=await c.query("SELECT id FROM users WHERE discordid='' OR minecraftuuid=''");
 if(emptyIds.length)throw Error('Existen identificadores vacíos. Revisión manual antes de crear índices únicos.');
 const [indexRows]=await c.query("SELECT INDEX_NAME,COLUMN_NAME,NON_UNIQUE,SEQ_IN_INDEX FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND INDEX_NAME IN ('uq_chronicles_users_discord','uq_chronicles_users_minecraft')");
 for(const [idx,col] of [['uq_chronicles_users_discord','discordid'],['uq_chronicles_users_minecraft','minecraftuuid']]){
  const own=indexRows.filter(r=>r.INDEX_NAME===idx);
  if(own.length&&(own.length!==1||own[0].COLUMN_NAME!==col||Number(own[0].NON_UNIQUE)!==0))throw Error('Índice existente incompatible: '+idx);
 }
 const [dupes]=await c.query("SELECT a.id a_id,b.id b_id FROM users a JOIN users b ON a.id<b.id WHERE (a.discordid IS NOT NULL AND a.discordid<>'' AND a.discordid=b.discordid) OR (a.minecraftuuid IS NOT NULL AND a.minecraftuuid<>'' AND a.minecraftuuid=b.minecraftuuid)");
 if(dupes.some(r=>!split||Number(r.a_id)!==1||Number(r.b_id)!==10))throw Error('Identidades duplicadas: usa --split-adrian solo para el par verificado 1/10; otros pares necesitan revisión.');
 let swap=false;
 if(split){
  const [accounts]=await c.query("SELECT id,username,rol,discordid,minecraftuuid,minecraftuser FROM users WHERE id IN (1,10) ORDER BY id");
  if(accounts.length!==2)throw Error('Faltan las dos cuentas de Adrián.');
  const [a,b]=accounts;
  swap=a.username==='Sradrian2_admin'&&a.rol==='administrador'&&b.username==='Sradrian2'&&['usuario','entrenador'].includes(b.rol)&&a.discordid&&a.minecraftuuid&&a.discordid===b.discordid&&a.minecraftuuid===b.minecraftuuid;
  const already=a.username==='Sradrian2'&&a.rol==='entrenador'&&b.username==='Sradrian2_admin'&&b.rol==='administrador'&&b.discordid===null&&b.minecraftuuid===null&&b.minecraftuser===null;
  if(!swap&&!already)throw Error('Las cuentas cambiaron desde la auditoría.');
  if(swap){
   for(const table of ['chronicles_gacha_rolls','chronicles_weekly_rolls','chronicles_shop_orders','chronicles_streak_claims','chronicles_streak_progress','chronicles_shop_favorites']){
    const [[r]]=await c.execute('SELECT COUNT(*) n FROM '+table+' WHERE user_id=?',['10']);
    if(Number(r.n)!==0)throw Error('La cuenta nueva ya tiene historial: '+table);
   }
   const [wallet]=await c.execute('SELECT id FROM coins WHERE BINARY id=BINARY ?',[a.discordid]);
   if(wallet.length!==1)throw Error('Monedero original no único.');
  }
 }
 console.log('Base de pruebas:',name,'· Local');
 console.log('Roles válidos: entrenador, administrador. Usuario antiguo se normaliza a entrenador.');
 console.log('Campos Minecraft admitiran NULL. Se creara auditoria de cuentas e indices unicos de identidad.');
 console.log(split?(swap?'Separación: ID 1 entrenador vinculado; ID 10 administrador sin vínculo; contraseña nueva independiente.':'Separación ya aplicada.'):'No se hará separación de cuentas.');
 if(!apply)console.log('Simulación: ninguna modificación.');
 else{
  // MariaDB DDL commits implicitly. Keep an SQL backup and stop all writers first.
  for(const col of columns.filter(x=>x.COLUMN_NAME!=='discordid'&&x.IS_NULLABLE!=='YES')){
   await c.query('ALTER TABLE users MODIFY COLUMN '+col.COLUMN_NAME+' VARCHAR(100) CHARACTER SET '+col.CHARACTER_SET_NAME+' COLLATE '+col.COLLATION_NAME+' NULL DEFAULT NULL');
  }
  await c.query(`CREATE TABLE IF NOT EXISTS chronicles_account_admin_events (
   id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
   actor_id VARCHAR(100) NOT NULL,target_id VARCHAR(100) NOT NULL,
   action VARCHAR(16) NOT NULL,detail LONGTEXT NOT NULL CHECK(JSON_VALID(detail)),
   created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
   KEY ix_account_event_target (target_id,created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  let password;
  await c.beginTransaction();
  await c.query("UPDATE users SET rol='entrenador' WHERE rol='usuario'");
  if(swap){
   const [locked]=await c.query("SELECT id,username,rol,discordid,minecraftuuid FROM users WHERE id IN (1,10) ORDER BY id FOR UPDATE");
   if(locked.length!==2||locked[0].username!=='Sradrian2_admin'||locked[1].username!=='Sradrian2'||locked[0].discordid!==locked[1].discordid||locked[0].minecraftuuid!==locked[1].minecraftuuid)throw Error('Cuentas modificadas durante la migración.');
   password=newPassword();const hash=await bcrypt.hash(password,12);
   await c.execute("UPDATE users SET username=?,discordid=NULL,minecraftuser=NULL,minecraftuuid=NULL,rol='administrador',passwd=?,current_streak=0,last_claim_date=NULL,claimed_rewards=NULL,last_login_date=NULL,pending_claims=NULL,pending_gacha=NULL WHERE id=10",['Sradrian2_admin_tmp_'+newPassword().slice(0,12),hash]);
   await c.query("UPDATE users SET username='Sradrian2',rol='entrenador' WHERE id=1");
   await c.query("UPDATE users SET username='Sradrian2_admin' WHERE id=10");
   await c.execute("INSERT INTO chronicles_account_admin_events(actor_id,target_id,action,detail) VALUES('maintenance','10','split',?)",[JSON.stringify({playerId:1,adminId:10})]);
  }
  await c.commit();
  if(password)console.log('Contraseña inicial de Sradrian2_admin (GUÁRDALA EN PRIVADO, NO LA PEGUES EN EL CHAT):',password);
  for(const [idx,col] of [['uq_chronicles_users_discord','discordid'],['uq_chronicles_users_minecraft','minecraftuuid']]){
   if(!indexRows.some(r=>r.INDEX_NAME===idx))await c.query('ALTER TABLE users ADD UNIQUE INDEX '+idx+' ('+col+')');
  }
  console.log('Migración completada. No se han tocado saldos ni historial de jugador.');
 }
}catch(e){if(c)await c.rollback().catch(()=>{});console.error('Instalación cancelada:',e.code||e.message);process.exitCode=1;}
finally{if(c)c.release();await pool.end();}
