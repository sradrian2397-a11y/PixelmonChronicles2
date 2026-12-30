import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalRole,validateNewAccount,createAccount,attachDiscord} from '../services/adminAccounts.js';
import {parseAdminEdit,applyAdminEdit} from '../services/adminBalanceEdits.js';
import {accountReset,archiveIdentifiers,checkResetPermission,resetEnabled,testDatabase,resetDatabaseAllowed} from '../services/accountReset.js';
import {dailyOrderIdentity} from '../services/streakDelivery.js';
test('entrenador is canonical; old usuario maps to it, arbitrary roles fail',()=>{
 assert.equal(canonicalRole('entrenador'),'entrenador');assert.equal(canonicalRole('usuario'),'entrenador');
 assert.throws(()=>canonicalRole('owner'),{status:400});
 assert.deepEqual(validateNewAccount({username:'Demo_1',rol:'entrenador'}),{username:'Demo_1',rol:'entrenador',discordid:null});
 assert.throws(()=>validateNewAccount({username:'Demo_1',rol:'entrenador',minecraftuuid:'fake'}),{status:400});
 assert.throws(()=>validateNewAccount({username:'Demo_1',rol:'administrador',discordid:'123456789012345678'}),{status:400});
});
test('new unlinked account gets encrypted initial password and private audit without plaintext',async()=>{
 const calls=[];const c={async execute(q,a){calls.push([q,a]);if(q.startsWith('SELECT rol'))return [[{rol:'administrador'}]];if(q.startsWith('SELECT id FROM users'))return [[]];return [{insertId:12}];}};
 const result=await createAccount(c,2,{username:'Demo_1',rol:'entrenador'},async p=>'hash:'+p);
 assert.equal(result.rol,'entrenador');assert.match(result.initialPassword,/^[\w-]{32}$/);
 assert.ok(calls.some(([q,a])=>q.includes('INSERT INTO users')&&q.includes('NULL,NULL')&&a[3]===null));
 assert.ok(!calls.some(([q])=>q.includes('INSERT INTO coins')));
 assert.ok(!calls.find(([q])=>q.includes('admin_events'))[1][3].includes(result.initialPassword));
});
test('no account mutation by nonadmin and duplicated Discord rejected',async()=>{
 let writes=0;const c={async execute(q){if(q.startsWith('SELECT rol'))return [[{rol:'entrenador'}]];writes++;return [[]];}};
 await assert.rejects(createAccount(c,10,{username:'Demo_1',rol:'entrenador'},async()=>''),{status:403});assert.equal(writes,0);
 const d={async execute(q){if(q.startsWith('SELECT rol'))return [[{rol:'administrador'}]];if(q.startsWith('SELECT id FROM users WHERE username'))return [[]];if(q.startsWith('SELECT id FROM users'))return [[{id:9}]];if(q.startsWith('SELECT'))return [[]];throw Error('write');}};
 await assert.rejects(createAccount(d,2,{username:'Demo_1',rol:'entrenador',discordid:'123456789012345678'},async()=>''),{status:409});
});
test('unlinked role-only changes are supported without a wallet, balance changes rejected',async()=>{
 const initial={id:10,rol:'entrenador',pokedolares:'0',pokecoins:'0',Key1:'0',Key2:'0',Key3:'0',Key4:'0'};
 const calls=[];const c={async execute(q,a){calls.push([q,a]);if(q.startsWith('SELECT'))return [[{discordid:null,rol:'entrenador'}]];return [{}];}};
 await applyAdminEdit(c,10,parseAdminEdit({...initial,rol:'administrador',expected:initial,tokenChanges:{}}));
 assert.ok(calls.some(([q])=>q.startsWith('UPDATE users')));
 assert.ok(!calls.some(([q])=>q.includes('coins')));
 await assert.rejects(applyAdminEdit(c,10,parseAdminEdit({...initial,pokecoins:'1',expected:initial,tokenChanges:{}})),{status:409});
});
test('reset needs explicit switch, isolated db, no delivery, draft and another trainer',()=>{
 assert.equal(resetEnabled({CHRONICLES_ACCOUNT_RESETS:'1',CHRONICLES_DELIVERY_KEY:'a'.repeat(64)}),false);
 assert.equal(resetEnabled({CHRONICLES_ACCOUNT_RESETS:'1'}),true);
 assert.equal(testDatabase('s1_bot'),false);
 const ok={env:{},enabled:true,db:'s1_bot_pruebas_20261213_053256',status:'draft',actor:2,target:1,role:'entrenador'};
 assert.doesNotThrow(()=>checkResetPermission(ok));
 for(const patch of [{enabled:false},{db:'s1_bot'},{status:'active'},{status:'scheduled'},{target:2},{role:'administrador'}])assert.throws(()=>checkResetPermission({...ok,...patch}));
 assert.equal(archiveIdentifiers('12345678-1234-1234-1234-123456789abc').uuid.length,36);
});
function fixture({processing=false,duplicate=false,db='s1_bot_pruebas_20261213_053256',daily=false}={}){
 const calls=[],d='123456789012345678',mc='12345678-1234-1234-1234-123456789abc',rid='ab123456-1234-1234-1234-123456789abc',day=dailyOrderIdentity(1,'1',1,false);
 const orders=[{id:rid,user_id:'1',discord_id:d,minecraft_uuid:mc,minecraft_name:'Demo',season_id:1,request_hash:'x',pd:'0',pc:'0'}];
 const lines=[{id:2,order_id:rid,state:processing?'processing':'unclaimed',attempt:processing?'attempt':null,delivered:0,snapshot:'{}'}];
 if(daily){orders.push({...orders[0],id:day.id,request_hash:day.hash});lines.push({id:3,order_id:day.id,state:'completed',attempt:null,delivered:4,snapshot:JSON.stringify({source:'daily',day:1,test:false})});}
 return {calls,day,c:{async execute(q,a=[]){
 calls.push([q,a]);
 if(q==='SELECT rol FROM users WHERE id=? FOR UPDATE')return [[{rol:'administrador'}]];
 if(q==='SELECT DATABASE() AS db')return [[{db}]];
 if(q.includes('information_schema.TABLES'))return [a.map(TABLE_NAME=>({TABLE_NAME,ENGINE:'InnoDB'}))];
 if(q.startsWith('SELECT id,username,rol'))return [[{id:1,username:'Sradrian2',rol:'entrenador',discordid:d,minecraftuuid:mc,current_streak:2}]];
 if(q.startsWith('SELECT id FROM users WHERE ('))return [duplicate?[{id:1},{id:10}]:[{id:1}]];
 if(q.startsWith('SELECT CAST(pokedolares'))return [[{PD:'1000',PC:'20',Key1:5,Key2:0,Key3:0,Key4:0}]];
 if(q.startsWith('SELECT id,user_id,discord_id'))return [orders];
 if(q.startsWith('SELECT l.*'))return [lines];
 if(q.startsWith('SELECT id FROM chronicles_gacha_rolls'))return [[{id:rid}]];
 if(q.startsWith('SELECT * FROM chronicles_streak_progress'))return [[{user_id:'1',days_count:2}]];
 if(q.startsWith('SELECT * FROM carrito'))return [[{id:55,user_id:d}]];
 if(q.startsWith('SELECT'))return [[]];
 return [{affectedRows:1}];
 }}};
}
const args={actor:2,target:1,getSeason:async()=>({state:{status:'draft'}}),env:{},enabled:true};
test('preview is read-only and requires exact fingerprint and username',async()=>{
 const f=fixture();const p=await accountReset(f.c,args);
 assert.equal(p.summary.orders,1);assert.equal(p.summary.rolls,1);
 assert.ok(!f.calls.some(([q])=>/^(INSERT|DELETE|UPDATE)/.test(q)));
 await assert.rejects(accountReset(f.c,{...args,apply:true,body:{confirm:'other',fingerprint:p.fingerprint,reason:'demo reset'}}),{status:400});
 assert.ok(!f.calls.some(([q])=>/^(INSERT|DELETE|UPDATE)/.test(q)));
});
test('reset targets only selected identity, archives orders, keeps random request IDs and audit',async()=>{
 const f=fixture();const p=await accountReset(f.c,args);
 const r=await accountReset(f.c,{...args,apply:true,body:{confirm:p.username,fingerprint:p.fingerprint,reason:'demo reset'}});
 assert.ok(r.resetId);assert.ok(f.calls.some(([q,a])=>q.startsWith('UPDATE coins SET pokedolares=0')&&a[0]==='123456789012345678'));
 assert.ok(f.calls.some(([q,a])=>q.startsWith('UPDATE chronicles_shop_orders SET user_id')&&a[3]==='1'&&a[0].startsWith('reset:')));
 assert.ok(!f.calls.some(([q])=>q.startsWith('DELETE FROM chronicles_shop_orders')));
 assert.ok(f.calls.some(([q,a])=>q.startsWith('DELETE FROM chronicles_streak_progress')&&a[0]==='1'));
 assert.ok(f.calls.some(([q])=>q.startsWith('INSERT INTO chronicles_account_admin_events')));
});
test('daily IDs are retired by moving the old order, preserving line IDs and receipts',async()=>{
 const f=fixture({daily:true});const p=await accountReset(f.c,args);
 await accountReset(f.c,{...args,apply:true,body:{confirm:p.username,fingerprint:p.fingerprint,reason:'demo reset'}});
 assert.ok(f.calls.some(([q,a])=>q.startsWith('UPDATE chronicles_shop_order_lines SET order_id')&&a[1]===f.day.id));
 assert.ok(f.calls.some(([q,a])=>q.startsWith('UPDATE chronicles_bank_operations SET op_id')&&a[1]==='daily-'+f.day.id));
 assert.ok(!f.calls.some(([q])=>q.startsWith('DELETE FROM chronicles_shop_delivery_receipts')));
});
test('blocking active deliveries, duplicate identity and production happens without writes',async()=>{
 for(const option of [{processing:true},{duplicate:true},{db:'s1_bot'}]){const f=fixture(option);await assert.rejects(accountReset(f.c,args));assert.ok(!f.calls.some(([q])=>/^(INSERT|DELETE|UPDATE)/.test(q)));}
});

