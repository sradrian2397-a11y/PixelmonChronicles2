import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';

test('checkout rejects a second simultaneous purchase against the same ten medallion allowance; history returns image',async()=>{
 const root=await mkdtemp(join(tmpdir(),'medallion-checkout-'));
 const previous=process.env.CHRONICLES_SHOP_CHECKOUT;
 try{
  for(const d of ['services','data','config'])await mkdir(join(root,d));
  await writeFile(join(root,'package.json'),'{"type":"module"}');
  for(const f of ['shopOrders.js','cartQuote.js','shopRules.js','itemDelivery.js','weeklyPurchaseLimit.js','seasonCalendar.js','gachaImage.js','gachaRewardState.js','demoWeek.js','streakDelivery.js','streakCatalog.js','gachaRules.js'])await cp(new URL('../services/'+f,import.meta.url),join(root,'services',f));
  await cp(new URL('../data/shop-delivery-registry.json',import.meta.url),join(root,'data','shop-delivery-registry.json'));
  await writeFile(join(root,'config/db.js'),'export const pool=globalThis.__medallionMock;');
  await writeFile(join(root,'services/season.service.js'),'export async function getGameplaySeason(){return {id:1,state:{status:"draft",progression_week:1}}}');
  const uuid='277d9b3a-9104-4f33-8a04-3aa09eeca288',discord='123456789012345678';
  const product={id:1,code:'key-weekly',shop_code:'server',currency:'PC',price:2000,active:1,shop_active:1,unlock_week:1,delivery:'key',player_limit:null,name:'Medallón Onírico',image:'/img/chronicles/Medallon.webp'};
  let purchased=0,granted=0,pc=100000,mutex=Promise.resolve(),orders=new Map(),history=[];
  const log=[];
  globalThis.__medallionMock={
   query:async()=>[Array.from({length:10},()=>({ENGINE:'InnoDB'}))],
   getConnection:async()=>{
    let unlock;
    return {beginTransaction:async()=>{},commit:async()=>unlock(),rollback:async()=>unlock?.(),release(){},execute:async(sql,args)=>{
     log.push(sql);
     if(sql.startsWith('SELECT id,discordid')){const prev=mutex;mutex=new Promise(r=>unlock=r);await prev;return [[{id:5,discordid:discord,minecraftuuid:uuid,minecraftuser:'Tester'}]];}
     if(sql.startsWith('SELECT id,user_id'))return [[...(orders.has(args[0])?[orders.get(args[0])]:[])]];
     if(sql.startsWith('SELECT minecraft_uuid'))return [[{minecraft_uuid:uuid,minecraft_name:'Tester'}]];
     if(sql.startsWith('SELECT id FROM users'))return [[{id:5}]];
     if(sql.startsWith('SELECT CAST(pokedolares'))return [[{PD:'1000',PC:String(pc),K1:'2',K2:'0',K3:'0',K4:'0'}]];
     if(sql.startsWith('SELECT p.*'))return [[product]];
     if(sql.includes('SUM(l.units)'))return [[{n:purchased}]];
     if(sql.startsWith('INSERT INTO chronicles_weekly_tickets')){granted+=args[1];return [{}];}
     if(sql.startsWith('INSERT INTO chronicles_shop_orders')){orders.set(args[0],{id:args[0],user_id:args[1],request_hash:args[6]});return [{}];}
     if(sql.startsWith('INSERT INTO chronicles_shop_order_lines')){purchased+=args[5];const snap=JSON.parse(args[8]);assert.equal(snap.image,product.image);history.push({id:args[0],created_at:'2026-12-14',pd:0,pc:args[4],line_id:1,units:args[5],image:snap.image});return [{}];}
     if(sql.startsWith('UPDATE coins')){pc=Number(args[1]);return [{affectedRows:1}];}
     if(sql.startsWith('INSERT INTO chronicles_bank_operations'))return [{}];
     throw Error(sql);
    }};
   },
   execute:async(sql)=>sql.startsWith('SELECT COUNT(*)')?[[{n:history.length}]]:[history]
  };
  process.env.CHRONICLES_SHOP_CHECKOUT='1';
  const m=await import(pathToFileURL(join(root,'services/shopOrders.js')));
  const {createCartQuote}=await import(pathToFileURL(join(root,'services/cartQuote.js')));
  const lines=[{id:1,size:1,qty:10}],quote=m.hashQuote(createCartQuote(lines,[product],{status:'draft',progression_week:1}));
  const req={lines,quote,requestId:randomUUID()},second={...req,requestId:randomUUID()};
  const [a,b]=await Promise.allSettled([m.checkout(5,req),m.checkout(5,second)]);
  assert.equal(a.status,'fulfilled');assert.equal(b.status,'rejected');assert.equal(b.reason.status,409);
  assert.equal(purchased,10);assert.equal(granted,10);assert.equal(pc,80000);
  assert.equal((await m.checkout(5,req)).replayed,true);assert.equal(granted,10);
  const page=await m.groupedOrders(5,1);assert.equal(page.orders[0].lines[0].image,product.image);
  assert.ok(log.findIndex(s=>s.includes('SUM(l.units)'))>log.findIndex(s=>s.includes('coins WHERE id=? FOR UPDATE')));
 }finally{delete globalThis.__medallionMock;if(previous===undefined)delete process.env.CHRONICLES_SHOP_CHECKOUT;else process.env.CHRONICLES_SHOP_CHECKOUT=previous;await rm(root,{recursive:true,force:true});}
});
