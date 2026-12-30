import {createHash} from 'node:crypto';
import {snapshot,readReward} from './streakCatalog.js';
import {prepareItem} from './itemDelivery.js';
import {UUID,problem} from './gachaRules.js';

const one=(rows,msg)=>{if(rows.length!==1)throw problem(409,msg);return rows[0];};
export function dailyOrderIdentity(seasonId,userId,day,test=false){
 const hash=createHash('sha256').update(JSON.stringify(['chronicles-daily-v1',String(seasonId),String(userId),day,test])).digest('hex');
 const h=hash.slice(0,32);
 return {id:[h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-'),hash};
}
export function dailyPackages(day,raw){
 const data=snapshot(day,readReward(raw));
 return {data,items:data.items.map(i=>({...prepareItem(i.registry,i.variant?{'pixelmon:poke_ball':i.variant}:{},i.quantity),name:i.name}))};
}
export async function assertDailyEngines(pool){
 const tables=['users','coins','chronicles_verified_links','chronicles_seasons','chronicles_season_weeks','chronicles_streak_progress','chronicles_streak_claims','chronicles_streak_rewards','chronicles_shop_orders','chronicles_shop_order_lines','chronicles_bank_operations','chronicles_weekly_tickets'];
 const [rows]=await pool.execute('SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('+tables.map(()=>'?').join(',')+')',tables);
 if(rows.length!==tables.length||rows.some(r=>r.ENGINE!=='InnoDB'))throw problem(409,'La entrega diaria necesita tablas transaccionales.');
 const [cols]=await pool.execute("SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chronicles_bank_operations' AND COLUMN_NAME='kind'");
 if(!cols[0]?.COLUMN_TYPE?.includes("'daily'"))throw problem(409,'Ejecuta la instalación de entrega diaria antes de canjear.');
}
export async function lockDailyIdentity(c,userId){
 const [rows]=await c.execute('SELECT id,rol,discordid,minecraftuuid,minecraftuser FROM users WHERE id=? FOR UPDATE',[userId]);
 const u=one(rows,'Usuario no válido.');
 if(!/^\d{15,22}$/.test(u.discordid||'')||!UUID(u.minecraftuuid)||! /^[A-Za-z0-9_]{3,16}$/.test(u.minecraftuser||''))throw problem(409,'Vincula tu cuenta de Minecraft antes de canjear.');
 const [links]=await c.execute('SELECT minecraft_uuid,minecraft_name FROM chronicles_verified_links WHERE discord_id=? FOR UPDATE',[u.discordid]);
 const l=one(links,'Verifica tu cuenta de Minecraft.');
 if(l.minecraft_uuid!==u.minecraftuuid||l.minecraft_name.toLowerCase()!==u.minecraftuser.toLowerCase())throw problem(409,'Vinculación no válida.');
 const [matches]=await c.execute('SELECT id FROM users WHERE discordid=? OR minecraftuuid=? FOR UPDATE',[u.discordid,u.minecraftuuid]);
 one(matches,'Hay cuentas duplicadas.');
 const [wallet]=await c.execute('SELECT CAST(pokedolares AS CHAR) PD,CAST(Key1 AS CHAR) K1,CAST(Key2 AS CHAR) K2,CAST(Key3 AS CHAR) K3,CAST(Key4 AS CHAR) K4 FROM coins WHERE id=? FOR UPDATE',[u.discordid]);
 const balance=one(wallet,'El banco no está disponible.');
 if(['PD','K1','K2','K3','K4'].some(k=>!/^\d+$/.test(String(balance[k]))))throw problem(409,'Cartera bancaria no válida.');
 return u;
}
// Caller holds the user, wallet and season locks; all writes belong to the same transaction.
export async function queueDaily(c,{u,seasonId,day,raw,test=false,bridgeEnabled}){
 const {id,hash}=dailyOrderIdentity(seasonId,u.id,day,test);
 const [existing]=await c.execute('SELECT user_id,request_hash FROM chronicles_shop_orders WHERE id=? FOR UPDATE',[id]);
 if(existing.length){
  if(existing.length!==1||String(existing[0].user_id)!==String(u.id)||existing[0].request_hash!==hash)throw problem(409,'Identificador de diario en conflicto.');
  return {id,replayed:true};
 }
 const {data,items}=dailyPackages(day,raw);
 if(items.length&&!bridgeEnabled())throw problem(409,'La entrega de Minecraft todavía no está configurada.');
 const detail=(test?'Prueba diaria':'Recompensa diaria')+' · Día '+day;
 await c.execute('INSERT INTO chronicles_shop_orders(id,user_id,discord_id,minecraft_uuid,minecraft_name,season_id,request_hash,pd,pc) VALUES(?,?,?,?,?,?,?,?,?)',[id,String(u.id),u.discordid,u.minecraftuuid,u.minecraftuser,seasonId,hash,0,0]);
 const line=async(name,units,delivery,spec,state)=>c.execute("INSERT INTO chronicles_shop_order_lines(order_id,product_id,name,currency,subtotal,units,delivered,delivery,snapshot,state) VALUES(?,0,?,'PD',0,?,?,?,?,?)",[id,name,units,state==='completed'?units:0,delivery,JSON.stringify({...spec,source:'daily',day,test,claimRequired:false}),state]);
 for(const item of items)await line(detail+' · '+item.name,item.units,'item',{...item,type:'item'},'pending');
 if(data.pokedolares)await line(detail+' · PokéDólares',data.pokedolares,'manual',{type:'bank_credit',currency:'PD'},'completed');
 for(let i=0;i<4;i++)if(data.keys[i])await line(detail+' · Llave '+(i+1),data.keys[i],'key',{type:'key',keyType:i+1},'completed');
 if(data.medallions){
  await line(detail+' · Medallón Onírico',data.medallions,'key',{type:'key',keyType:6,image:'/img/shops/artwork/chronicles_medallion_weekly.webp'},'completed');
  await c.execute('INSERT INTO chronicles_weekly_tickets(discord_id,quantity) VALUES(?,?) ON DUPLICATE KEY UPDATE quantity=quantity+VALUES(quantity)',[u.discordid,data.medallions]);
 }
 if(data.pokedolares||data.keys.some(Boolean)){
  const [updated]=await c.execute('UPDATE coins SET pokedolares=pokedolares+?,Key1=Key1+?,Key2=Key2+?,Key3=Key3+?,Key4=Key4+? WHERE id=?',[data.pokedolares,...data.keys,u.discordid]);
  if(updated.affectedRows!==1)throw problem(409,'No se pudo abonar la recompensa.');
 }
 await c.execute("INSERT INTO chronicles_bank_operations(op_id,discord_id,kind,status,pd_credit,detail,finished_at) VALUES(?,?,'daily','completed',?,?,NOW())",['daily-'+id,u.discordid,data.pokedolares,detail]);
 return {id,data,replayed:false};
}
export async function dailyDeliveryStatuses(db,userId,ids){
 if(!ids.length)return new Map();
 const [rows]=await db.execute("SELECT l.order_id,l.state,l.units,l.delivered,CASE WHEN l.state='processing' AND l.attempt_at<NOW()-INTERVAL 60 SECOND THEN 1 ELSE 0 END stale FROM chronicles_shop_order_lines l JOIN chronicles_shop_orders o ON o.id=l.order_id WHERE o.user_id=? AND o.id IN ("+ids.map(()=>'?').join(',')+")",[String(userId),...ids]);
 const groups=new Map();
 for(const r of rows){if(!groups.has(r.order_id))groups.set(r.order_id,[]);groups.get(r.order_id).push(r);}
 return new Map([...groups].map(([id,lines])=>[id,lines.some(l=>l.state==='review'||Number(l.stale)===1)?'error':lines.every(l=>l.state==='completed'&&Number(l.delivered)===Number(l.units))?'delivered':lines.some(l=>l.state==='processing')?'processing':'pending']));
}