test('assigning a confirmed Discord to an unlinked trainer creates a zero wallet but no verified Minecraft link',async()=>{
 const calls=[];const c={async execute(q,a){calls.push([q,a]);if(q.startsWith('SELECT rol'))return [[{rol:'administrador'}]];if(q.startsWith('SELECT id,username'))return [[{id:12,username:'Demo_1',rol:'entrenador',discordid:null,minecraftuuid:null,minecraftuser:null}]];if(q.startsWith('SELECT'))return [[]];return [{}];}};
 await attachDiscord(c,2,12,{discordid:'123456789012345678',confirm:'Demo_1'});
 assert.ok(calls.some(([q])=>q.includes('INSERT INTO coins')));
 assert.ok(!calls.some(([q])=>q.startsWith('INSERT INTO chronicles_verified_links')));
 await assert.rejects(attachDiscord(c,2,12,{discordid:'123456789012345678',confirm:'wrong'}),{status:409});
});

test('production reset requires exact actual and configured database, production mode and all maintenance gates',async()=>{
 const env={NODE_ENV:'production',DB_NAME:'s1_bot',CHRONICLES_ACCOUNT_RESET_DATABASE:'s1_bot',CHRONICLES_ACCOUNT_RESETS:'1',CHRONICLES_SHOP_CHECKOUT:'0',CHRONICLES_ADMIN_REWARD_TESTS:'0',CHRONICLES_DELIVERY_KEY:'disabled'};
 assert.equal(resetDatabaseAllowed('s1_bot',env),true);
 assert.equal(resetDatabaseAllowed('s1_bot_pruebas_20261213_053256',env),false);
 for(const change of [{DB_NAME:'otro'},{CHRONICLES_ACCOUNT_RESET_DATABASE:'otro'},{NODE_ENV:'development'},{CHRONICLES_ACCOUNT_RESET_DATABASE:undefined}]){
  const f=fixture({db:'s1_bot'});await assert.rejects(accountReset(f.c,{actor:2,target:1,getSeason:args.getSeason,env:{...env,...change}}),{status:403});
  assert.ok(!f.calls.some(([q])=>/^(INSERT|DELETE|UPDATE)/.test(q)));
 }
 for(const change of [{CHRONICLES_ACCOUNT_RESETS:'0'},{CHRONICLES_SHOP_CHECKOUT:'1'},{CHRONICLES_ADMIN_REWARD_TESTS:'1'},{CHRONICLES_DELIVERY_KEY:'a'.repeat(64)}]){
  const f=fixture({db:'s1_bot'});await assert.rejects(accountReset(f.c,{actor:2,target:1,getSeason:args.getSeason,env:{...env,...change}}),{status:403});assert.equal(f.calls.length,0);
 }
 const f=fixture({db:'s1_bot'}),prod={actor:2,target:1,getSeason:args.getSeason,env};
 const preview=await accountReset(f.c,prod);
 assert.ok(!f.calls.some(([q])=>/^(INSERT|DELETE|UPDATE)/.test(q)));
 for(const state of [{status:'active'},{status:'scheduled'},{status:'finished'},{status:'draft',demo_week:7}]){
  await assert.rejects(accountReset(f.c,{...prod,getSeason:async()=>({state}),apply:true,body:{confirm:preview.username,fingerprint:preview.fingerprint,reason:'demo reset'}}),{status:409});
  assert.ok(!f.calls.some(([q])=>/^(INSERT|DELETE|UPDATE)/.test(q)));
 }
 const result=await accountReset(f.c,{...prod,apply:true,body:{confirm:preview.username,fingerprint:preview.fingerprint,reason:'maintenance reset'}});
 assert.ok(result.resetId);
 assert.ok(f.calls.some(([q])=>q.includes('INSERT INTO chronicles_account_admin_events')));
});
