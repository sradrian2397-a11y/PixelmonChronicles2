import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';

test('offer with full inventory, exact variant, stale offers, 990-unit line limit, deferred retry and receipts',async()=>{
 const root=await mkdtemp(join(tmpdir(),'stack-offer-'));
 try{
  for(const d of ['services','data','config'])await mkdir(join(root,d));
  await writeFile(join(root,'package.json'),'{"type":"module"}');
  for(const f of ['shopOrders.js','cartQuote.js','shopRules.js','itemDelivery.js','weeklyPurchaseLimit.js','seasonCalendar.js','gachaImage.js','gachaRewardState.js','demoWeek.js','streakDelivery.js','streakCatalog.js','gachaRules.js'])await cp(new URL('../services/'+f,import.meta.url),join(root,'services',f));
  await cp(new URL('../data/shop-delivery-registry.json',import.meta.url),join(root,'data','shop-delivery-registry.json'));
  await writeFile(join(root,'config/db.js'),'export const pool=globalThis.__stackMock;');
  await writeFile(join(root,'services/season.service.js'),'export async function getGameplaySeason(){throw Error("not used")}');
  const player=randomUUID(), other=randomUUID(),order=randomUUID();
  const arg='pixelmon:poke_ball[pixelmon:poke_ball=premier_ball]';
  const lines=[
   {id:42,order_id:order,minecraft_uuid:player,units:70,delivered:0,state:'pending',snapshot:{registry_id:'pixelmon:poke_ball',components:{'pixelmon:poke_ball':'premier_ball'}}},
   {id:43,order_id:randomUUID(),minecraft_uuid:other,units:1,delivered:0,state:'pending',snapshot:{registry_id:'pixelmon:poke_ball',components:{'pixelmon:poke_ball':'friend_ball'}}}
  ];
  const receipts=new Map();
  let reservations=0;
  const c={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){},execute:async(sql,args)=>{
    if(sql.startsWith('SELECT l.*,proof.minecraft_uuid AS minecraft_uuid'))return [lines.filter(l=>l.id===args[0]&&l.minecraft_uuid===args[1]&&l.state==='pending')];
    if(sql.startsWith("UPDATE chronicles_shop_order_lines SET state='processing'")){const l=lines.find(l=>l.id===args[2]);Object.assign(l,{state:'processing',attempt:args[0],attempt_units:args[1]});reservations++;return [{}];}
    if(sql.startsWith('SELECT result FROM'))return [[...(receipts.has(args[0])?[{result:receipts.get(args[0])}]:[])]];
    if(sql.startsWith('SELECT * FROM chronicles_shop_order_lines'))return [lines.filter(l=>l.attempt===args[0]&&l.state==='processing')];
    if(sql.startsWith('INSERT INTO chronicles_shop_delivery_receipts')){receipts.set(args[0],args[2]);return [{}];}
    if(sql.startsWith('UPDATE chronicles_shop_order_lines SET delivered')){Object.assign(lines.find(l=>l.id===args[2]),{delivered:args[0],state:args[1],attempt:null});return [{}];}
    if(sql.startsWith('SELECT o.id,proof.minecraft_uuid AS minecraft_uuid,COALESCE'))return [[{id:order,minecraft_uuid:player,units:70,remaining:lines[0].state==='completed'?0:1}]];
    throw Error(sql);
  }};
  globalThis.__stackMock={getConnection:async()=>c,execute:async(sql,args)=>{
    assert.match(sql,/l.id>\?/);return [lines.filter(l=>l.id>args[0]&&args.slice(1).includes(l.minecraft_uuid)&&l.state==='pending')];
  }};
  const m=await import(pathToFileURL(join(root,'services/shopOrders.js')));
  assert.deepEqual(await m.stackOffers([{uuid:player,capacity:0}]),[{line:42,uuid:player,argument:arg,remaining:70}]);
  assert.equal(m.isOnline(player),true);assert.equal(reservations,0);
  assert.deepEqual(await m.stackOffers([{uuid:player}],42),[]);
  assert.equal(await m.claimStack(42,other,arg,3),null);
  assert.equal(await m.claimStack(42,player,'pixelmon:poke_ball[pixelmon:poke_ball=friend_ball]',3),null);
  await assert.rejects(m.claimStack(42,player,arg,991),/no válida/);
  const a=await m.claimStack(42,player,arg,64);assert.equal(a.amount,64);
  assert.equal(await m.claimStack(42,player,arg,64),null);
  assert.deepEqual(await m.receipt(a.attempt,'deferred'),{ok:true});
  assert.equal(lines[0].delivered,0);
  const b=await m.claimStack(42,player,arg,64);
  assert.deepEqual(await m.receipt(b.attempt,'delivered'),{ok:true});
  assert.deepEqual(await m.receipt(b.attempt,'delivered'),{ok:true});assert.equal(lines[0].delivered,64);
  const d=await m.claimStack(42,player,arg,64);assert.equal(d.amount,6);
  assert.deepEqual(await m.receipt(d.attempt,'delivered'),{ok:true,notification:{order,uuid:player,units:70}});
  assert.equal(await m.claimStack(42,player,arg,1),null);
  assert.equal(lines[0].delivered,70);
 }finally{delete globalThis.__stackMock;await rm(root,{recursive:true,force:true});}
});
