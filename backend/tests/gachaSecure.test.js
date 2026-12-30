import test from 'node:test';
import assert from 'node:assert/strict';
import {keyColumn,planRoll,prizeDelivery,weightedPick,validateAdminPrize} from '../services/gachaRules.js';
import {createGachaService} from '../services/gachaService.js';
import {shinyPool,planShiny,eligibleShinyPool} from '../services/shinyRules.js';
import {createCartQuote} from '../services/cartQuote.js';
import {deleteShopProduct} from '../services/shopProductDeletion.js';
const prize={id:1,name:'Poké Ball',rareza:'Comun',imagen:'poke.webp',peso:10,comando_mc:'/give %player% pixelmon:poke_ball 2'};
const rarities=[{rareza:'Comun',probabilidad:'100.00'}];
const chamberRates=['Comun','Poco Comun','Rara','Muy Rara','Mitica'].map((rareza,i)=>({rareza,weight_bp:i?0:10000}));
const user={id:1,rol:'usuario',discordid:'123456789012345678',minecraftuuid:'277d9b3a-9104-4f33-8a04-3aa09eeca288',minecraftuser:'Tester'};
const id='c67bf57f-6a67-4fac-ae14-c4d4ccda4652';
const body={requestId:id,keyType:1};
const form={id:1,pokemon_id:1,clave:'base',es_predeterminada:1,tipo1:'GRASS',tipo2:'POISON'};
const availability={eligible:new Map([['1',form]])};
test('column injection rejected, verified legacy normal and variant accepted',()=>{
 assert.equal(keyColumn(4),'Key4');
 for(const k of ['1','1;DELETE',0,5,null,{}])assert.throws(()=>keyColumn(k));
 assert.equal(prizeDelivery(prize.comando_mc).argument,'pixelmon:poke_ball[pixelmon:poke_ball=poke_ball]');
 assert.equal(prizeDelivery('/give %player% pixelmon:poke_ball[pixelmon:poke_ball=premier_ball]').units,1);
 for(const cmd of ['op %player%','give @a minecraft:diamond','give %player% pixelmon:potion 1\nsay hi','give %player% pixelmon:potion[custom=foo]','give %player% pixelmon:potion 999','give %player% pixelmon:nope'])assert.throws(()=>prizeDelivery(cmd));
});
test('weighted selection numeric strings, different weights, zero weight excluded; winner slot 45',()=>{
 assert.equal(weightedPick([{w:'1'},{w:'3'}],r=>r.w,()=>.5).w,'3');
 const p=planRoll(rarities,[prize],()=>0);
 assert.equal(p.roulette.length,50);assert.deepEqual(p.roulette[45],p.item);
 assert.equal(p.item.comando_mc,undefined);assert.equal(p.delivery.units,2);
 assert.throws(()=>planRoll([...rarities,{rareza:'Rara',probabilidad:2}],[prize],()=>0),/sin premios/);
 assert.throws(()=>planRoll(rarities,[{...prize,comando_mc:'op %player%'}],()=>0),/no|sin entrega/i);
});
test('admin validation accepts numeric input string, rejects dangerous commands',()=>{
 assert.equal(validateAdminPrize({...prize,peso:'10'}).peso,10);
 assert.throws(()=>validateAdminPrize({...prize,comando_mc:'op %player%'}));
});
function fake({old=null,wallet='1',week=1,unlock=1,config=chamberRates,failAt=null,available=true}={}){
 const log=[];let committed=false,rolledBack=false,inserted=0;
 const c={
  beginTransaction:async()=>log.push('begin'),
  commit:async()=>{committed=true;log.push('commit');},
  rollback:async()=>{rolledBack=true;log.push('rollback');},
  release:()=>log.push('release'),
  execute:async(sql,args)=>{
   log.push(sql);
   if(failAt&&sql.includes(failAt))throw Error('test failure');
   if(sql.startsWith('SELECT id,discordid'))return [[user]];
   if(sql.includes('FROM chronicles_gacha_rolls WHERE'))return [old?[old]:[]];
   if(sql.includes('FROM chronicles_verified_links'))return [[{minecraft_uuid:user.minecraftuuid,minecraft_name:user.minecraftuser}]];
   if(sql.includes('FROM users WHERE discordid'))return [[{id:1}]];
   if(sql.startsWith('SELECT CAST'))return [[{n:wallet}]];
   if(sql.startsWith('SELECT id FROM coins'))return [[{id:user.discordid}]];
   if(sql.includes('SELECT registry_id,components,unlock_week FROM chronicles_shop_products'))return [[]];
   if(sql.includes('FROM chronicles_shop_products'))return [[{unlock_week:unlock,active:1,shop_active:1}]];
   if(sql.includes('FROM chronicles_gacha_chamber_rates'))return [config];
   if(sql.includes('FROM gacha_items'))return [[{...prize,key_type:1,unlock_week:1,enabled:1}]];
   if(sql.includes('FROM chronicles_pokedex_type_weeks'))return [available?[{type_code:'GRASS',week_number:2}]:[]];
   if(sql.includes('FROM pdx_pokemon_forms'))return [[form]];
   if(sql.includes('SELECT ultraspace_week'))return [[{ultraspace_week:4}]];
   if(sql.startsWith('SELECT state FROM chronicles_shop_order_lines'))return [Array.from({length:inserted},()=>({state:'unclaimed'}))];
   if(sql.startsWith('INSERT INTO chronicles_shop_order_lines'))return [{affectedRows:1,insertId:++inserted}];
   if(sql.startsWith('INSERT')||sql.startsWith('UPDATE'))return [{affectedRows:1}];
   throw Error('unexpected SQL '+sql);
  }
 };
 const pool={execute:async(sql,params)=>sql.includes('information_schema.COLUMNS')?[[{COLUMN_TYPE:"enum('unclaimed','rejected')"}]]:[params.map(TABLE_NAME=>({TABLE_NAME,ENGINE:'InnoDB'}))],getConnection:async()=>c};
 const service=createGachaService({pool,getSeason:async()=>({id:1,state:{status:'active',progression_week:week}}),random:()=>0,bridgeEnabled:()=>true});
 return {service,log,get committed(){return committed},get rolledBack(){return rolledBack}};
}
test('roll commits order, item and durable roll before debit',async()=>{
 const f=fake();const r=await f.service.roll(1,body);assert.equal(r.item.name,prize.name);
 const debit=f.log.findIndex(x=>x.startsWith('UPDATE coins'));
 assert.ok(debit>f.log.findIndex(x=>x.startsWith('INSERT INTO chronicles_gacha_rolls')));
 assert.ok(f.log.some(x=>x.startsWith('INSERT INTO chronicles_shop_order_lines')));
 assert.ok(f.committed&&!f.rolledBack);
});
test('replay same owner does not debit; foreign owner does not read result',async()=>{
 const old={id,user_id:'1',key_type:1,item:JSON.stringify(prize),roulette:'[]'};
 const f=fake({old,wallet:'0'});assert.equal((await f.service.roll(1,body)).replayed,true);
 assert.ok(!f.log.some(x=>x.startsWith('UPDATE coins')));
 const g=fake({old:{...old,user_id:'2'}});await assert.rejects(g.service.roll(1,body),/ya utilizado/);assert.ok(g.rolledBack);
});
test('insufficient keys, locked week and invalid config do not debit',async()=>{
 for(const option of [{wallet:'0'},{week:2,unlock:3},{config:[{rareza:'Mitica',probabilidad:1}]}]){
  const f=fake(option);await assert.rejects(f.service.roll(1,body));assert.ok(f.rolledBack&&!f.committed);assert.ok(!f.log.some(x=>x.startsWith('UPDATE coins')));
 }
});
test('database error on debit rolls back reward and order',async()=>{
 const f=fake({failAt:'UPDATE coins'});await assert.rejects(f.service.roll(1,body));assert.ok(f.rolledBack&&!f.committed);
});
test('delete only unused non-key items, and lock catalog before query history',async()=>{
 for(const [delivery,orders,ok] of [['manual',[],true],['item',[{id:1}],false],['key',[],false]]){
  const events=[];
  const c={beginTransaction:async()=>{},commit:async()=>events.push('commit'),rollback:async()=>events.push('rollback'),release:()=>{},
   execute:async(sql)=>{events.push(sql);if(sql.startsWith('SELECT id,delivery'))return [[{id:4,delivery}]];if(sql.includes('order_lines'))return [orders];return [{affectedRows:1}];}};
  const p={getConnection:async()=>c};
  if(ok){await deleteShopProduct(p,4);assert.ok(events.some(e=>e.startsWith('DELETE')));assert.ok(events.includes('commit'));}
  else{await assert.rejects(deleteShopProduct(p,4));assert.ok(!events.some(e=>e.startsWith('DELETE')));assert.ok(events.includes('rollback'));}
 }
});
test('shiny pool excludes legendary, mythical and MissingNo; includes pseudos, Ultra Beasts and Paradox',()=>{
 assert.equal(shinyPool.length,934);
 assert.equal(new Set(shinyPool.map(p=>p.dex)).size,934);
 for(const dex of [0,150,151,491,494,144,905])assert.ok(!shinyPool.some(p=>p.dex===dex));
 for(const dex of [149,373,376,793,984,990])assert.ok(shinyPool.some(p=>p.dex===dex));
 const plan=planShiny(availability,()=>0);assert.equal(plan.item.id,1);assert.ok(plan.roulette.every(x=>x.id===1));assert.throws(()=>planShiny({eligible:new Map()}),/No hay Pokémon/);assert.equal(eligibleShinyPool(availability).length,1);assert.equal(plan.delivery.type,'manual');assert.equal(plan.delivery.shiny.shiny,true);assert.deepEqual(plan.item,plan.roulette[45]);
});
test('shiny service purchase results in one key per purchased unit, not manual order',()=>{
 const product={id:3,code:'service-3',shop_code:'server',name:'Pokémon variocolor aleatorio',price:50000,currency:'PC',delivery:'manual',active:1,shop_active:1,unlock_week:4,player_limit:null};
 const season={status:'active',progression_week:4};
 const q=createCartQuote([{id:3,size:1,qty:2}],[product],season);
 assert.equal(q.totals.PC,100000);assert.deepEqual(q.lines[0].delivery,{type:'key',keyType:5,units:2});
 assert.throws(()=>createCartQuote([{id:3,size:1,qty:1}],[product],{...season,progression_week:3}));
});
test('shiny roll uses ticket debit only and creates manual prize order',async()=>{
 const f=fake({week:4,unlock:4});const r=await f.service.roll(1,{...body,keyType:5});
 assert.equal(r.item.rareza,'Shiny');
 assert.ok(f.log.some(x=>x.startsWith('UPDATE chronicles_shiny_tickets')));
 assert.ok(!f.log.some(x=>x.startsWith('UPDATE coins')));
 assert.ok(f.committed);
});

test('Shiny with no unlocked species rejects without debiting ticket',async()=>{const f=fake({week:4,unlock:4,available:false});await assert.rejects(f.service.roll(1,{...body,keyType:5}),{status:409});assert.ok(f.rolledBack);assert.ok(!f.log.some(x=>x.startsWith('UPDATE chronicles_shiny_tickets')));});
