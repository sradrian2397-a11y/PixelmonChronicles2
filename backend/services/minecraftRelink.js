import {assertAdmin,canonicalRole} from './adminAccounts.js';
import {maintenanceReason} from './accountMaintenance.js';
const fail=(message,status=409)=>Object.assign(Error(message),{status});
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
const discord=value=>typeof value==='string'&&/^\d{15,22}$/.test(value);
const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
const tables=['users','coins','chronicles_verified_links','chronicles_link_challenges','chronicles_bank_operations','chronicles_shop_orders','chronicles_shop_order_lines','chronicles_account_admin_events'];
// Use a controlled maintenance window until the Discord deposit path is tested end-to-end.
// The operator stops the bot as well; this flag alone cannot determine whether a remote bot is running.
export function relinkEnabled(env=process.env){
 return !maintenanceReason(env,'CHRONICLES_MINECRAFT_RELINKS');
}
export function parseMinecraftRelink(body){
 if(!object(body)||Object.keys(body).some(k=>!['minecraftuser','minecraftuuid','confirm','reason','expected'].includes(k))||!object(body.expected)||Object.keys(body.expected).length!==2||!Object.hasOwn(body.expected,'minecraftuuid')||!Object.hasOwn(body.expected,'minecraftuser')||[body.expected.minecraftuuid,body.expected.minecraftuser].some(v=>v!==null&&typeof v!=='string')||typeof body.confirm!=='string'||typeof body.reason!=='string'||body.reason.trim().length<5||body.reason.length>200)throw fail('Confirma el nombre, indica un motivo y conserva el estado original.',400);
 const minecraftuser=typeof body.minecraftuser==='string'?body.minecraftuser.trim():'';
 let minecraftuuid=typeof body.minecraftuuid==='string'?body.minecraftuuid.trim().toLowerCase():'';
 if(/^[0-9a-f]{32}$/.test(minecraftuuid))minecraftuuid=minecraftuuid.replace(/^(........)(....)(....)(....)(............)$/,'$1-$2-$3-$4-$5');
 if(!/^[A-Za-z0-9_]{3,16}$/.test(minecraftuser)||!uuid(minecraftuuid)||minecraftuuid==='00000000-0000-0000-0000-000000000000')throw fail('Nombre o UUID de Minecraft no válido.',400);
 return {minecraftuser,minecraftuuid,confirm:body.confirm,reason:body.reason.trim(),expected:body.expected};
}
export async function relinkMinecraft(c,actor,target,body,{enabled=relinkEnabled()}={}){
 if(!enabled)throw fail('Cambio de Minecraft desactivado. Activa mantenimiento, detén el bot y desconecta compras y entregas.',403);
 if(!/^[1-9]\d{0,19}$/.test(String(target)))throw fail('Usuario no válido.',400);
 const next=parseMinecraftRelink(body);
 await assertAdmin(c,actor);
 if(String(actor)===String(target))throw fail('La cuenta administrativa no puede vincularse aquí.',403);
 const [engines]=await c.execute('SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('+tables.map(()=>'?').join(',')+')',tables);
 if(engines.length!==tables.length||engines.some(r=>r.ENGINE!=='InnoDB'))throw fail('Falta una tabla transaccional de vinculación.');
 const [users]=await c.execute('SELECT id,username,rol,discordid,minecraftuser,minecraftuuid FROM users WHERE id=? FOR UPDATE',[target]);
 if(users.length!==1)throw fail('Cuenta no encontrada.',404);
 const u=users[0];
 if(canonicalRole(u.rol)!=='entrenador'||!discord(u.discordid))throw fail('Solo entrenadores con Discord asignado.');
 if(next.confirm!==u.username||next.expected.minecraftuuid!==(u.minecraftuuid??null)||next.expected.minecraftuser!==(u.minecraftuser??null))throw fail('La cuenta ha cambiado. Vuelve a abrir el formulario.');
 if(next.minecraftuuid===u.minecraftuuid&&next.minecraftuser===u.minecraftuser)throw fail('No has cambiado nombre ni UUID.',400);
 const [accounts]=await c.execute('SELECT id FROM users WHERE (BINARY discordid=BINARY ? OR minecraftuuid=?) AND id<>? FOR UPDATE',[u.discordid,next.minecraftuuid,u.id]);
 if(accounts.length)throw fail('Discord duplicado o UUID ya asociado a otro usuario.');
 const [links]=await c.execute('SELECT discord_id,minecraft_uuid,minecraft_name,verified_by,verified_at FROM chronicles_verified_links WHERE discord_id=? FOR UPDATE',[u.discordid]);
 const [owners]=await c.execute('SELECT discord_id FROM chronicles_verified_links WHERE minecraft_uuid=? AND discord_id<>? FOR UPDATE',[next.minecraftuuid,u.discordid]);
 if(owners.length||links.length>1)throw fail('El UUID ya está verificado por otra cuenta.');
 const [wallet]=await c.execute('SELECT id FROM coins WHERE BINARY id=BINARY ? FOR UPDATE',[u.discordid]);
 if(wallet.length!==1)throw fail('Monedero ausente o duplicado.');
 const [bank]=await c.execute("SELECT op_id FROM chronicles_bank_operations WHERE discord_id=? AND status='pending' LIMIT 1 FOR UPDATE",[u.discordid]);
 if(bank.length)throw fail('Hay operaciones bancarias pendientes. Resuélvelas antes de cambiar la identidad.');
 // Historical snapshots remain untouched; new delivery targets are resolved from the current verified identity.
 const [lines]=await c.execute("SELECT l.id,l.state,l.attempt,o.discord_id FROM chronicles_shop_order_lines l JOIN chronicles_shop_orders o ON o.id=l.order_id WHERE o.user_id=? AND (l.state IN ('unclaimed','pending','processing','review') OR l.attempt IS NOT NULL) ORDER BY l.id LIMIT 10001 FOR UPDATE",[String(u.id)]);
 if(lines.length>10000||lines.some(l=>l.discord_id!==u.discordid))throw fail('Historial pendiente ambiguo; revisión manual.');
 if(lines.some(l=>l.attempt||['processing','review'].includes(l.state)))throw fail('Hay entregas en curso o en revisión. Resuélvelas sin repetirlas antes de cambiar la identidad.');
 const old={minecraftuser:u.minecraftuser??null,minecraftuuid:u.minecraftuuid??null,verifiedLink:links[0]??null};
 // Invalidate every outstanding verification code before publishing the replacement profile.
 await c.execute('DELETE FROM chronicles_link_challenges WHERE discord_id=?',[u.discordid]);
 await c.execute('DELETE FROM chronicles_verified_links WHERE discord_id=?',[u.discordid]);
 const [result]=await c.execute('UPDATE users SET minecraftuser=?,minecraftuuid=? WHERE id=?',[next.minecraftuser,next.minecraftuuid,u.id]);
 if(result.affectedRows!==1)throw fail('No se pudo actualizar la identidad.');
 await c.execute('INSERT INTO chronicles_account_admin_events(actor_id,target_id,action,detail) VALUES(?,?,?,?)',[String(actor),String(u.id),'minecraft_relink',JSON.stringify({username:u.username,reason:next.reason,previous:old,next:{minecraftuser:next.minecraftuser,minecraftuuid:next.minecraftuuid,verified:false},pendingLines:lines.length})]);
 return {id:String(u.id),username:u.username,minecraftuser:next.minecraftuser,minecraftuuid:next.minecraftuuid,verified:false,pendingLines:lines.length};
}
