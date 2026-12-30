import test from 'node:test';
import assert from 'node:assert/strict';
import {resetAccountPassword} from '../services/adminAccounts.js';
import {credentialTag,sessionMatches} from '../services/sessionCredentials.js';
function fixture({actorRole='administrador',targetRole='entrenador',missing=false,affectedRows=1}={}){
 const calls=[];
 const c={async execute(q,a){calls.push([q,a]);if(q.startsWith('SELECT rol'))return [[{rol:actorRole}]];if(q.startsWith('SELECT id,username,rol'))return [missing?[]:[{id:11,username:'Gallo_HD',rol:targetRole}]];if(q.startsWith('UPDATE'))return [{affectedRows}];return [{}];}};
 return {calls,c};
}
const body={confirm:'Gallo_HD',reason:'Contraseña inicial perdida'};
const hash=async p=>'FAKE_HASH:'+p;
test('linked or unlinked trainer reset changes only selected password, auditable without secret',async()=>{
 const {calls,c}=fixture();const r=await resetAccountPassword(c,10,11,body,hash);
 assert.equal(r.username,'Gallo_HD');assert.equal(r.id,'11');assert.match(r.initialPassword,/^[A-Za-z0-9_-]{32}$/);
 const writes=calls.filter(([q])=>/^(UPDATE|INSERT|DELETE)/.test(q));assert.equal(writes.length,2);
 assert.deepEqual(writes[0],['UPDATE users SET passwd=? WHERE id=?',['FAKE_HASH:'+r.initialPassword,11]]);
 assert.equal(writes[1][1][2],'password_reset');assert.deepEqual(JSON.parse(writes[1][1][3]),{username:'Gallo_HD',reason:body.reason});
 assert.ok(!JSON.stringify(writes[1]).includes(r.initialPassword));
});
test('non-admin, another admin, self, missing account, invalid body or mismatched confirmation cannot reset',async()=>{
 const options=[[{actorRole:'entrenador'},10,body,403],[{targetRole:'administrador'},10,body,403],[{},11,body,403],[{missing:true},10,body,404],[{},10,{...body,confirm:'other'},409],[{},10,{...body,reason:'x'},400],[{},10,{...body,password:'chosen'},400]];
 for(const [opt,actor,b,status] of options){const {calls,c}=fixture(opt);await assert.rejects(resetAccountPassword(c,actor,11,b,hash),{status});assert.ok(!calls.some(([q])=>/^(UPDATE|INSERT|DELETE)/.test(q)));}
});
test('failed password update never inserts successful audit',async()=>{
 const {calls,c}=fixture({affectedRows:0});await assert.rejects(resetAccountPassword(c,10,11,body,hash),{status:409});assert.ok(!calls.some(([q])=>q.startsWith('INSERT')));
});
test('a reset invalidates existing credentials while other users remain correctly authenticated',()=>{
 const secret='unit-test-secret',user={id:11,username:'Gallo_HD',rol:'entrenador',passwd:'old-hash'};
 const token={id:11,username:user.username,rol:user.rol,credential:credentialTag(secret,11,user.passwd)};
 assert.equal(sessionMatches(secret,token,user),true);assert.equal(sessionMatches(secret,token,{...user,passwd:'new-hash'}),false);
 assert.equal(sessionMatches(secret,{...token,credential:credentialTag(secret,11,'new-hash')},{...user,passwd:'new-hash'}),true);
 assert.equal(sessionMatches(secret,{...token,credential:undefined},user),false);
 assert.equal(sessionMatches(secret,token,{...user,rol:'administrador'}),false);
 assert.equal(sessionMatches(secret,token,{...user,id:12}),false);
 assert.equal(sessionMatches(secret,token,{...user,username:'other'}),false);
 assert.equal(sessionMatches('wrong-secret',token,user),false);
 assert.equal(sessionMatches(secret,{...token,credential:'z'.repeat(64)},user),false);
 assert.equal(sessionMatches(secret,token,{...user,passwd:null}),false);
 const other={id:12,username:'other',rol:'entrenador',passwd:'same'};
 assert.equal(sessionMatches(secret,{id:12,username:other.username,rol:other.rol,credential:credentialTag(secret,12,other.passwd)},other),true);
});
