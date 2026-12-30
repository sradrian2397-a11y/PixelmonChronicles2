import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';

// Database double: validates backend decisions and SQL parameter boundaries.
// The actual MariaDB execution remains part of the server smoke test.
test('whole-order pagination, independent receipts, and single final notification',async()=>{
 const root=await mkdtemp(join(tmpdir(),'order-optim-'));
 try{
  for(const d of ['services','data','config'])await mkdir(join(root,d));
  await writeFile(join(root,'package.json'),'{"type":"module"}');
  for(const f of ['shopOrders.js','cartQuote.js','shopRules.js','itemDelivery.js','weeklyPurchaseLimit.js','seasonCalendar.js','gachaImage.js','gachaRewardState.js','demoWeek.js','streakDelivery.js','streakCatalog.js','gachaRules.js'])await cp(new URL('../services/'+f,import.meta.url),join(root,'services',f));
  await cp(new URL('../data/shop-delivery-registry.json',import.meta.url),join(root,'data','shop-delivery-registry.json'));
  await writeFile(join(root,'config/db.js'),'export const pool=globalThis.__deliveryMock;');
  await writeFile(join(root,'services/season.service.js'),'export async function getGameplaySeason(){throw Error("not used")}');
  const order=randomUUID(),id=randomUUID(),a=randomUUID(),b=randomUUID(),cAttempt=randomUUID(),dAttempt=randomUUID();
  const lines=[
   {id:1,order_id:order,attempt:a,attempt_units:1,units:1,delivered:0,state:'processing'},
   {id:2,order_id:order,attempt:b,attempt_units:3,units:3,delivered:0,state:'processing'},
   {id:3,order_id:randomUUID(),attempt:cAttempt,attempt_units:1,units:1,delivered:0,state:'processing'},
   {id:4,order_id:randomUUID(),attempt:dAttempt,attempt_units:1,units:1,delivered:0,state:'processing'}
  ];
  const receipts=new Map();
  const c={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){},execute:async(sql,args)=>{
   if(sql.startsWith('SELECT result FROM'))return [[...(receipts.has(args[0])?[{result:receipts.get(args[0])}]:[])]];
   if(sql.startsWith('SELECT * FROM chronicles_shop_order_lines'))return [lines.filter(l=>l.attempt===args[0]&&l.state==='processing')];
   if(sql.startsWith('INSERT INTO chronicles_shop_delivery_receipts')){receipts.set(args[0],args[2]);return [{}];}
   if(sql.startsWith('UPDATE chronicles_shop_order_lines SET delivered')){const l=lines.find(l=>l.id===args[2]);Object.assign(l,{delivered:args[0],state:args[1],attempt:null});return [{}];}
   if(sql.startsWith('SELECT o.id,proof.minecraft_uuid AS minecraft_uuid,COALESCE')){const group=lines.filter(l=>l.order_id===args[0]);return [[{id:args[0],minecraft_uuid:id,units:group.reduce((n,l)=>n+l.units,0),remaining:group.filter(l=>l.state!=='completed').length}]];}
   throw Error(sql);
  }};
  globalThis.__deliveryMock={
   getConnection:async()=>c,
   execute:async(sql,args)=>{
    if(sql.startsWith('SELECT COUNT(*)')){assert.deepEqual(args,['1']);return [[{n:12}]];}
    assert.deepEqual(args,['1',10,10]);
    assert.match(sql,/FROM \(SELECT id,created_at,pd,pc FROM chronicles_shop_orders so WHERE user_id=\? AND NOT EXISTS\(SELECT 1 FROM chronicles_gacha_rolls g WHERE g.id=so.id\) AND NOT EXISTS\(SELECT 1 FROM chronicles_weekly_rolls w WHERE w.id=so.id\) ORDER BY created_at DESC,id DESC LIMIT \? OFFSET \?\)/);
    return [[{id:order,created_at:'2026-12-13',pd:200,pc:0,line_id:1,units:1},{id:order,created_at:'2026-12-13',pd:200,pc:0,line_id:2,units:3}]];
   }
  };
  const m=await import(pathToFileURL(join(root,'services/shopOrders.js')));
  assert.deepEqual(await m.receipt(a,'delivered'),{ok:true});
  assert.deepEqual(await m.receipt(b,'delivered'),{ok:true,notification:{order,uuid:id,units:4}});
  assert.deepEqual(await m.receipt(b,'delivered'),{ok:true});
  await assert.rejects(m.receipt(b,'deferred'),/Recibo distinto/);
  assert.deepEqual(await m.receipt(cAttempt,'deferred'),{ok:true});
  assert.equal(lines[2].state,'pending');
  assert.deepEqual(await m.receipt(dAttempt,'review'),{ok:true});
  assert.equal(lines[3].state,'review');
  const page=await m.groupedOrders(1,9);
  assert.equal(page.page,2);assert.equal(page.total,12);assert.equal(page.orders.length,1);assert.equal(page.orders[0].lines.length,2);
  await assert.rejects(m.groupedOrders(1,'x'),/Página no válida/);
 }finally{delete globalThis.__deliveryMock;await rm(root,{recursive:true,force:true});}
});
