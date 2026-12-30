import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
// Isolated mock DB: checks transaction decisions, not actual MariaDB semantics.
test('Honor Ball checkout: atomic gift line, debit, retry and rejection',async()=>{
 const root=await mkdtemp(join(tmpdir(),'shop-test-'));
 try{
  for(const d of ['services','data','config'])await mkdir(join(root,d));
  await writeFile(join(root,'package.json'),'{"type":"module"}');
  for(const f of ['shopOrders.js','cartQuote.js','shopRules.js','itemDelivery.js','weeklyPurchaseLimit.js','seasonCalendar.js','gachaImage.js','gachaRewardState.js','demoWeek.js','streakDelivery.js','streakCatalog.js','gachaRules.js'])await cp(new URL('../services/'+f,import.meta.url),join(root,'services',f));
  await cp(new URL('../data/shop-delivery-registry.json',import.meta.url),join(root,'data','shop-delivery-registry.json'));
  await writeFile(join(root,'config/db.js'),'export const pool=globalThis.__shopMock;');
  await writeFile(join(root,'services/season.service.js'),'export async function getGameplaySeason(){return {id:1,state:{status:"active",progression_week:1}}}');
  const id='277d9b3a-9104-4f33-8a04-3aa09eeca288', discord='123456789012345678';
  const product={id:1,currency:'PD',price:200,discount5:10,discount10:15,active:1,shop_active:1,unlock_week:1,delivery:'item',player_limit:null,name:'Poké Ball',registry_id:'pixelmon:poke_ball',components:JSON.stringify({'pixelmon:poke_ball':'poke_ball'})};
  const wallet={PD:'1000',PC:'1000',K1:'2',K2:'0',K3:'0',K4:'0'};
  let order=null,updates=0,commits=0,rollbacks=0; const written=[];
  const c={beginTransaction:async()=>{},commit:async()=>{commits++;},rollback:async()=>{rollbacks++;},release(){},execute:async(sql,args)=>{
    if(sql.startsWith('SELECT id,discordid'))return [[{id:5,discordid:discord,minecraftuuid:id,minecraftuser:'Sradrian2'}]];
    if(sql.startsWith('SELECT id,user_id'))return [[...(order&&order.id===args[0]?[order]:[])]];
    if(sql.startsWith('SELECT minecraft_uuid'))return [[{minecraft_uuid:id,minecraft_name:'Sradrian2'}]];
    if(sql.startsWith('SELECT id FROM users'))return [[{id:5}]];
    if(sql.startsWith('SELECT CAST(pokedolares'))return [[wallet]];
    if(sql.startsWith('SELECT p.*'))return [[product]];
    if(sql.startsWith('INSERT INTO chronicles_shop_orders')){order={id:args[0],user_id:args[1],request_hash:args[6]};return [{}];}
    if(sql.startsWith('INSERT INTO chronicles_shop_order_lines')){written.push(args);return [{}];}
    if(sql.startsWith('UPDATE coins')){updates++;assert.deepEqual(args,['100','1000','2','0','0','0',discord]);return [{affectedRows:1}];}
    if(sql.startsWith('INSERT INTO chronicles_bank_operations'))return [{}];
    throw Error(sql);
  }};
  globalThis.__shopMock={getConnection:async()=>c,query:async()=>[Array.from({length:10},()=>({ENGINE:'InnoDB'}))]};
  process.env.CHRONICLES_SHOP_CHECKOUT='1'; process.env.CHRONICLES_DELIVERY_KEY='a'.repeat(64);
  const m=await import(pathToFileURL(join(root,'services/shopOrders.js')));
  const {createCartQuote}=await import(pathToFileURL(join(root,'services/cartQuote.js')));
  const lines=[{id:1,size:5,qty:1}],quote=m.hashQuote(createCartQuote(lines,[product],{status:'active',progression_week:1}));
  const req={lines,quote,requestId:randomUUID()};
  assert.equal((await m.checkout(5,req)).replayed,false);
  assert.equal((await m.checkout(5,req)).replayed,true);
  assert.equal(updates,1);
  assert.equal(written.length,2);
  assert.deepEqual(written[0].slice(1,8),[1,'Poké Ball','PD',900,5,0,'item']);
  assert.deepEqual(written[1].slice(1,8),[0,'Honor Ball (regalo)','PD',0,1,0,'item']);
  assert.equal(JSON.parse(written[1][8]).argument,'pixelmon:poke_ball[pixelmon:poke_ball=premier_ball]');
  assert.equal(written[1][9],'pending');
  wallet.PD='0';
  await assert.rejects(m.checkout(5,{...req,requestId:randomUUID()}),/Saldo insuficiente/);
  await assert.rejects(m.checkout(5,{...req,requestId:randomUUID(),quote:'a'.repeat(64)}),/carrito ha cambiado/);
  assert.equal(updates,1);assert.equal(commits,2);assert.equal(rollbacks,2);
 }finally{delete globalThis.__shopMock;await rm(root,{recursive:true,force:true});}
});
