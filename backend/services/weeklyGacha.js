import {createHash} from 'node:crypto';
import {ensureRewardSchema} from './gachaRewardState.js';
import {weeklyWeek,weeklyLevelCap,weeklyLevelCaps,loadWeeklyPools,emptyCounters,normalizeCounters,publicRates,rollWeekly} from './weeklyRules.js';
const problem=(status,message)=>Object.assign(Error(message),{status});
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const parse=v=>typeof v==='string'?JSON.parse(v):v;
const exact=v=>{if(!/^\d+$/.test(String(v)))throw problem(409,'Saldo de llaves no válido.');return BigInt(v);};
const first=(rows,msg)=>{if(rows.length!==1)throw problem(409,msg);return rows[0];};
// The season has up to 53 calendar weeks but only six progression tranches.
// Preserve the actual week in the result/history without introducing new types.
export const calendarWeek=(state,progressionWeek)=>progressionWeek==null?null:state.status==='active'&&Number.isInteger(state.week)&&state.week>=1&&state.week<=53?state.week:progressionWeek;
const productSql="SELECT p.id,p.price,p.active,p.unlock_week,p.delivery,s.active shop_active FROM chronicles_shop_products p JOIN chronicles_shops s ON s.id=p.shop_id WHERE s.code='server' AND s.currency='PC' AND p.code='key-weekly'";
const usable=p=>p&&Number(p.active)===1&&Number(p.shop_active)===1&&Number(p.unlock_week)===1&&p.delivery==='key';
const tables=['users','coins','chronicles_verified_links','chronicles_seasons','chronicles_season_weeks','chronicles_shop_orders','chronicles_shop_order_lines','chronicles_shop_products','chronicles_shops','chronicles_pokedex_type_weeks','pdx_pokemon_forms','pdx_pokemon','chronicles_weekly_tickets','chronicles_weekly_pity','chronicles_weekly_rolls','chronicles_weekly_grants'];
export function createWeeklyGacha({pool,getSeason,random,checkoutEnabled}){
 async function tx(fn){const c=await pool.getConnection();try{await c.beginTransaction();const value=await fn(c);await c.commit();return value;}catch(e){await c.rollback();throw e;}finally{c.release();}}
 async function identity(c,userId,lock=false){
  const suffix=lock?' FOR UPDATE':'';
  const [users]=await c.execute('SELECT id,discordid,minecraftuuid,minecraftuser,rol FROM users WHERE id=?'+suffix,[userId]);
  const u=first(users,'Usuario no válido.');
  if(!/^\d{15,22}$/.test(u.discordid||'')||!uuid(u.minecraftuuid)||! /^[A-Za-z0-9_]{3,16}$/.test(u.minecraftuser||''))throw problem(409,'Vincula tu cuenta de Minecraft antes de invocar.');
  const [links]=await c.execute('SELECT minecraft_uuid,minecraft_name FROM chronicles_verified_links WHERE discord_id=?'+suffix,[u.discordid]);
  const [matches]=await c.execute('SELECT id FROM users WHERE discordid=? OR minecraftuuid=?'+suffix,[u.discordid,u.minecraftuuid]);first(matches,'Hay cuentas duplicadas.');
  const link=first(links,'Verifica tu cuenta de Minecraft.');
  if(link.minecraft_uuid!==u.minecraftuuid||link.minecraft_name.toLowerCase()!==u.minecraftuser.toLowerCase())throw problem(409,'Vinculación no válida.');
  return u;
 }
 async function ensureEngines(){const [rows]=await pool.execute('SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('+tables.map(()=>'?').join(',')+')',tables);if(rows.length!==tables.length||rows.some(r=>r.ENGINE!=='InnoDB'))throw problem(409,'Completa las migraciones del gachapón semanal.');}
 async function status(userId){
  const [users]=await pool.execute('SELECT id,discordid FROM users WHERE id=?',[userId]);const u=first(users,'Usuario no válido.');
  const {id:seasonId,state}=await getSeason(),week=weeklyWeek(state);
  const [[p]]=await pool.execute(productSql);
  const [[ticket]]=await pool.execute('SELECT CAST(quantity AS CHAR) AS quantity FROM chronicles_weekly_tickets WHERE discord_id=?',[u.discordid]);
  const [[pity]]=await pool.execute('SELECT counters,CAST(total AS CHAR) AS total FROM chronicles_weekly_pity WHERE discord_id=? AND season_id=?',[u.discordid,seasonId]);
  const counters=normalizeCounters(pity?parse(pity.counters):emptyCounters());
  const cap=week?weeklyLevelCap(state,week):null;
  const pools=week?await loadWeeklyPools(pool,seasonId,week,weeklyLevelCaps(state)):Object.fromEntries(['C','UC','R','UR','S','SR','SSR'].map(r=>[r,[]]));
  return {owner:String(userId),week:calendarWeek(state,week),progressionWeek:week,maxLevel:cap,nextMaxLevel:week?weeklyLevelCap(state,Math.min(6,week+1)):null,demo:Boolean(state.demo||state.status!=='active'),keys:String(ticket?.quantity??0),price:p?.price??null,enabled:Boolean(usable(p)&&week&&checkoutEnabled()&&Object.values(pools).some(x=>x.length)),total:pity?.total??'0',rates:publicRates(pools,counters)};
 }
 async function roll(userId,body){
  if(!uuid(body?.requestId)||![1,10].includes(body?.count))throw problem(400,'Elige 1 o 10 tiradas.');
  await ensureEngines();
  await ensureRewardSchema(pool);
  return tx(async c=>{
   // Same lock order as checkout: user, associated link and wallet, then season.
   const [users]=await c.execute('SELECT id FROM users WHERE id=? FOR UPDATE',[userId]);first(users,'Usuario no válido.');
   const [saved]=await c.execute('SELECT user_id,pulls,result FROM chronicles_weekly_rolls WHERE id=? FOR UPDATE',[body.requestId]);
   if(saved.length){const old=saved[0];if(String(old.user_id)!==String(userId)||Number(old.pulls)!==body.count)throw problem(409,'Identificador de invocación ya utilizado.');const previous=parse(old.result);
    const [lines]=await c.execute('SELECT id,snapshot FROM chronicles_shop_order_lines WHERE order_id=?',[body.requestId]);
    const snapshots=new Map(lines.map(l=>[String(l.id),parse(l.snapshot)]));
    return {...previous,rewards:previous.rewards.map(r=>{const s=snapshots.get(String(r.lineId));return s?.weekly?.unlockLevel!=null?{...r,level:s.pokemon?.level??r.level,unlockLevel:s.weekly.unlockLevel}:r;}),replayed:true};}
   if(!checkoutEnabled())throw problem(409,'Invocaciones desactivadas temporalmente.');
   const u=await identity(c,userId,true);
   const [wallet]=await c.execute('SELECT id FROM coins WHERE id=? FOR UPDATE',[u.discordid]);first(wallet,'Monedero no disponible.');
   const {id:seasonId,state}=await getSeason(c,true),week=weeklyWeek(state);
   if(!week)throw problem(409,'La temporada ha finalizado.');
   const [products]=await c.execute(productSql+' FOR UPDATE');const p=first(products,'Medallón Onírico no configurado.');
   if(!usable(p))throw problem(409,'Gachapón Semanal desactivado.');
   const [tickets]=await c.execute('SELECT CAST(quantity AS CHAR) AS quantity FROM chronicles_weekly_tickets WHERE discord_id=? FOR UPDATE',[u.discordid]);
   const balance=exact(tickets[0]?.quantity??0);
   if(balance<BigInt(body.count))throw problem(409,'No tienes suficientes Medallones Oníricos.');
   const [pities]=await c.execute('SELECT counters,CAST(total AS CHAR) AS total FROM chronicles_weekly_pity WHERE discord_id=? AND season_id=? FOR UPDATE',[u.discordid,seasonId]);
   const old=pities[0],pools=await loadWeeklyPools(c,seasonId,week,weeklyLevelCaps(state));
   const planned=rollWeekly(pools,old?parse(old.counters):emptyCounters(),body.count,random);
   const total=exact(old?.total??0)+BigInt(body.count),id=body.requestId,h=createHash('sha256').update('weekly:'+id+':'+body.count).digest('hex');
   // Fail-safe: all Pokémon are pending manual delivery until native server delivery is validated.
   await c.execute('INSERT INTO chronicles_shop_orders(id,user_id,discord_id,minecraft_uuid,minecraft_name,season_id,request_hash,pd,pc) VALUES(?,?,?,?,?,?,?,?,?)',[id,String(u.id),u.discordid,u.minecraftuuid,u.minecraftuser,seasonId,h,0,0]);
   const rewards=[];
   for(const r of planned.rewards){
    const snapshot={type:'manual',claimRequired:true,claimDecision:'undecided',units:1,pokemon:{dex:r.dex,species:r.species,form:r.form,level:r.level,shiny:r.shiny},weekly:{rarity:r.rarity,pull:r.pull,guaranteed:r.guaranteed,bonus:r.bonus,unlockLevel:r.unlockLevel}};
    const [line]=await c.execute("INSERT INTO chronicles_shop_order_lines(order_id,product_id,name,currency,subtotal,units,delivered,delivery,snapshot,state) VALUES(?,0,?,'PC',0,1,0,'manual',?,'unclaimed')",[id,('['+r.rarity+'] '+r.name+(r.shiny?' variocolor':'')+' · Nv. '+r.level).slice(0,200),JSON.stringify(snapshot)]);
    rewards.push({...r,lineId:line.insertId});
   }
   const [stored]=await c.execute("SELECT id,state FROM chronicles_shop_order_lines WHERE order_id=? ORDER BY id FOR UPDATE",[id]);
   if(stored.length!==rewards.length||stored.some(r=>r.state!=='unclaimed'))throw problem(409,'La base de datos no guardó los premios sin reclamar. No se ha gastado ningún medallón.');
   const result={id,week:calendarWeek(state,week),progressionWeek:week,maxLevel:weeklyLevelCap(state,week),nextMaxLevel:weeklyLevelCap(state,Math.min(6,week+1)),count:body.count,total:total.toString(),keys:(balance-BigInt(body.count)).toString(),rates:publicRates(pools,planned.counters),rewards};
   await c.execute('INSERT INTO chronicles_weekly_rolls(id,user_id,season_id,week_number,pulls,result) VALUES(?,?,?,?,?,?)',[id,String(u.id),seasonId,result.week,body.count,JSON.stringify(result)]);
   await c.execute('INSERT INTO chronicles_weekly_pity(discord_id,season_id,counters,total) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE counters=VALUES(counters),total=VALUES(total)',[u.discordid,seasonId,JSON.stringify(planned.counters),total.toString()]);
   const [debit]=await c.execute('UPDATE chronicles_weekly_tickets SET quantity=quantity-? WHERE discord_id=? AND quantity>=?',[body.count,u.discordid,body.count]);
   if(debit.affectedRows!==1)throw problem(409,'Los medallones ya no están disponibles.');
   return {...result,replayed:false};
  });
 }
 // Trusted admin grants can be used for testing/FTB rewards setup. Request ID provides replay safety.
 async function grant(adminId,body){
  if(!uuid(body?.requestId)||!Number.isSafeInteger(body?.userId)||body.userId<1||!Number.isInteger(body.amount)||body.amount<1||body.amount>1000||typeof body.reason!=='string'||!body.reason.trim()||body.reason.length>200)throw problem(400,'Datos de concesión inválidos.');
  await ensureEngines();
  return tx(async c=>{
   const [admins]=await c.execute('SELECT rol FROM users WHERE id=?',[adminId]);
   if(admins[0]?.rol!=='administrador')throw problem(403,'Acceso denegado.');
   const u=await identity(c,body.userId,true);
   const [old]=await c.execute('SELECT discord_id,admin_id,quantity,reason FROM chronicles_weekly_grants WHERE id=? FOR UPDATE',[body.requestId]);
   if(old.length){const g=old[0];if(g.discord_id!==u.discordid||String(g.admin_id)!==String(adminId)||Number(g.quantity)!==body.amount||g.reason!==body.reason.trim())throw problem(409,'Identificador ya utilizado.');return {replayed:true};}
   const [wallet]=await c.execute('SELECT id FROM coins WHERE id=? FOR UPDATE',[u.discordid]);first(wallet,'Monedero no disponible.');
   await c.execute('INSERT INTO chronicles_weekly_grants(id,discord_id,admin_id,quantity,reason) VALUES(?,?,?,?,?)',[body.requestId,u.discordid,String(adminId),body.amount,body.reason.trim()]);
   await c.execute('INSERT INTO chronicles_weekly_tickets(discord_id,quantity) VALUES(?,?) ON DUPLICATE KEY UPDATE quantity=quantity+VALUES(quantity)',[u.discordid,body.amount]);
   return {replayed:false};
  });
 }
 return {status,roll,grant};
}
