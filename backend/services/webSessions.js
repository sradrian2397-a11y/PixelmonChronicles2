import {createHash,randomBytes} from 'node:crypto';
export function sessionHash(jti){
 if(typeof jti!=='string'||!/^[a-f0-9]{64}$/.test(jti))return null;
 return createHash('sha256').update(jti,'ascii').digest('hex');
}
export const sessionSeconds=role=>role==='administrador'?8*3600:24*3600;
export async function createWebSession(db,userId,role){
 const jti=randomBytes(32).toString('hex'),seconds=sessionSeconds(role);
 await db.execute('INSERT INTO chronicles_web_sessions(session_digest,user_id,created_at,expires_at) VALUES (?,?,UTC_TIMESTAMP(),DATE_ADD(UTC_TIMESTAMP(),INTERVAL ? SECOND))',[sessionHash(jti),String(userId),seconds]);
 // Bound maintenance work, never include credentials in a log.
 try{await db.execute('DELETE FROM chronicles_web_sessions WHERE expires_at<=UTC_TIMESTAMP() LIMIT 1000');}catch{console.warn('web-session-cleanup-failed');}
 return {jti,seconds};
}
export async function revokeWebSession(db,id,jti){
 const digest=sessionHash(jti);
 if(!digest||!/^[1-9]\d{0,19}$/.test(String(id)))return;
 await db.execute('DELETE FROM chronicles_web_sessions WHERE session_digest=? AND user_id=?',[digest,String(id)]);
}
export const sessionLookupSql='SELECT id,username,rol,passwd,discordid,minecraftuser FROM users WHERE id=? AND EXISTS (SELECT 1 FROM chronicles_web_sessions WHERE session_digest=? AND user_id=? AND expires_at>UTC_TIMESTAMP())';
