import {randomBytes} from 'node:crypto';
const fail=(message,status=400)=>Object.assign(Error(message),{status});
export function canonicalRole(v) {
 if(v==='usuario'||v==='entrenador')return 'entrenador';
 if(v==='administrador')return v;
 throw fail('Rol no válido.');
}
export function validateNewAccount(body){
 if(!body||Array.isArray(body)||typeof body!=='object'||Object.keys(body).some(k=>!['username','rol','discordid'].includes(k)))throw fail('Datos de cuenta no válidos.');
 const username=typeof body.username==='string'?body.username.trim():'';
 if(!/^[A-Za-z0-9_-]{3,50}$/.test(username))throw fail('Usa de 3 a 50 letras, números, guiones o guiones bajos.');
 const rol=canonicalRole(body.rol);
 const discordid=body.discordid===null||body.discordid===undefined||body.discordid===''?null:body.discordid;
 if(discordid!==null&&(typeof discordid!=='string'||!/^\d{15,22}$/.test(discordid)))throw fail('Discord ID no válido.');
 if(rol==='administrador'&&discordid!==null)throw fail('Las nuevas cuentas administrativas no tienen monedero ni vínculo de jugador.');
 return {username,rol,discordid};
}
export async function assertAdmin(c,actor){
 const [rows]=await c.execute('SELECT rol FROM users WHERE id=? FOR UPDATE',[actor]);
 if(rows.length!==1||rows[0].rol!=='administrador')throw fail('Acceso denegado.',403);
}
export function newPassword(){return randomBytes(24).toString('base64url');}
export async function createAccount(c,actor,body,hashPassword){
 const a=validateNewAccount(body);
 await assertAdmin(c,actor);
 const [names]=await c.execute('SELECT id FROM users WHERE username=? FOR UPDATE',[a.username]);
 if(names.length)throw fail('Ese nombre de usuario ya existe.',409);
 if(a.discordid){
  const [accounts]=await c.execute('SELECT id FROM users WHERE BINARY discordid=BINARY ? FOR UPDATE',[a.discordid]);
  const [wallet]=await c.execute('SELECT id FROM coins WHERE BINARY id=BINARY ? FOR UPDATE',[a.discordid]);
  const [links]=await c.execute('SELECT discord_id FROM chronicles_verified_links WHERE discord_id=? FOR UPDATE',[a.discordid]);
  if(accounts.length||wallet.length||links.length)throw fail('Discord ya está relacionado con una cuenta o monedero. Revisa la vinculación.',409);
  const [walletNames]=await c.execute('SELECT id FROM coins WHERE name=? FOR UPDATE',[a.username]);
  if(walletNames.length)throw fail('Ese nombre de monedero ya existe.',409);
 }
 const password=newPassword(), hash=await hashPassword(password);
 const [r]=await c.execute('INSERT INTO users(username,passwd,rol,discordid,minecraftuser,minecraftuuid,current_streak) VALUES(?,?,?,?,NULL,NULL,0)',[a.username,hash,a.rol,a.discordid]);
 if(a.discordid)await c.execute('INSERT INTO coins(name,id,pokedolares,pokecoins,Key1,Key2,Key3,Key4) VALUES(?,?,0,0,0,0,0,0)',[a.username,a.discordid]);
 await c.execute('INSERT INTO chronicles_account_admin_events(actor_id,target_id,action,detail) VALUES(?,?,?,?)',[String(actor),String(r.insertId),'create',JSON.stringify({username:a.username,rol:a.rol,hasDiscord:Boolean(a.discordid)})]);
 return {id:String(r.insertId),username:a.username,rol:a.rol,initialPassword:password};
}
export async function attachDiscord(c,actor,target,body){
 if(!/^\d+$/.test(String(target))||!body||Object.keys(body).some(k=>!['discordid','confirm'].includes(k))||typeof body.discordid!=='string'||!/^\d{15,22}$/.test(body.discordid))throw fail('Discord ID no válido.');
 await assertAdmin(c,actor);
 const [users]=await c.execute('SELECT id,username,rol,discordid,minecraftuuid,minecraftuser FROM users WHERE id=? FOR UPDATE',[target]);
 if(users.length!==1)throw fail('Cuenta no encontrada.',404);
 const u=users[0];
 if(canonicalRole(u.rol)!=='entrenador'||u.discordid||u.minecraftuuid||u.minecraftuser||body.confirm!==u.username)throw fail('Solo se puede asociar Discord a un entrenador sin vincular; confirma su nombre.',409);
 const d=body.discordid;
 const [matches]=await c.execute('SELECT id FROM users WHERE BINARY discordid=BINARY ? FOR UPDATE',[d]);
 const [wallet]=await c.execute('SELECT id FROM coins WHERE BINARY id=BINARY ? OR name=? FOR UPDATE',[d,u.username]);
 const [links]=await c.execute('SELECT discord_id FROM chronicles_verified_links WHERE discord_id=? FOR UPDATE',[d]);
 if(matches.length||wallet.length||links.length)throw fail('Discord o monedero ya registrado; revisión manual.',409);
 await c.execute('UPDATE users SET discordid=? WHERE id=? AND discordid IS NULL',[d,target]);
 await c.execute('INSERT INTO coins(name,id,pokedolares,pokecoins,Key1,Key2,Key3,Key4) VALUES(?,?,0,0,0,0,0,0)',[u.username,d]);
 await c.execute('INSERT INTO chronicles_account_admin_events(actor_id,target_id,action,detail) VALUES(?,?,?,?)',[String(actor),String(target),'discord',JSON.stringify({username:u.username,discordid:d,verifiedMinecraft:false})]);
 return {username:u.username,linkedDiscord:true};
}

// Resets only the selected trainer credential; the transaction is owned by the controller.
export async function resetAccountPassword(c,actor,target,body,hashPassword){
 if(!/^[1-9]\d{0,19}$/.test(String(target))||!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['confirm','reason'].includes(k))||typeof body.confirm!=='string'||typeof body.reason!=='string'||body.reason.trim().length<5||body.reason.length>200)throw fail('Confirma el nombre y escribe un motivo de 5 a 200 caracteres.');
 await assertAdmin(c,actor);
 if(String(actor)===String(target))throw fail('Usa Mi cuenta para cambiar tu propia contraseña.',403);
 const [users]=await c.execute('SELECT id,username,rol FROM users WHERE id=? FOR UPDATE',[target]);
 if(users.length!==1)throw fail('Cuenta no encontrada.',404);
 const u=users[0];
 if(canonicalRole(u.rol)!=='entrenador')throw fail('Solo se permite restablecer contraseñas de entrenadores.',403);
 if(body.confirm!==u.username)throw fail('El nombre de confirmación no coincide.',409);
 const initialPassword=newPassword();
 const hash=await hashPassword(initialPassword);
 const [result]=await c.execute('UPDATE users SET passwd=? WHERE id=?',[hash,u.id]);
 if(result.affectedRows!==1)throw fail('No se pudo actualizar la contraseña.',409);
 await c.execute('INSERT INTO chronicles_account_admin_events(actor_id,target_id,action,detail) VALUES(?,?,?,?)',[String(actor),String(u.id),'password_reset',JSON.stringify({username:u.username,reason:body.reason.trim()})]);
 return {id:String(u.id),username:u.username,rol:'entrenador',initialPassword};
}
