import {randomUUID,createHash} from 'node:crypto';
import {assertAdmin} from './adminAccounts.js';
import {maintenanceReason} from './accountMaintenance.js';
const fail=(message,status=409)=>Object.assign(Error(message),{status});
// Production requires an explicit, exact database allowlist in addition to the
// normal maintenance switches. A configured name is never trusted over DATABASE().
export const resetEnabled=(env=process.env)=>!maintenanceReason(env,'CHRONICLES_ACCOUNT_RESETS');
export const testDatabase=name=>typeof name==='string'&&/^(s1_bot_pruebas_[0-9_]+|chronicles_(dev|staging|demo)(_[a-z0-9_]+)?)$/i.test(name);
export function resetDatabaseAllowed(db,env=process.env){
 if(env.DB_NAME&&env.DB_NAME!==db)return false;
 if(testDatabase(db))return true;
 return typeof db==='string'&&db.length>0&&env.NODE_ENV==='production'
   &&env.CHRONICLES_ACCOUNT_RESET_DATABASE===db&&env.DB_NAME===db;
}
const block=(message,status=403)=>({message,status});
export function resetBlock({env=process.env,enabled=resetEnabled(env),db,status,actor,target,role,demoWeek=0}){
 if(!enabled)return block(maintenanceReason(env,'CHRONICLES_ACCOUNT_RESETS')||'Reinicio desactivado.');
 if(!resetDatabaseAllowed(db,env))return block('Base no autorizada para reinicio. En producción requiere autorización expresa de la base conectada.');
 if(!['entrenador','usuario'].includes(role)||String(actor)===String(target))return block('Solo se puede reiniciar otro entrenador.');
 if(!status)return block('No se pudo comprobar el calendario. Revisa la configuración de temporada.',409);
 if(status!=='draft')return block('La temporada debe estar en preparación, sin fecha de inicio.',409);
 if(Number(demoWeek)!==0)return block('Desactiva la semana de demostración antes de reiniciar.',409);
 return null;
}
const rows=async(c,sql,args=[])=>{const [r]=await c.execute(sql,args);return r;};
const execute=async(c,sql,args=[])=>{const [r]=await c.execute(sql,args);return r;};
const tables=['users','coins','carrito','chronicles_account_admin_events','chronicles_bank_operations','chronicles_gacha_rolls','chronicles_weekly_rolls','chronicles_weekly_pity','chronicles_weekly_tickets','chronicles_shiny_tickets','chronicles_shop_orders','chronicles_shop_order_lines','chronicles_shop_delivery_receipts','chronicles_streak_progress','chronicles_streak_claims','chronicles_shop_favorites','chronicles_seasons','chronicles_season_weeks'];
const enc=v=>JSON.stringify(v,(_k,x)=>typeof x==='bigint'?x.toString():x);
const rowLimit=10000;
function limited(r){if(r.length>rowLimit)throw fail('Demasiados registros para un reinicio interactivo. Usa mantenimiento controlado.');return r;}
export function checkResetPermission(options){
 const reason=resetBlock(options);
 if(reason)throw fail(reason.message,reason.status);
}
const isDaily=(o,lines)=>lines.length>0&&lines.every(l=>{
 try{return (typeof l.snapshot==='string'?JSON.parse(l.snapshot):l.snapshot)?.source==='daily';}catch{return false;}
});
export function archiveIdentifiers(id){return {owner:'reset:'+id,uuid:'reset:'+id.slice(0,30)};}
export async function accountReset(c,{actor,target,body,getSeason,env=process.env,enabled=resetEnabled(env),apply=false}){
 if(!/^\d+$/.test(String(target)))throw fail('Usuario no válido.',400);
 if(!enabled)throw fail(maintenanceReason(env,'CHRONICLES_ACCOUNT_RESETS')||'Reinicio desactivado.',403);
 await assertAdmin(c,actor);
 const [db]=await rows(c,'SELECT DATABASE() AS db');
 if(!resetDatabaseAllowed(db?.db,env))throw fail('Base no autorizada para reinicio. En producción requiere autorización expresa de la base conectada.',403);
 const engines=await rows(c,'SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('+tables.map(()=>'?').join(',')+')',tables);
 if(engines.length!==tables.length||engines.some(r=>r.ENGINE!=='InnoDB'))throw fail('Falta una tabla transaccional del reinicio.');
 const users=await rows(c,'SELECT id,username,rol,discordid,minecraftuuid,current_streak,last_claim_date,claimed_rewards,last_login_date,pending_claims,pending_gacha FROM users WHERE id=? FOR UPDATE',[target]);
 if(users.length!==1)throw fail('Usuario no encontrado.',404);
 const u=users[0],uid=String(u.id),d=u.discordid||null;
 // Align with the existing user -> wallet -> season lock order.
 const matches=d||u.minecraftuuid?await rows(c,'SELECT id FROM users WHERE (discordid IS NOT NULL AND discordid=?) OR (minecraftuuid IS NOT NULL AND minecraftuuid=?) FOR UPDATE',[d,u.minecraftuuid||null]):[{id:uid}];
 if(matches.length!==1)throw fail('Identidad duplicada. No se puede reiniciar.');
 const wallet=d?await rows(c,'SELECT CAST(pokedolares AS CHAR) PD,CAST(pokecoins AS CHAR) PC,Key1,Key2,Key3,Key4 FROM coins WHERE BINARY id=BINARY ? FOR UPDATE',[d]):[];
 if(d&&wallet.length!==1)throw fail('Monedero ausente o duplicado.');
 const {state}=await getSeason(c,true);
 checkResetPermission({env,enabled,db:db.db,status:state.status,demoWeek:state.demo_week??0,actor,target:uid,role:u.rol});
 const orderRows=limited(await rows(c,'SELECT id,user_id,discord_id,minecraft_uuid,minecraft_name,season_id,request_hash,CAST(pd AS CHAR) pd,CAST(pc AS CHAR) pc,created_at FROM chronicles_shop_orders WHERE user_id=? ORDER BY id FOR UPDATE',[uid]));
 if(d&&orderRows.some(o=>String(o.discord_id)!==d))throw fail('Pedidos con identidad incoherente. Revisión manual.');
 if(d||u.minecraftuuid){const conflicts=await rows(c,'SELECT id FROM chronicles_shop_orders WHERE (discord_id=? OR minecraft_uuid=?) AND user_id<>? LIMIT 1 FOR UPDATE',[d,u.minecraftuuid||null,uid]);if(conflicts.length)throw fail('Hay pedidos de esta identidad asociados a otra cuenta. Revisión manual.');}
 const lines=limited(await rows(c,'SELECT l.* FROM chronicles_shop_order_lines l JOIN chronicles_shop_orders o ON o.id=l.order_id WHERE o.user_id=? ORDER BY l.id FOR UPDATE',[uid]));
 if(lines.some(l=>['processing','review'].includes(l.state)||l.attempt))throw fail('Hay entregas en curso o en revisión. Resuélvelas antes de reiniciar.');
 const bankPending=d?await rows(c,"SELECT op_id FROM chronicles_bank_operations WHERE discord_id=? AND status='pending' FOR UPDATE",[d]):[];
 if(bankPending.length)throw fail('Hay operaciones bancarias pendientes. Resuélvelas antes de reiniciar.');
 const regular=limited(await rows(c,'SELECT id FROM chronicles_gacha_rolls WHERE user_id=? FOR UPDATE',[uid]));
 const weekly=limited(await rows(c,'SELECT id FROM chronicles_weekly_rolls WHERE user_id=? FOR UPDATE',[uid]));
 const rollIds=new Set([...regular,...weekly].map(r=>r.id));
 if([...rollIds].some(id=>!orderRows.some(o=>o.id===id)))throw fail('Historial de tiradas no coincide con los pedidos.');
 const claims=limited(await rows(c,'SELECT * FROM chronicles_streak_claims WHERE user_id=? FOR UPDATE',[uid]));
 if(claims.some(r=>r.status==='processing'||r.status==='error'))throw fail('Hay recompensas diarias en revisión o en curso.');
 const progress=await rows(c,'SELECT * FROM chronicles_streak_progress WHERE user_id=? FOR UPDATE',[uid]);
 const favorites=limited(await rows(c,'SELECT * FROM chronicles_shop_favorites WHERE user_id=? FOR UPDATE',[uid]));
 const tickets={};
 if(d){
  for(const table of ['chronicles_weekly_tickets','chronicles_shiny_tickets'])tickets[table]=await rows(c,'SELECT discord_id,CAST(quantity AS CHAR) quantity FROM '+table+' WHERE discord_id=? FOR UPDATE',[d]);
  tickets.chronicles_weekly_pity=await rows(c,'SELECT discord_id,season_id,counters,CAST(total AS CHAR) total FROM chronicles_weekly_pity WHERE discord_id=? FOR UPDATE',[d]);
 }
 // The legacy Discord cart identifies its owner by Discord ID; username only for old rows without an ID.
 const cart=limited(await rows(c,'SELECT * FROM carrito WHERE (user_id IS NOT NULL AND BINARY user_id=BINARY ?) OR ((user_id IS NULL OR user_id=\'\') AND BINARY username=BINARY ?) FOR UPDATE',[d,u.username]));
 const byOrder=new Map();for(const line of lines){if(!byOrder.has(line.order_id))byOrder.set(line.order_id,[]);byOrder.get(line.order_id).push(line);}
 const daily=orderRows.filter(o=>isDaily(o,byOrder.get(o.id)||[]));
 const dailySet=new Set(daily.map(o=>o.id));
 for(const claim of claims){
  const h=createHash('sha256').update(JSON.stringify(['chronicles-daily-v1',String(claim.season_id),uid,Number(claim.day_number),false])).digest('hex');
  const existing=orderRows.find(o=>o.id.replaceAll('-','')===h.slice(0,32));
  if(existing&&!dailySet.has(existing.id))throw fail('Pedido diario legado sin clasificación segura.');
 }
 if(daily.some(o=>rollIds.has(o.id)))throw fail('Pedido diario con tiradas asociadas.');
 // Validate deterministic IDs instead of interpreting any JSON tag as authority.
 for(const o of daily){const l=byOrder.get(o.id)[0],s=typeof l.snapshot==='string'?JSON.parse(l.snapshot):l.snapshot;
  const h=createHash('sha256').update(JSON.stringify(['chronicles-daily-v1',String(o.season_id),uid,s.day,s.test])).digest('hex');
  if(h!==o.request_hash||o.id.replaceAll('-','')!==h.slice(0,32))throw fail('Identificador diario no reconocido. Revisión manual.');
 }
 const before={u,wallet,orders:orderRows.map(o=>({id:o.id,discord_id:o.discord_id,minecraft_uuid:o.minecraft_uuid,minecraft_name:o.minecraft_name})),lines:lines.map(l=>({id:l.id,order_id:l.order_id,state:l.state,delivered:l.delivered})),claims,progress,favorites,tickets,cart};
 const summary={orders:orderRows.length,prizes:lines.length,rolls:regular.length+weekly.length,claims:claims.length,cart:cart.length,favorites:favorites.length,wallet:wallet[0]||null};
 const fingerprint=createHash('sha256').update(enc(before)).digest('hex');
 if(!apply)return {username:u.username,summary,fingerprint};
 if(!body||body.confirm!==u.username||body.fingerprint!==fingerprint||typeof body.reason!=='string'||body.reason.trim().length<5||body.reason.length>200)throw fail('Revisa la vista previa y confirma nombre y motivo; los datos pueden haber cambiado.',400);
 const resetId=randomUUID(),archive=archiveIdentifiers(resetId),dailyMoves=[];
 // Regular order and roll primary keys remain occupied: an old request cannot become a new purchase.
 await execute(c,"UPDATE chronicles_shop_order_lines l JOIN chronicles_shop_orders o ON o.id=l.order_id SET l.state='rejected' WHERE o.user_id=? AND l.state IN ('pending','unclaimed')",[uid]);
 // Daily IDs are deterministic; retain old orders, lines and receipts under a new archival ID,
 // and rename the associated ledger operation so a future legitimate daily claim starts fresh.
 for(const o of daily){
  const replacement=randomUUID();
  await execute(c,'INSERT INTO chronicles_shop_orders(id,user_id,discord_id,minecraft_uuid,minecraft_name,season_id,request_hash,pd,pc,created_at) SELECT ?,?,?,?,minecraft_name,season_id,request_hash,pd,pc,created_at FROM chronicles_shop_orders WHERE id=?',[replacement,archive.owner,archive.owner,archive.uuid,o.id]);
  await execute(c,'UPDATE chronicles_shop_order_lines SET order_id=? WHERE order_id=?',[replacement,o.id]);
  await execute(c,'UPDATE chronicles_bank_operations SET op_id=? WHERE op_id=? AND discord_id=? AND kind=\'daily\'',['daily-reset-'+replacement,'daily-'+o.id,d]);
  await execute(c,'DELETE FROM chronicles_shop_orders WHERE id=?',[o.id]);
  dailyMoves.push({old:o.id,archived:replacement});
 }
 await execute(c,'UPDATE chronicles_gacha_rolls SET user_id=? WHERE user_id=?',[archive.owner,uid]);
 await execute(c,'UPDATE chronicles_weekly_rolls SET user_id=? WHERE user_id=?',[archive.owner,uid]);
 await execute(c,'UPDATE chronicles_shop_orders SET user_id=?,discord_id=?,minecraft_uuid=? WHERE user_id=?',[archive.owner,archive.owner,archive.uuid,uid]);
 await execute(c,'DELETE FROM chronicles_streak_claims WHERE user_id=?',[uid]);
 await execute(c,'DELETE FROM chronicles_streak_progress WHERE user_id=?',[uid]);
 await execute(c,'DELETE FROM chronicles_shop_favorites WHERE user_id=?',[uid]);
 for(const x of cart)await execute(c,"DELETE FROM carrito WHERE id=? AND ((user_id IS NOT NULL AND BINARY user_id=BINARY ?) OR ((user_id IS NULL OR user_id='') AND BINARY username=BINARY ?))",[x.id,d,u.username]);
 if(d){
  await execute(c,'UPDATE coins SET pokedolares=0,pokecoins=0,Key1=0,Key2=0,Key3=0,Key4=0 WHERE BINARY id=BINARY ?',[d]);
  for(const table of ['chronicles_weekly_tickets','chronicles_shiny_tickets','chronicles_weekly_pity'])await execute(c,'DELETE FROM '+table+' WHERE discord_id=?',[d]);
 }
 await execute(c,'UPDATE users SET current_streak=0,last_claim_date=NULL,claimed_rewards=NULL,last_login_date=NULL,pending_claims=NULL,pending_gacha=NULL WHERE id=?',[uid]);
 await execute(c,'INSERT INTO chronicles_account_admin_events(actor_id,target_id,action,detail) VALUES(?,?,?,?)',[String(actor),uid,'reset',enc({resetId,reason:body.reason.trim(),summary,before,dailyMoves,archive})]);
 return {username:u.username,resetId,summary};
}
