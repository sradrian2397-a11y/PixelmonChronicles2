import {createHash,timingSafeEqual} from 'node:crypto';
export const passwordBytesOk=p=>typeof p==='string'&&p.length>0&&Buffer.byteLength(p,'utf8')<=72;
// bcrypt cost 12; comparison work for unknown usernames. The constant is a
// bcrypt encoding of a non-user random dummy; it is never accepted as a login.
const dummyHash='$2b$12$Bsh9gcf4fIh/rpT5Xg47IOgQ6RZqbIXlk1p84ovdTg1ZyepUQZp92';
export const isBcryptHash=h=>typeof h==='string'&&/^\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}$/.test(h);
export async function checkLoginPassword(bcrypt,password,stored){
 if(!passwordBytesOk(password))return {valid:false,legacy:false};
 const hash=String(stored??'');
 if(isBcryptHash(hash)){
  return {valid:await bcrypt.compare(password,hash.replace(/^\$2y\$/,'$2a$')),legacy:false};
 }
 // Perform comparable work for non-bcrypt users, including missing users.
 await bcrypt.compare(password,dummyHash);
 if(/^[a-f0-9]{64}$/i.test(hash)){
  const candidate=createHash('sha256').update(password).digest();
  return {valid:timingSafeEqual(candidate,Buffer.from(hash,'hex')),legacy:true};
 }
 return {valid:false,legacy:false};
}
export async function upgradeLegacyPassword(db,bcrypt,user,password){
 const replacement=await bcrypt.hash(password,12);
 const [r]=await db.execute('UPDATE users SET passwd=? WHERE id=? AND BINARY passwd=BINARY ?',[replacement,user.id,user.passwd]);
 // A concurrent password reset must not permit a session for the old credential.
 return r.affectedRows===1?replacement:null;
}
