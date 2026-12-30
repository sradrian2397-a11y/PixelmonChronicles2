import test from 'node:test';
import assert from 'node:assert/strict';
import {createWeeklyGacha} from '../services/weeklyGacha.js';
const user={id:1,discordid:'123456789012345678',minecraftuuid:'277d9b3a-9104-4f33-8a04-3aa09eeca288',minecraftuser:'Tester',rol:'administrador'};
const requestId='c67bf57f-6a67-4fac-ae14-c4d4ccda4652';
const form={id:1,pokemon_id:1,clave:'base',es_predeterminada:1,tipo1:'GRASS',tipo2:'POISON',sprite:'pixelmon:pokemon/sample/sprite.png',sprite_shiny:'pixelmon:pokemon/sample/shiny/sprite.png'};
function setup({balance=10,saved,fail=false,allow=true,validSchema=true,validPersist=true}={}){
 let state={balance,saved,lines:[],total:0,grant:null},snapshot,commits=0,rollbacks=0;
 const c={beginTransaction:async()=>{snapshot=structuredClone(state);},commit:async()=>{commits++;},rollback:async()=>{rollbacks++;state=snapshot;},release(){},execute:async(sql,args)=>{
  if(sql.startsWith('SELECT id FROM users WHERE id='))return [[{id:1}]];
  if(sql.startsWith('SELECT user_id,pulls,result'))return [state.saved?[state.saved]:[]];
  if(sql.startsWith('SELECT id,discordid'))return [[user]];
  if(sql.startsWith('SELECT minecraft_uuid'))return [[{minecraft_uuid:user.minecraftuuid,minecraft_name:user.minecraftuser}]];
  if(sql.startsWith('SELECT id FROM users WHERE discordid'))return [[{id:1}]];
  if(sql.startsWith('SELECT id FROM coins'))return [[{id:user.discordid}]];
  if(sql.startsWith('SELECT p.id'))return [[{id:1,price:2000,active:1,unlock_week:1,delivery:'key',shop_active:1}]];
  if(sql.startsWith('SELECT CAST(quantity'))return [[{quantity:String(state.balance)}]];
  if(sql.startsWith('SELECT counters'))return [[]];
  if(sql.startsWith('SELECT ultraspace_week'))return [[{ultraspace_week:0}]];
  if(sql.includes('FROM chronicles_pokedex_type_weeks'))return [[{type_code:'GRASS',week_number:1}]];
  if(sql.includes('FROM pdx_pokemon_forms'))return [[form]];
  if(sql.startsWith('INSERT INTO chronicles_shop_orders'))return [{}];
  if(sql.startsWith('INSERT INTO chronicles_shop_order_lines')){assert.ok(sql.includes("'unclaimed'"));assert.equal(JSON.parse(args[2]).claimRequired,true);state.lines.push(args);return [{insertId:state.lines.length}];}
  if(sql.startsWith('SELECT id,snapshot FROM chronicles_shop_order_lines'))return [state.lines.map((l,i)=>({id:i+1,snapshot:l[2]}))];
  if(sql.startsWith('SELECT id,state FROM chronicles_shop_order_lines'))return [state.lines.map((l,i)=>({id:i+1,state:validPersist?'unclaimed':''}))];
  if(sql.startsWith('INSERT INTO chronicles_weekly_rolls')){state.saved={user_id:args[1],pulls:args[4],result:args[5]};return [{}];}
  if(sql.startsWith('INSERT INTO chronicles_weekly_pity')){state.total=Number(args[3]);return [{}];}
  if(sql.startsWith('UPDATE chronicles_weekly_tickets')){if(fail)throw Error('test failure');state.balance-=args[0];return [{affectedRows:1}];}
  if(sql.startsWith('SELECT rol FROM users'))return [[{rol:allow?'administrador':'jugador'}]];
  if(sql.startsWith('SELECT discord_id,admin_id'))return [state.grant?[state.grant]:[]];
  if(sql.startsWith('INSERT INTO chronicles_weekly_grants')){state.grant={discord_id:args[1],admin_id:args[2],quantity:args[3],reason:args[4]};return [{}];}
  if(sql.startsWith('INSERT INTO chronicles_weekly_tickets')){state.balance+=args[1];return [{}];}
  throw Error(sql);
 }};
 const pool={getConnection:async()=>c,execute:async(sql,args)=>sql.includes('COLUMN_TYPE')?[[{COLUMN_TYPE:validSchema?"enum('pending','unclaimed','rejected')":"enum('pending')"}]]:[args.map(t=>({TABLE_NAME:t,ENGINE:'InnoDB'}))]};
 const service=createWeeklyGacha({pool,getSeason:async()=>({id:1,state:{status:'draft',weeks:[15,25,40,60,80,100].map((max_level,i)=>({week_number:i+1,max_level}))}}),random:()=>0,checkoutEnabled:()=>true});
 return {service,state:()=>state,commits:()=>commits,rollbacks:()=>rollbacks};
}
test('atomic debit, ten rewards, replay does not draw or debit again',async()=>{
 const x=setup();const r=await x.service.roll(1,{requestId,count:10});assert.equal(r.keys,'0');assert.equal(r.rewards.length,10);assert.equal(x.state().lines.length,10);assert.equal(x.state().total,10);
 const again=await x.service.roll(1,{requestId,count:10});assert.equal(again.replayed,true);assert.deepEqual(again.rewards,r.rewards);assert.equal(x.state().balance,0);
 await assert.rejects(x.service.roll(2,{requestId,count:10}),/ya utilizado/);await assert.rejects(x.service.roll(1,{requestId,count:1}),/ya utilizado/);
});
test('failed debit rolls back full order, missing keys no write',async()=>{
 const x=setup({fail:true});await assert.rejects(x.service.roll(1,{requestId,count:10}),/test failure/);assert.equal(x.state().balance,10);assert.equal(x.state().saved,undefined);assert.equal(x.state().lines.length,0);assert.equal(x.rollbacks(),1);
 const y=setup({balance:0});await assert.rejects(y.service.roll(1,{requestId,count:1}),/suficientes/);assert.equal(y.state().lines.length,0);
});
test('admin grants require role and can replay without duplicating tickets',async()=>{
 const body={requestId,userId:1,amount:10,reason:'FTB prueba'};
 const x=setup();await x.service.grant(1,body);assert.equal(x.state().balance,20);assert.equal((await x.service.grant(1,body)).replayed,true);assert.equal(x.state().balance,20);
 await assert.rejects(x.service.grant(1,{...body,amount:11}),/ya utilizado/);
 const y=setup({allow:false});await assert.rejects(y.service.grant(1,body),/denegado/);assert.equal(y.state().balance,10);
});

test('missing enum or silent invalid ENUM write never spends currency',async()=>{
 for(const option of [{validSchema:false},{validPersist:false}]){
  const x=setup(option);await assert.rejects(x.service.roll(1,{requestId,count:10}),/migración|sin reclamar/);
  assert.equal(x.state().balance,10);assert.equal(x.state().lines.length,0);assert.equal(x.state().total,0);
 }
});
