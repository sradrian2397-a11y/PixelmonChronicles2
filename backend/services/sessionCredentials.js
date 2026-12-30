import {createHmac,timingSafeEqual} from 'node:crypto';
// A keyed, domain-separated binding to the current stored credential, never the hash itself.
export function credentialTag(secret,id,passwd){
 if(typeof secret!=='string'||!secret||passwd==null)throw new Error('Missing credential');
 return createHmac('sha256',secret).update(JSON.stringify(['chronicles-session-v1',String(id),String(passwd)])).digest('hex');
}
export function sessionMatches(secret,token,user){
 if(!token||!user||user.passwd==null||String(token.id)!==String(user.id)||token.username!==user.username||token.rol!==user.rol||typeof token.credential!=='string'||!/^[a-f0-9]{64}$/.test(token.credential))return false;
 const expected=credentialTag(secret,user.id,user.passwd);
 return timingSafeEqual(Buffer.from(token.credential,'hex'),Buffer.from(expected,'hex'));
}
