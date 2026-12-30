import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyOrderIdentity,dailyPackages,queueDaily,dailyDeliveryStatuses} from '../services/streakDelivery.js';
import {canTestRewards,chamberWeek} from '../services/adminRewardTesting.js';
import {ITEMS} from '../services/streakCatalog.js';
const raw={pokedolares:300,items:[{code:'poke_ball',quantity:2}],keys:[1,0,0,0]};
const u={id:1,discordid:'123456789012345678',minecraftuuid:'277d9b3a-9104-4f33-8a04-3aa09eeca288',minecraftuser:'Tester'};
function fixture(){
 const log=[],orders=new Map();
 return {log,db:{execute:async(sql,args)=>{
  log.push([sql,args]);
  if(sql.startsWith('SELECT user_id'))return [orders.has(args[0])?[orders.get(args[0])]:[]];
  if(sql.startsWith('INSERT INTO chronicles_shop_orders'))orders.set(args[0],{user_id:args[1],request_hash:args[6]});
  return [{affectedRows:1}];
 }}};
}
test('daily reward snapshots validate every catalog variant and exact quantities',()=>{
 for(const [code,item] of Object.entries(ITEMS)){
  const r=dailyPackages(item.week*7,{pokedolares:0,items:[{code,quantity:2}],keys:[0,0,0,0]});
  assert.equal(r.items[0].units,2);assert.equal(r.items[0].registry_id,item.registry);
 }
 assert.throws(()=>dailyPackages(1,{...raw,items:[{code:'unknown',quantity:1}]}));
});
test('preview is separate from real login and scoped to administrator outside active season',()=>{
 assert.notEqual(dailyOrderIdentity(1,1,1,true).id,dailyOrderIdentity(1,1,1).id);
 assert.notEqual(dailyOrderIdentity(1,1,1,true).id,dailyOrderIdentity(1,2,1,true).id);
 assert.equal(canTestRewards({status:'draft'},'administrador',true),true);
 assert.equal(canTestRewards({status:'active'},'administrador',true),false);
 assert.equal(canTestRewards({status:'draft'},'usuario',true),false);
 assert.throws(()=>chamberWeek({status:'draft'},'administrador',6,false),{status:403});
});
test('daily grant creates queued objects, credited PD and keys, one ledger entry and replays without writes',async()=>{
 const f=fixture(),args={u,seasonId:1,day:1,raw,test:true,bridgeEnabled:()=>true};
 const a=await queueDaily(f.db,args);
 const lines=f.log.filter(([sql])=>sql.startsWith('INSERT INTO chronicles_shop_order_lines')).map(([,args])=>args);
 assert.equal(lines.length,3);assert.equal(lines[0].at(-1),'pending');assert.equal(lines[0][2],2);
 assert.equal(JSON.parse(lines[0].at(-2)).claimRequired,false);
 assert.equal(lines[1].at(-1),'completed');assert.equal(lines[2].at(-1),'completed');
 assert.deepEqual(f.log.find(([s])=>s.startsWith('UPDATE coins'))[1],[300,1,0,0,0,u.discordid]);
 assert.equal(f.log.filter(([s])=>s.startsWith('INSERT INTO chronicles_bank_operations')).length,1);
 const count=f.log.length;
 const b=await queueDaily(f.db,args);assert.equal(a.id,b.id);assert.equal(b.replayed,true);assert.equal(f.log.length,count+1);
});
test('no balance credits or queue writes if delivery bridge unavailable',async()=>{
 const f=fixture();await assert.rejects(queueDaily(f.db,{u,seasonId:1,day:1,raw,bridgeEnabled:()=>false}),{status:409});
 assert.ok(f.log.every(([s])=>s.startsWith('SELECT')));
});
test('delivery status uses actual receipts, not an optimistic claim flag',async()=>{
 const db={execute:async()=>[[{order_id:'a',state:'pending',units:2,delivered:1},{order_id:'a',state:'completed',units:300,delivered:300},{order_id:'b',state:'completed',units:2,delivered:2},{order_id:'c',state:'processing',stale:1,units:1,delivered:0}]]};
 const statuses=await dailyDeliveryStatuses(db,1,['a','b','c']);assert.equal(statuses.get('a'),'pending');assert.equal(statuses.get('b'),'delivered');assert.equal(statuses.get('c'),'error');
});
