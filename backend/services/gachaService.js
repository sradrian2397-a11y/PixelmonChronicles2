import {createHash} from 'node:crypto';
import {ensureRewardSchema} from './gachaRewardState.js';
import {UUID,keyColumn,problem} from './gachaRules.js';
import {describeItems,planChamberRoll,readShopFloors} from './gachaChambers.js';
import {readUltraWeek} from './ultraSpace.js';
import {planShiny} from './shinyRules.js';
import {getAvailability} from './pokedexUnlocks.js';
import {SEASON_CODE} from './seasonCalendar.js';
import {LIMITS} from './weeklyRules.js';
import {chamberWeek} from './adminRewardTesting.js';
const parse=v=>typeof v==='string'?JSON.parse(v):v;
const tables=['users','coins','chronicles_verified_links','chronicles_seasons','chronicles_season_weeks',
 'chronicles_shops','chronicles_shop_products','chronicles_gacha_chamber_rates','gacha_items','chronicles_gacha_rolls',
 'chronicles_shop_orders','chronicles_shop_order_lines','chronicles_shiny_tickets','chronicles_pokedex_type_weeks','pdx_pokemon_forms'];
const first=(rows,message)=>{if(rows.length!==1)throw problem(409,message);return rows[0];};
function response(row,replayed){
 const saved=parse(row.item);
 return {id:row.id,keyType:Number(row.key_type),item:saved,rewards:saved.rewards??null,count:saved.count??1,rouletteItems:parse(row.roulette),replayed};
}
export function createGachaService({pool,getSeason,random,bridgeEnabled}){
 async function roll(userId,body){
  if(!body||!UUID(body.requestId))throw problem(400,'Identificador de tirada inválido.');
  const id=body.requestId,k=body.keyType,shiny=k===5,col=shiny?null:keyColumn(k),count=body.count??1;
  if(![1,10].includes(count)||(shiny&&count!==1))throw problem(400,'Elige 1 o 10 aperturas; Variocolor solo individual.');
  const [engines]=await pool.execute('SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('+tables.map(()=>'?').join(',')+')',tables);
  if(engines.length!==tables.length||engines.some(r=>r.ENGINE!=='InnoDB'))throw problem(409,'El gacha todavía no tiene sus tablas transaccionales preparadas.');
  await ensureRewardSchema(pool);
  const c=await pool.getConnection();
  try{
   await c.beginTransaction();
   const [users]=await c.execute('SELECT id,discordid,minecraftuuid,minecraftuser,rol FROM users WHERE id=? FOR UPDATE',[userId]);
   const u=first(users,'Usuario no válido.');
   // Replay only for the same authenticated owner and same key.
   const [existing]=await c.execute('SELECT id,user_id,key_type,item,roulette FROM chronicles_gacha_rolls WHERE id=? FOR UPDATE',[id]);
   if(existing.length){
    const old=existing[0];
    if(String(old.user_id)!==String(u.id)||Number(old.key_type)!==k||Number(parse(old.item).count??1)!==count)throw problem(409,'Identificador de tirada ya utilizado.');
    const saved=response(old,true);
    await c.commit();return saved;
   }
   if(!bridgeEnabled())throw problem(409,'La entrega de premios todavía no está configurada.');
   if(!/^\d{15,22}$/.test(u.discordid||'')||!UUID(u.minecraftuuid)||! /^[A-Za-z0-9_]{3,16}$/.test(u.minecraftuser||''))throw problem(409,'Vincula tu cuenta de Minecraft antes de usar el gacha.');
   const [links]=await c.execute('SELECT minecraft_uuid,minecraft_name FROM chronicles_verified_links WHERE discord_id=? FOR UPDATE',[u.discordid]);
   const link=first(links,'Necesitas verificar tu cuenta de Minecraft.');
   if(link.minecraft_uuid!==u.minecraftuuid||link.minecraft_name.toLowerCase()!==u.minecraftuser.toLowerCase())throw problem(409,'Vinculación de Minecraft no válida.');
   const [matches]=await c.execute('SELECT id FROM users WHERE discordid=? OR minecraftuuid=? FOR UPDATE',[u.discordid,u.minecraftuuid]);
   first(matches,'Hay cuentas duplicadas.');
   const [wallet]=await c.execute(shiny?'SELECT id FROM coins WHERE id=? FOR UPDATE':'SELECT CAST('+col+' AS CHAR) AS n FROM coins WHERE id=? FOR UPDATE',[u.discordid]);
   first(wallet,'Cartera no disponible.');
   const n=shiny?(await c.execute('SELECT CAST(quantity AS CHAR) AS n FROM chronicles_shiny_tickets WHERE discord_id=? FOR UPDATE',[u.discordid]))[0][0]?.n??'0':wallet[0].n;
   if(!/^\d+$/.test(String(n))||BigInt(n)<BigInt(count))throw problem(409,'No tienes suficientes llaves de esta cámara.');
   const {id:seasonId,state}=await getSeason(c,true);
   if(shiny&&body.testWeek!==undefined)throw problem(400,'La prueba solo está disponible para cámaras de objetos.');
   const week=chamberWeek(state,u.rol,body.testWeek);
   if(!shiny){
   const [products]=await c.execute("SELECT p.unlock_week,p.active,s.active AS shop_active FROM chronicles_shop_products p JOIN chronicles_shops s ON s.id=p.shop_id WHERE s.code='server' AND s.currency='PC' AND p.code=? AND p.delivery=? FOR UPDATE",['key-'+k,'key']);
   const p=first(products,'Gacha no disponible.');
   // Use real shop unlock week, not the old hardcoded 1/2/4/6 schedule.
   if(Number(p.active)!==1||Number(p.shop_active)!==1||Number(p.unlock_week)>week)throw problem(409,'Este gacha todavía no está disponible en la temporada.');
   }
   // Owned Variocolor tickets are independent of whether the shop sells them this week.
   let plans;
   if(shiny)plans=[planShiny(await getAvailability(c,{seasonId,week:state.progression_week}))];
   else{
    const [rates]=await c.execute('SELECT rareza,weight_bp FROM chronicles_gacha_chamber_rates WHERE key_type=? ORDER BY rareza FOR UPDATE',[k]);
    const [items]=await c.execute('SELECT id,name,rareza,imagen,comando_mc,peso,key_type,unlock_week,enabled FROM gacha_items WHERE key_type=? AND enabled=1 ORDER BY id FOR UPDATE',[k]);
    const floors=await readShopFloors(c);
    const ultraWeek=await readUltraWeek(c,seasonId);
    const described=describeItems(items,floors,ultraWeek);
    plans=Array.from({length:count},()=>planChamberRoll(described,rates,Number(week),random));
   }
   const h=createHash('sha256').update('gacha:'+id+':'+k+':'+count).digest('hex');
   // One order and one immutable roll per batch; every prize has its own line.
   // Nothing can reach the game before the player collects it after reveal.
   await c.execute('INSERT INTO chronicles_shop_orders(id,user_id,discord_id,minecraft_uuid,minecraft_name,season_id,request_hash,pd,pc) VALUES(?,?,?,?,?,?,?,?,?)',
    [id,String(u.id),u.discordid,u.minecraftuuid,u.minecraftuser,seasonId,h,0,0]);
   const rewards=[];
   for(const [index,planned] of plans.entries()){
    const item={...planned.item,...(body.testWeek===undefined?{}:{testWeek:week})};
    const delivery=planned.delivery;
    const snapshot={...delivery,claimRequired:true,claimDecision:'undecided',...(!shiny?{claimOnly:true}:{}),gacha:{item,pull:index+1,count}};
    const [line]=await c.execute("INSERT INTO chronicles_shop_order_lines(order_id,product_id,name,currency,subtotal,units,delivered,delivery,snapshot,state) VALUES(?,0,?,'PC',0,?,0,?,?,?)",
      [id,shiny?'Pokémon shiny: '+item.name:item.name,delivery.units,delivery.type,JSON.stringify(snapshot),'unclaimed']);
    rewards.push({...item,lineId:String(line.insertId),pull:index+1});
   }
   const [stored]=await c.execute("SELECT state FROM chronicles_shop_order_lines WHERE order_id=? FOR UPDATE",[id]);
   if(stored.length!==count||stored.some(r=>r.state!=='unclaimed'))throw problem(409,'No se guardaron todos los premios. No se ha gastado ninguna llave.');
   const item={...rewards[0],count,rewards};
   const roulette=plans[0].roulette;
   await c.execute('INSERT INTO chronicles_gacha_rolls(id,user_id,key_type,item,roulette) VALUES(?,?,?,?,?)',[id,String(u.id),k,JSON.stringify(item),JSON.stringify(roulette)]);
   const [r]=shiny?await c.execute('UPDATE chronicles_shiny_tickets SET quantity=quantity-1 WHERE discord_id=? AND quantity>0',[u.discordid]):await c.execute('UPDATE coins SET '+col+'='+col+'-? WHERE id=? AND '+col+'>=?',[count,u.discordid,count]);
   if(r.affectedRows!==1)throw problem(409,'La llave no está disponible.');
   await c.commit();
   return {id,keyType:k,item,rewards,count,rouletteItems:roulette,replayed:false};
  }catch(e){await c.rollback();throw e;}finally{c.release();}
 }
 async function history(userId){
  const [rows]=await pool.execute(`SELECT g.id,g.key_type,g.item,g.created_at,
   l.snapshot,l.units,l.delivered,CASE WHEN l.state='processing' AND l.attempt_at<NOW()-INTERVAL 60 SECOND THEN 'review' ELSE l.state END state
   FROM chronicles_gacha_rolls g JOIN chronicles_shop_order_lines l ON l.order_id=g.id
   WHERE g.user_id=? ORDER BY g.created_at DESC,g.id DESC LIMIT 20`,[String(userId)]);
  return rows.map(({item,snapshot,...r})=>({...r,item:parse(snapshot)?.gacha?.item??parse(item)}));
 }
 async function keys(userId){
  // Read authoritative linked identity, not stale claims in a cookie.
  const [rows]=await pool.execute("SELECT c.Key1,c.Key2,c.Key3,c.Key4,CAST(COALESCE(t.quantity,0) AS CHAR) AS Key5,CAST(COALESCE(w.quantity,0) AS CHAR) AS Key6,COALESCE(JSON_UNQUOTE(JSON_EXTRACT(p.counters,'$.SSR')),'0') AS weekly_progress FROM users u JOIN coins c ON BINARY c.id=BINARY u.discordid LEFT JOIN chronicles_shiny_tickets t ON BINARY t.discord_id=BINARY u.discordid LEFT JOIN chronicles_weekly_tickets w ON BINARY w.discord_id=BINARY u.discordid LEFT JOIN chronicles_seasons s ON s.code=? LEFT JOIN chronicles_weekly_pity p ON p.season_id=s.id AND BINARY p.discord_id=BINARY u.discordid WHERE u.id=? LIMIT 2",[SEASON_CODE,userId]);
  const {weekly_progress,...keys}=rows.length===1?rows[0]:{Key1:0,Key2:0,Key3:0,Key4:0,Key5:0,Key6:0,weekly_progress:0};
  const progress=Number(weekly_progress);
  return {...keys,weeklyProgress:Number.isInteger(progress)&&progress>=0&&progress<=LIMITS.SSR?progress:null,weeklyGuarantee:LIMITS.SSR};
 }
 return {roll,history,keys};
}
