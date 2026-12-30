import {createHash,randomUUID} from 'node:crypto';
import {pool} from '../config/db.js';
import {getGameplaySeason as getSeason} from './season.service.js';
import {validateCart,createCartQuote} from './cartQuote.js';
import {resolveItem} from './itemDelivery.js';
import {medallionAllowance,assertMedallionAllowance,isMedallion} from './weeklyPurchaseLimit.js';
import {gachaImageUrl} from './gachaImage.js';
import {dailyOrderIdentity,dailyDeliveryStatuses} from './streakDelivery.js';
import {deliveryAllowedSql,unlockLevelOf,rewardSeason,rewardAvailability} from './gachaRewardState.js';
export const fail=(status,message)=>Object.assign(new Error(message),{status});
export const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
export const enabled=()=>process.env.CHRONICLES_SHOP_CHECKOUT==='1';
export const bridgeEnabled=()=>/^[0-9a-f]{64}$/.test(process.env.CHRONICLES_DELIVERY_KEY||'');
export const hashQuote=q=>createHash('sha256').update(JSON.stringify(q.lines.slice().sort((a,b)=>a.id-b.id||a.size-b.size))).digest('hex');
const hashRequest=(lines,quote)=>createHash('sha256').update(JSON.stringify([lines.slice().sort((a,b)=>a.id-b.id||a.size-b.size),quote])).digest('hex');
const online=new Map();
export function noteOnline(players){online.clear();for(const p of players)online.set(p.uuid,Date.now());}
export const isOnline=id=>Date.now()-(online.get(id)||0)<15000;
async function tx(fn){const c=await pool.getConnection();try{await c.beginTransaction();const result=await fn(c);await c.commit();return result;}catch(e){await c.rollback();throw e;}finally{c.release();}}
const exact=v=>{if(v==null||!/^\d+$/.test(String(v)))throw fail(409,'Cartera no válida.');return BigInt(v);};
const productSql='SELECT p.*,s.currency,s.code AS shop_code,s.active AS shop_active FROM chronicles_shop_products p JOIN chronicles_shops s ON s.id=p.shop_id';
// Historical order identifiers/snapshots remain immutable. A pending reward follows the
// same trainer and Discord wallet only after the current Minecraft account is verified.
const deliveryIdentityJoin=(outer=false)=>{
 const join=outer?' LEFT JOIN ':' JOIN ';
 return join+'users recipient ON BINARY CAST(recipient.id AS CHAR)=BINARY o.user_id AND BINARY recipient.discordid=BINARY o.discord_id'+join+'chronicles_verified_links proof ON BINARY proof.discord_id=BINARY recipient.discordid AND BINARY proof.minecraft_uuid=BINARY recipient.minecraftuuid AND BINARY LOWER(proof.minecraft_name)=BINARY LOWER(recipient.minecraftuser)';
};
export async function checkout(userId,body){
 if(!uuid(body?.requestId)||!/^([0-9a-f]{64})$/.test(body?.quote||''))throw fail(400,'Confirmación no válida.');
 const lines=validateCart(body.lines), h=hashRequest(lines,body.quote);
 const [engines]=await pool.query("SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('coins','users','chronicles_verified_links','chronicles_bank_operations','chronicles_shop_orders','chronicles_shop_order_lines','chronicles_shop_products','chronicles_shops','chronicles_shiny_tickets','chronicles_weekly_tickets')");
 if(engines.length!==10||engines.some(r=>r.ENGINE!=='InnoDB'))throw fail(409,'La base de datos no cumple los requisitos transaccionales.');
 return tx(async c=>{
  const [u]=await c.execute('SELECT id,discordid,minecraftuuid,minecraftuser FROM users WHERE id=? FOR UPDATE',[userId]);
  if(u.length!==1)throw fail(403,'Usuario no válido.');
  const user=u[0];
  const [old]=await c.execute('SELECT id,user_id,request_hash FROM chronicles_shop_orders WHERE id=? FOR UPDATE',[body.requestId]);
  if(old.length){if(String(old[0].user_id)!==String(userId)||old[0].request_hash!==h)throw fail(409,'Identificador de compra ya utilizado.');return {id:old[0].id,replayed:true};}
  if(!enabled())throw fail(403,'Compras desactivadas.');
  if(!/^\d{15,22}$/.test(user.discordid||'')||!uuid(user.minecraftuuid)||! /^[A-Za-z0-9_]{3,16}$/.test(user.minecraftuser||''))throw fail(409,'Vincula tu cuenta de Minecraft antes de comprar.');
  const [link]=await c.execute('SELECT minecraft_uuid,minecraft_name FROM chronicles_verified_links WHERE discord_id=? FOR UPDATE',[user.discordid]);
  if(link.length!==1||link[0].minecraft_uuid!==user.minecraftuuid||link[0].minecraft_name.toLowerCase()!==user.minecraftuser.toLowerCase())throw fail(409,'Necesitas verificar tu cuenta de Minecraft.');
  const [matches]=await c.execute('SELECT id FROM users WHERE discordid=? OR minecraftuuid=? FOR UPDATE',[user.discordid,user.minecraftuuid]);
  if(matches.length!==1)throw fail(409,'Hay cuentas duplicadas.');
  const [wallet]=await c.execute('SELECT CAST(pokedolares AS CHAR) PD,CAST(pokecoins AS CHAR) PC,CAST(Key1 AS CHAR) K1,CAST(Key2 AS CHAR) K2,CAST(Key3 AS CHAR) K3,CAST(Key4 AS CHAR) K4 FROM coins WHERE id=? FOR UPDATE',[user.discordid]);
  if(wallet.length!==1)throw fail(409,'Cartera bancaria no disponible.');
  const {id:seasonId,state}=await getSeason(c,true);
  const ids=[...new Set(lines.map(l=>l.id))].sort((a,b)=>a-b);
  const [products]=await c.execute(productSql+' WHERE p.id IN ('+ids.map(()=>'?').join(',')+') ORDER BY p.id FOR UPDATE',ids);
  const q=createCartQuote(lines,products,state);
  if(hashQuote(q)!==body.quote)throw fail(409,'El carrito ha cambiado. Revisa los precios y vuelve a confirmar.');
  if(q.lines.some(l=>l.delivery.type!=='key')&&!bridgeEnabled())throw fail(409,'La entrega automática aún no está configurada.');
  if(q.lines.reduce((a,l)=>a+l.units,0)>2000)throw fail(400,'Máximo 2.000 unidades por pedido.');
  if(products.some(isMedallion))assertMedallionAllowance(q,await medallionAllowance(c,{userId,minecraftuuid:user.minecraftuuid}));
  for(const p of products){if(isMedallion(p)||p.player_limit==null)continue;const [[r]]=await c.execute('SELECT COALESCE(SUM(l.units),0) n FROM chronicles_shop_order_lines l JOIN chronicles_shop_orders o ON o.id=l.order_id WHERE (o.user_id=? OR o.minecraft_uuid=?) AND o.season_id=? AND l.product_id=?',[String(userId),user.minecraftuuid,seasonId,p.id]);if(exact(r.n)+BigInt(q.lines.filter(l=>l.id===p.id).reduce((a,l)=>a+l.units,0))>BigInt(p.player_limit))throw fail(409,'Límite de temporada alcanzado: '+p.name);}
  if(exact(wallet[0].PD)<BigInt(q.totals.PD)||exact(wallet[0].PC)<BigInt(q.totals.PC))throw fail(409,'Saldo insuficiente en el banco.');
  const keys=[0,0,0,0,0,0];for(const l of q.lines)if(l.delivery.type==='key')keys[l.delivery.keyType-1]+=l.units;
  if(keys[4]>0)await c.execute('INSERT INTO chronicles_shiny_tickets(discord_id,quantity) VALUES(?,?) ON DUPLICATE KEY UPDATE quantity=quantity+VALUES(quantity)',[user.discordid,keys[4]]);
  if(keys[5]>0)await c.execute('INSERT INTO chronicles_weekly_tickets(discord_id,quantity) VALUES(?,?) ON DUPLICATE KEY UPDATE quantity=quantity+VALUES(quantity)',[user.discordid,keys[5]]);
  const vals=keys.slice(0,4).map((n,i)=>(exact(wallet[0]['K'+(i+1)])+BigInt(n)).toString());
  const id=body.requestId;
  await c.execute('INSERT INTO chronicles_shop_orders(id,user_id,discord_id,minecraft_uuid,minecraft_name,season_id,request_hash,pd,pc) VALUES(?,?,?,?,?,?,?,?,?)',[id,String(userId),user.discordid,user.minecraftuuid,user.minecraftuser,seasonId,h,q.totals.PD,q.totals.PC]);
  for(const l of q.lines)await c.execute('INSERT INTO chronicles_shop_order_lines(order_id,product_id,name,currency,subtotal,units,delivered,delivery,snapshot,state) VALUES(?,?,?,?,?,?,?,?,?,?)',[id,l.id,l.name,l.currency,l.subtotal,l.units,l.delivery.type==='key'?l.units:0,l.delivery.type,JSON.stringify({...l.delivery,image:l.bonus?'/img/pixelmon/HonorBall.webp':products.find(p=>p.id===l.id)?.image||null}),l.delivery.type==='key'?'completed':'pending']);
  const [r]=await c.execute('UPDATE coins SET pokedolares=?,pokecoins=?,Key1=?,Key2=?,Key3=?,Key4=? WHERE id=?',[(exact(wallet[0].PD)-BigInt(q.totals.PD)).toString(),(exact(wallet[0].PC)-BigInt(q.totals.PC)).toString(),...vals,user.discordid]);
  if(r.affectedRows!==1)throw fail(409,'Cartera ambigua.');
  await c.execute("INSERT INTO chronicles_bank_operations(op_id,discord_id,kind,status,pd_debit,pc_debit,detail,finished_at) VALUES(?,?,'shop','completed',?,?,?,NOW())",['shop-'+id,user.discordid,q.totals.PD,q.totals.PC,'Compra web '+id]);
  return {id,replayed:false};
 });
}
export async function orders(userId,admin=false){
 const identity=admin?'COALESCE(recipient.minecraftuser,o.minecraft_name) AS minecraft_name,proof.minecraft_uuid AS minecraft_uuid':'o.minecraft_name,o.minecraft_uuid';
 const [rows]=await pool.execute(`SELECT o.id,${identity},o.created_at,o.pd,o.pc,l.id line_id,l.name,l.units,l.delivered,l.delivery,CASE WHEN l.delivery='item' AND l.state='processing' AND l.attempt_at < NOW()-INTERVAL 60 SECOND THEN 'review' ELSE l.state END state,l.completed_by,COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(l.snapshot,'$.image')),'null'),NULLIF(JSON_UNQUOTE(JSON_EXTRACT(l.snapshot,'$.gacha.item.sprite')),'null')) AS image FROM chronicles_shop_orders o JOIN chronicles_shop_order_lines l ON l.order_id=o.id${admin?deliveryIdentityJoin(true):''} WHERE ${admin?"l.state IN ('pending','processing','review') AND "+deliveryAllowedSql():"o.user_id=?"} ORDER BY o.created_at DESC,l.id LIMIT 500`,admin?[]:[String(userId)]);
 return rows.map(({minecraft_uuid,completed_by,...r})=>({...r,...(admin?{completed_by,delivery_verified:Boolean(minecraft_uuid)}:{}),online:Boolean(minecraft_uuid)&&isOnline(minecraft_uuid)}));
}
// Whole orders per page: a large purchase cannot be cut in half by a line limit.
export async function groupedOrders(userId,rawPage){
 const requested=Number(rawPage??1);
 if(!Number.isSafeInteger(requested)||requested<1||requested>100000)throw fail(400,'Página no válida.');
 const pageSize=10;
 const [[count]]=await pool.execute('SELECT COUNT(*) AS n FROM chronicles_shop_orders o WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM chronicles_gacha_rolls g WHERE g.id=o.id) AND NOT EXISTS(SELECT 1 FROM chronicles_weekly_rolls w WHERE w.id=o.id)',[String(userId)]);
 const total=Number(count.n),page=Math.min(requested,Math.max(1,Math.ceil(total/pageSize)));
 const [rows]=await pool.execute(`SELECT o.id,o.created_at,o.pd,o.pc,l.id line_id,l.name,l.units,l.delivered,l.delivery,l.currency,l.subtotal,COALESCE(NULLIF(p.image,''),JSON_UNQUOTE(JSON_EXTRACT(l.snapshot,'$.image')),CASE WHEN l.product_id=0 AND l.name='Honor Ball (regalo)' THEN '/img/pixelmon/HonorBall.webp' END) AS image,
 CASE WHEN l.delivery='item' AND l.state='processing' AND l.attempt_at < NOW()-INTERVAL 60 SECOND THEN 'review' ELSE l.state END state
 FROM (SELECT id,created_at,pd,pc FROM chronicles_shop_orders so WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM chronicles_gacha_rolls g WHERE g.id=so.id) AND NOT EXISTS(SELECT 1 FROM chronicles_weekly_rolls w WHERE w.id=so.id) ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?) o
 JOIN chronicles_shop_order_lines l ON o.id=l.order_id LEFT JOIN chronicles_shop_products p ON p.id=l.product_id
 ORDER BY o.created_at DESC,o.id DESC,l.id`,[String(userId),pageSize,(page-1)*pageSize]);
 const byOrder=new Map();
 for(const {id,created_at,pd,pc,...line} of rows){
  if(!byOrder.has(id))byOrder.set(id,{id,created_at,pd,pc,lines:[]});
  byOrder.get(id).lines.push({...line,image:gachaImageUrl(line.image,{legacy:false})});
 }
 return {orders:[...byOrder.values()],page,pageSize,total};
}
export async function manualReserve(id,adminId){
 return tx(async c=>{const [r]=await c.execute(`SELECT l.*,proof.minecraft_uuid AS minecraft_uuid,o.season_id FROM chronicles_shop_order_lines l JOIN chronicles_shop_orders o ON o.id=l.order_id${deliveryIdentityJoin()} WHERE l.id=? AND ${deliveryAllowedSql()} FOR UPDATE`,[id]);const l=r[0];if(!l||l.delivery!=='manual'||l.state!=='pending')throw fail(409,'Servicio no pendiente o sin reclamar.');const unlock=unlockLevelOf(l.snapshot);if(unlock!=null&&rewardAvailability(await rewardSeason(c,l.season_id,true),unlock).locked)throw fail(409,'El nivel semanal todavía no permite entregar este Pokémon.');if(!isOnline(l.minecraft_uuid))throw fail(409,'El jugador debe estar conectado al juego.');await c.execute("UPDATE chronicles_shop_order_lines SET state='processing',completed_by=? WHERE id=?",[String(adminId),id]);return {message:'Servicio reservado para este administrador.'};});
}
export async function manualComplete(id,adminId){
 return tx(async c=>{const [r]=await c.execute('SELECT l.*,proof.minecraft_uuid AS minecraft_uuid FROM chronicles_shop_order_lines l JOIN chronicles_shop_orders o ON o.id=l.order_id'+deliveryIdentityJoin()+' WHERE l.id=? FOR UPDATE',[id]);const l=r[0];if(!l||l.delivery!=='manual'||l.state!=='processing'||String(l.completed_by)!==String(adminId))throw fail(409,'Reserva el servicio con tu cuenta de administrador.');if(!isOnline(l.minecraft_uuid))throw fail(409,'El jugador debe estar conectado al juego.');await c.execute("UPDATE chronicles_shop_order_lines SET state='completed',delivered=units,completed_by=? WHERE id=?",[String(adminId),id]);return {message:'Servicio registrado como entregado.'};});
}
// Read-only candidates. Even players with zero empty slots can have compatible stacks.
// Cursor prevents old blocked lines from permanently hiding later deliverable lines.
export async function stackOffers(players,after=0){
 noteOnline(players);
 if(!players.length)return [];
 const ids=players.map(p=>p.uuid);
 const [rows]=await pool.execute("SELECT l.id,l.units,l.delivered,l.snapshot,proof.minecraft_uuid AS minecraft_uuid FROM chronicles_shop_order_lines l JOIN chronicles_shop_orders o ON o.id=l.order_id"+deliveryIdentityJoin()+" WHERE l.state='pending' AND l.delivery='item' AND " + deliveryAllowedSql() + " AND l.id>? AND proof.minecraft_uuid IN ("+ids.map(()=>'?').join(',')+") ORDER BY l.id LIMIT 64",[after,...ids]);
 return rows.map(l=>{
  const s=typeof l.snapshot==='string'?JSON.parse(l.snapshot):l.snapshot;
  const item=resolveItem(s.registry_id,s.components);
  return {line:Number(l.id),uuid:l.minecraft_uuid,argument:item.argument,remaining:Math.min(990,l.units-l.delivered)};
 });
}
// The signed game server proposes a capacity for one exact line. Lock and revalidate
// before issuing an attempt. Never trust a client-supplied command or deliver old offers.
export async function claimStack(line,player,argument,capacity){
 if(!Number.isSafeInteger(line)||line<1||line>4294967295||!uuid(player)||typeof argument!=='string'||argument.length>512||!Number.isInteger(capacity)||capacity<1||capacity>990)throw fail(400,'Reserva de entrega no válida.');
 return tx(async c=>{
  const [rows]=await c.execute("SELECT l.*,proof.minecraft_uuid AS minecraft_uuid FROM chronicles_shop_order_lines l JOIN chronicles_shop_orders o ON o.id=l.order_id"+deliveryIdentityJoin()+" WHERE l.id=? AND l.state='pending' AND l.delivery='item' AND " + deliveryAllowedSql() + " AND proof.minecraft_uuid=? FOR UPDATE",[line,player]);
  const l=rows[0];if(!l)return null;
  const s=typeof l.snapshot==='string'?JSON.parse(l.snapshot):l.snapshot;
  const item=resolveItem(s.registry_id,s.components);
  if(item.argument!==argument)return null;
  const amount=Math.min(capacity,l.units-l.delivered,990);
  if(amount<1)return null;
  const attempt=randomUUID();
  await c.execute("UPDATE chronicles_shop_order_lines SET state='processing',attempt=?,attempt_units=?,attempt_at=NOW() WHERE id=?",[attempt,amount,l.id]);
  return {attempt,uuid:player,argument:item.argument,amount};
 });
}
export async function claim(players){
 noteOnline(players);
 const eligible=players.filter(p=>p.capacity>0);
 if(!eligible.length)return null;
 return tx(async c=>{
  const ids=eligible.map(p=>p.uuid);
  const [rows]=await c.execute("SELECT l.*,proof.minecraft_uuid AS minecraft_uuid FROM chronicles_shop_order_lines l JOIN chronicles_shop_orders o ON o.id=l.order_id"+deliveryIdentityJoin()+" WHERE l.state='pending' AND l.delivery='item' AND " + deliveryAllowedSql() + " AND proof.minecraft_uuid IN ("+ids.map(()=>'?').join(',')+") ORDER BY l.id LIMIT 1 FOR UPDATE",ids);
  const l=rows[0];if(!l)return null;
  const p=eligible.find(p=>p.uuid===l.minecraft_uuid), s=typeof l.snapshot==='string'?JSON.parse(l.snapshot):l.snapshot;
  const item=resolveItem(s.registry_id,s.components), amount=Math.min(p.capacity,l.units-l.delivered,36), attempt=randomUUID();
  await c.execute("UPDATE chronicles_shop_order_lines SET state='processing',attempt=?,attempt_units=?,attempt_at=NOW() WHERE id=?",[attempt,amount,l.id]);
  return {attempt,uuid:p.uuid,argument:item.argument,amount};
 });
}
export async function receipt(attempt,result){
 if(!uuid(attempt)||!['delivered','deferred','review'].includes(result))throw fail(400,'Recibo no válido.');
 return tx(async c=>{
  const [old]=await c.execute('SELECT result FROM chronicles_shop_delivery_receipts WHERE attempt=? FOR UPDATE',[attempt]);if(old.length){if(old[0].result!==result)throw fail(409,'Recibo distinto.');return {ok:true};}
  const [rows]=await c.execute("SELECT * FROM chronicles_shop_order_lines WHERE attempt=? AND state='processing' FOR UPDATE",[attempt]);const l=rows[0];if(!l)throw fail(409,'Intento desconocido.');
  const n=l.delivered+(result==='delivered'?l.attempt_units:0);
  await c.execute('INSERT INTO chronicles_shop_delivery_receipts(attempt,line_id,result) VALUES(?,?,?)',[attempt,l.id,result]);
  await c.execute('UPDATE chronicles_shop_order_lines SET delivered=?,state=?,attempt=NULL,attempt_units=NULL,attempt_at=NULL WHERE id=?',[n,result==='review'?'review':n===l.units?'completed':'pending',l.id]);
  // A normal daily claim is fulfilled only after the actual item receipts.
  const snapshot=typeof l.snapshot==='string'?JSON.parse(l.snapshot):l.snapshot;
  if(snapshot?.source==='daily'&&snapshot.test===false&&Number.isInteger(snapshot.day)){
   const [[o]]=await c.execute('SELECT user_id,season_id FROM chronicles_shop_orders WHERE id=?',[l.order_id]);
   if(o&&dailyOrderIdentity(o.season_id,o.user_id,snapshot.day).id===l.order_id){
    const status=(await dailyDeliveryStatuses(c,o.user_id,[l.order_id])).get(l.order_id);
    if(status)await c.execute('UPDATE chronicles_streak_claims SET status=? WHERE user_id=? AND season_id=? AND day_number=?',[status,o.user_id,o.season_id,snapshot.day]);
   }
  }
  // Only announce once, when the final automatic item line of this order is acknowledged.
  // An idempotent retry returns ok without another notification.
  if(result==='delivered'&&n===l.units){
   const [[summary]]=await c.execute(`SELECT o.id,proof.minecraft_uuid AS minecraft_uuid,COALESCE(SUM(i.units),0) units,
      SUM(CASE WHEN i.state NOT IN ('completed','rejected') THEN 1 ELSE 0 END) remaining
      FROM chronicles_shop_orders o JOIN chronicles_shop_order_lines i ON i.order_id=o.id${deliveryIdentityJoin()}
      WHERE o.id=? AND i.delivery='item' GROUP BY o.id,proof.minecraft_uuid`,[l.order_id]);
   if(summary&&Number(summary.remaining)===0)return {ok:true,notification:{order:summary.id,uuid:summary.minecraft_uuid,units:Number(summary.units)}};
  }
  return {ok:true};
 });
}
