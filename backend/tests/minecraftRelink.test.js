import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {relinkEnabled,parseMinecraftRelink,relinkMinecraft} from '../services/minecraftRelink.js';
const old='277d9b3a-9104-4f33-8a04-3aa09eeca288',next='377d9b3a-9104-4f33-8a04-3aa09eeca299',discord='123456789012345678';
const request={minecraftuser:'NewTrainer',minecraftuuid:next,confirm:'Tester',reason:'Cambio de cuenta Minecraft',expected:{minecraftuser:'OldTrainer',minecraftuuid:old}};
function fixture(opts={}){
 const calls=[];
 const c={async execute(q,a){calls.push([q,a]);if(q.startsWith('SELECT rol'))return [[{rol:opts.actorRole||'administrador'}]];if(q.includes('information_schema.TABLES'))return [a.map(TABLE_NAME=>({TABLE_NAME,ENGINE:opts.badEngine?'MyISAM':'InnoDB'}))];if(q.startsWith('SELECT id,username,rol'))return [[{id:11,username:'Tester',rol:opts.role||'entrenador',discordid:opts.noDiscord?null:discord,minecraftuser:'OldTrainer',minecraftuuid:old}]];if(q.startsWith('SELECT id FROM users'))return [opts.duplicate?[{id:33}]:[]];if(q.startsWith('SELECT discord_id,minecraft_uuid'))return [[{discord_id:discord,minecraft_uuid:old,minecraft_name:'OldTrainer',verified_by:'minecraft-code'}]];if(q.startsWith('SELECT discord_id FROM'))return [opts.owned?[{discord_id:'other'}]:[]];if(q.startsWith('SELECT id FROM coins'))return [opts.noWallet?[]:[{id:discord}]];if(q.startsWith('SELECT op_id'))return [opts.bank?[{op_id:'deposit'}]:[]];if(q.startsWith('SELECT l.id'))return [[{id:123,state:opts.lineState||'pending',attempt:opts.attempt||null,discord_id:opts.foreign?'other':discord},{id:124,state:'unclaimed',attempt:null,discord_id:discord}]];if(q.startsWith('UPDATE users'))return [{affectedRows:1}];if(/^(INSERT|DELETE)/.test(q))return [{}];throw Error(q);}};
 return {calls,c};
}
test('Minecraft change normalizes UUID and requires explicit maintenance, with delivery and test rolls disabled',()=>{
 assert.equal(relinkEnabled({}),false);assert.equal(relinkEnabled({CHRONICLES_MINECRAFT_RELINKS:'1'}),true);
 for(const v of [{CHRONICLES_SHOP_CHECKOUT:'1'},{CHRONICLES_ADMIN_REWARD_TESTS:'1'},{CHRONICLES_DELIVERY_KEY:'a'.repeat(64)}])assert.equal(relinkEnabled({CHRONICLES_MINECRAFT_RELINKS:'1',...v}),false);
 assert.equal(parseMinecraftRelink({...request,minecraftuuid:next.toUpperCase().replaceAll('-','')}).minecraftuuid,next);
 for(const patch of [{minecraftuuid:'fake'},{minecraftuuid:'0'.repeat(32)},{minecraftuser:'name space'},{expected:{minecraftuuid:old}},{reason:'no'}])assert.throws(()=>parseMinecraftRelink({...request,...patch}),{status:400});
});
test('admin changes only Minecraft profile, revokes old proof/challenge and preserves pending and historical orders',async()=>{
 const {calls,c}=fixture();const r=await relinkMinecraft(c,10,11,request,{enabled:true});assert.equal(r.verified,false);assert.equal(r.pendingLines,2);
 const writes=calls.filter(([q])=>/^(DELETE|UPDATE|INSERT)/.test(q));assert.equal(writes.length,4);
 assert.deepEqual(writes[0],['DELETE FROM chronicles_link_challenges WHERE discord_id=?',[discord]]);
 assert.deepEqual(writes[1],['DELETE FROM chronicles_verified_links WHERE discord_id=?',[discord]]);
 assert.deepEqual(writes[2],['UPDATE users SET minecraftuser=?,minecraftuuid=? WHERE id=?',['NewTrainer',next,11]]);
 const audit=JSON.parse(writes[3][1][3]);assert.equal(writes[3][1][2],'minecraft_relink');assert.equal(audit.previous.minecraftuuid,old);assert.equal(audit.next.minecraftuuid,next);assert.equal(audit.pendingLines,2);assert.equal(audit.next.verified,false);
});
test('stale admin edits, competing identity, nonadmin, other admin, wallet or processing ambiguities fail before writes',async()=>{
 const cases=[[{},request,false],[{actorRole:'entrenador'},request,true],[{role:'administrador'},request,true],[{noDiscord:true},request,true],[{duplicate:true},request,true],[{owned:true},request,true],[{noWallet:true},request,true],[{bank:true},request,true],[{lineState:'review'},request,true],[{lineState:'processing'},request,true],[{attempt:'reserved'},request,true],[{foreign:true},request,true],[{badEngine:true},request,true],[{},{...request,expected:{minecraftuser:'old stale',minecraftuuid:old}},true],[{},{...request,confirm:'other'},true]];
 for(const [opts,b,enabled] of cases){const {calls,c}=fixture(opts);await assert.rejects(relinkMinecraft(c,10,11,b,{enabled}));assert.ok(!calls.some(([q])=>/^(INSERT|UPDATE|DELETE)/.test(q)),JSON.stringify(opts));}
});
// Exercise actual delivery functions with a SQL boundary double. The current UUID and proof
// change independently of the immutable old order; all reservation paths must use the live join.
test('pending deliveries stop while unverified, old UUID stops receiving, new verified UUID receives the exact remaining quantity',async()=>{
 const root=await mkdtemp(join(tmpdir(),'mc-relink-delivery-'));
 try{
  for(const d of ['services','data','config'])await mkdir(join(root,d));
  await writeFile(join(root,'package.json'),' {"type":"module"} ');
  for(const f of ['shopOrders.js','cartQuote.js','shopRules.js','itemDelivery.js','weeklyPurchaseLimit.js','seasonCalendar.js','gachaImage.js','gachaRewardState.js','demoWeek.js','streakDelivery.js','streakCatalog.js','gachaRules.js'])await cp(new URL('../services/'+f,import.meta.url),join(root,'services',f));
  await cp(new URL('../data/shop-delivery-registry.json',import.meta.url),join(root,'data','shop-delivery-registry.json'));
  await writeFile(join(root,'config/db.js'),'export const pool=globalThis.__relinkDeliveryMock;');
  await writeFile(join(root,'services/season.service.js'),'export async function getGameplaySeason(){throw Error("not used") }');
  let current=old,verified=true,receiptCount=0;const order=randomUUID();
  const line={id:123,order_id:order,units:10,delivered:4,state:'pending',attempt:null,delivery:'item',snapshot:{registry_id:'pixelmon:poke_ball',components:{'pixelmon:poke_ball':'premier_ball'}}};
  const manual={id:124,order_id:order,units:1,delivered:0,state:'pending',delivery:'manual',snapshot:{}};
  const originalOrder={id:order,minecraft_uuid:old,user_id:'11',discord_id:discord};
  const arg='pixelmon:poke_ball[pixelmon:poke_ball=premier_ball]';
  function identitySql(sql){assert.match(sql,/JOIN users recipient ON BINARY CAST\(recipient.id AS CHAR\)=BINARY o.user_id AND BINARY recipient.discordid=BINARY o.discord_id/);assert.match(sql,/JOIN chronicles_verified_links proof ON BINARY proof.discord_id=BINARY recipient.discordid AND BINARY proof.minecraft_uuid=BINARY recipient.minecraftuuid AND BINARY LOWER\(proof.minecraft_name\)=BINARY LOWER\(recipient.minecraftuser\)/);}
  const tx={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){},execute:async(sql,args)=>{
   if(sql.startsWith('SELECT l.*,proof.minecraft_uuid')){identitySql(sql);if(!verified)return [[]];if(sql.includes('proof.minecraft_uuid IN ('))return [args.includes(current)&&line.state==='pending'?[{...line,minecraft_uuid:current}]:[]];if(args[0]===manual.id)return [[{...manual,minecraft_uuid:current,season_id:1}]];return [line.state==='pending'&&args[1]===current?[{...line,minecraft_uuid:current}]:[]];}
   if(sql.startsWith("UPDATE chronicles_shop_order_lines SET state='processing',attempt")){Object.assign(line,{state:'processing',attempt:args[0],attempt_units:args[1]});return [{}];}
   if(sql.startsWith("UPDATE chronicles_shop_order_lines SET state='processing',completed_by")){Object.assign(manual,{state:'processing',completed_by:args[0]});return [{}];}
   if(sql.startsWith("UPDATE chronicles_shop_order_lines SET state='completed'")){Object.assign(manual,{state:'completed',delivered:1});return [{}];}
   if(sql.startsWith('SELECT result FROM'))return [[]];
   if(sql.startsWith('SELECT * FROM chronicles_shop_order_lines'))return [line.attempt===args[0]?[{...line}]:[]];
   if(sql.startsWith('INSERT INTO chronicles_shop_delivery_receipts')){receiptCount++;return [{}];}
   if(sql.startsWith('UPDATE chronicles_shop_order_lines SET delivered')){Object.assign(line,{delivered:args[0],state:args[1],attempt:null});return [{}];}
   if(sql.startsWith('SELECT o.id,proof.minecraft_uuid')){identitySql(sql);return [[{id:order,minecraft_uuid:current,units:10,remaining:0}]];}
   throw Error(sql);
  }};
  globalThis.__relinkDeliveryMock={getConnection:async()=>tx,execute:async(sql,args)=>{identitySql(sql);assert.match(sql,/proof.minecraft_uuid IN \(/);return [verified&&line.state==='pending'&&args.slice(1).includes(current)?[{...line,minecraft_uuid:current}]:[]];}};
  const m=await import(pathToFileURL(join(root,'services/shopOrders.js')));
  assert.equal((await m.stackOffers([{uuid:old}]))[0].remaining,6);
  current=next;verified=false;
  assert.deepEqual(await m.stackOffers([{uuid:old},{uuid:next}]),[]);assert.equal(await m.claimStack(123,old,arg,6),null);assert.equal(await m.claim([{uuid:next,capacity:6}]),null);await assert.rejects(m.manualReserve(124,10),{status:409});
  verified=true;assert.deepEqual(await m.stackOffers([{uuid:old}]),[]);assert.equal(await m.claimStack(123,old,arg,6),null);
  assert.equal((await m.stackOffers([{uuid:next}]))[0].uuid,next);
  const result=await m.claimStack(123,next,arg,6);assert.equal(result.uuid,next);assert.equal(result.amount,6);
  assert.deepEqual(await m.receipt(result.attempt,'delivered'),{ok:true,notification:{order,uuid:next,units:10}});assert.equal(line.delivered,10);assert.equal(receiptCount,1);
  await m.manualReserve(124,10);await m.manualComplete(124,10);assert.equal(manual.delivered,1);
  assert.equal(originalOrder.minecraft_uuid,old);assert.equal(originalOrder.user_id,'11');
 }finally{delete globalThis.__relinkDeliveryMock;await rm(root,{recursive:true,force:true});}
});
test('season product limit counts the same trainer after UUID change, without debit or new order',async()=>{
 const root=await mkdtemp(join(tmpdir(),'mc-relink-limit-'));const env=process.env.CHRONICLES_SHOP_CHECKOUT;
 try{
  for(const d of ['services','data','config'])await mkdir(join(root,d));await writeFile(join(root,'package.json'),' {"type":"module"} ');
  for(const f of ['shopOrders.js','cartQuote.js','shopRules.js','itemDelivery.js','weeklyPurchaseLimit.js','seasonCalendar.js','gachaImage.js','gachaRewardState.js','demoWeek.js','streakDelivery.js','streakCatalog.js','gachaRules.js'])await cp(new URL('../services/'+f,import.meta.url),join(root,'services',f));
  await cp(new URL('../data/shop-delivery-registry.json',import.meta.url),join(root,'data','shop-delivery-registry.json'));
  await writeFile(join(root,'config/db.js'),'export const pool=globalThis.__relinkLimitMock;');
  await writeFile(join(root,'services/season.service.js'),'export async function getGameplaySeason(){return {id:1,state:{status:"active",progression_week:1}}}');
  const product={id:5,code:'key-1',shop_code:'server',currency:'PC',price:1000,active:1,shop_active:1,unlock_week:1,delivery:'key',player_limit:2,name:'Llave'};
  const calls=[];
  globalThis.__relinkLimitMock={query:async()=>[Array.from({length:10},()=>({ENGINE:'InnoDB'}))],getConnection:async()=>({beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){},execute:async(sql,args)=>{
   calls.push([sql,args]);if(sql.startsWith('SELECT id,discordid'))return [[{id:11,discordid:discord,minecraftuuid:next,minecraftuser:'NewTrainer'}]];
   if(sql.startsWith('SELECT id,user_id'))return [[]];if(sql.startsWith('SELECT minecraft_uuid'))return [[{minecraft_uuid:next,minecraft_name:'NewTrainer'}]];if(sql.startsWith('SELECT id FROM users'))return [[{id:11}]];if(sql.startsWith('SELECT CAST(pokedolares'))return [[{PD:'0',PC:'20000',K1:'2',K2:'0',K3:'0',K4:'0'}]];if(sql.startsWith('SELECT p.*'))return [[product]];
   if(sql.includes('SUM(l.units)')){assert.match(sql,/\(o.user_id=\? OR o.minecraft_uuid=\?\)/);assert.deepEqual(args,['11',next,1,product.id]);return [[{n:2}]];}
   throw Error(sql);
  }})};
  process.env.CHRONICLES_SHOP_CHECKOUT='1';
  const m=await import(pathToFileURL(join(root,'services/shopOrders.js')));const {createCartQuote}=await import(pathToFileURL(join(root,'services/cartQuote.js')));const lines=[{id:product.id,size:1,qty:1}];const quote=m.hashQuote(createCartQuote(lines,[product],{status:'active',progression_week:1}));
  await assert.rejects(m.checkout(11,{lines,quote,requestId:randomUUID()}),{status:409});assert.ok(!calls.some(([sql])=>/^(INSERT|UPDATE|DELETE)/.test(sql)));
 }finally{delete globalThis.__relinkLimitMock;if(env===undefined)delete process.env.CHRONICLES_SHOP_CHECKOUT;else process.env.CHRONICLES_SHOP_CHECKOUT=env;await rm(root,{recursive:true,force:true});}
});
