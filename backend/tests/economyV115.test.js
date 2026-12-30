import test from 'node:test';
import assert from 'node:assert/strict';
import {plan,validateEconomyPlan,planEconomyChanges,applyEconomyChanges} from '../services/economyV115.js';
import {prizeDelivery,} from '../services/gachaRules.js';
import {resolveItem} from '../services/itemDelivery.js';
import {validateReward,rewardText} from '../services/streakCatalog.js';
import {queueDaily} from '../services/streakDelivery.js';
import {seasonPurchaseAllowances,assertSeasonPurchaseAllowance} from '../services/shopSeasonAllowance.js';
import {createGameLexicon} from '../../frontend/src/utils/gameTerms.mjs';
import {readFileSync} from 'node:fs';

function database(){
 const tables={
  chronicles_seasons:[structuredClone(plan.season)],
  chronicles_season_weeks:structuredClone(plan.weeks),
  chronicles_gacha_chamber_rates:structuredClone(plan.rates),
  gacha_items:plan.gacha.map(x=>structuredClone(x.before)),
  chronicles_streak_rewards:plan.daily.map(x=>({day_number:x.day,reward_data:JSON.stringify(x.before),season_id:plan.season.id})),
  chronicles_shops:plan.shops.filter(s=>s.before).map(s=>structuredClone(s.before)),
  chronicles_shop_products:[{id:9000,shop_id:3,code:'old-draft',active:0,registry_id:'sophisticatedbackpacks:backpack'}]
 };
 const log=[];
 const c={execute:async(sql,args)=>{
  log.push([sql,args]);
  if(sql.startsWith('SELECT ')){
   const t=sql.match(/ FROM (\w+)/)[1];
   assert.ok(Object.hasOwn(tables,t),sql);
   return [structuredClone(tables[t])];
  }
  if(sql.startsWith('UPDATE gacha_items')){
   tables.gacha_items.find(g=>g.id===args[1]).comando_mc=args[0];
   return [{affectedRows:1}];
  }
  if(sql.startsWith('UPDATE chronicles_streak_rewards')){
   tables.chronicles_streak_rewards.find(d=>d.day_number===args[2]&&d.season_id===args[1]).reward_data=args[0];
   return [{affectedRows:1}];
  }
  const m=sql.match(/^INSERT INTO (chronicles_shops|chronicles_shop_products) \(([^)]+)\) VALUES /);
  if(m){
   const t=tables[m[1]],row=Object.fromEntries(m[2].split(',').map((x,i)=>[x,args[i]]));
   const id=Math.max(0,...t.map(x=>x.id))+1;t.push({id,...row});return [{affectedRows:1,insertId:id}];
  }
  throw Error(sql);
 }};
 return {tables,log,c};
}
test('exact exported plan, 231 rewards, 90 days and 80 allowlisted mod products',()=>{
 assert.equal(validateEconomyPlan(),true);
 assert.equal(plan.gacha.filter(g=>g.before.comando_mc!==g.after).length,125);
 const counts=plan.gacha.filter(g=>prizeDelivery(g.before.comando_mc).argument==='pixelmon:poke_ball[pixelmon:poke_ball=poke_ball]').map(g=>prizeDelivery(g.after).units);
 assert.deepEqual(counts,[1,3,6,8]);
 assert.equal(plan.daily.reduce((n,d)=>n+d.after.medallions,0),38);
 assert.equal(plan.daily.reduce((n,d)=>n+d.after.items.reduce((s,i)=>s+i.quantity,0),0),200);
 assert.equal(plan.daily.reduce((n,d)=>n+d.after.pokedolares,0),245250);
 assert.equal(plan.daily.reduce((n,d)=>n+d.after.keys.reduce((s,i)=>s+i,0),0),25);
 assert.equal(new Set(plan.products.map(p=>p.registry_id)).size,80);
 for(const p of plan.products){
  assert.equal(resolveItem(p.registry_id,p.components).argument,p.registry_id);
  assert.throws(()=>resolveItem(p.registry_id,{unexpected:true}));
  if(p.image)assert.doesNotThrow(()=>readFileSync(new URL('../../frontend/public'+p.image,import.meta.url)));
  assert.doesNotMatch(p.registry_id,/infinity|advanced_|stack_upgrade|night_vision|eternal_steak|vampiric|ability/);
 }
});
test('simulation is read-only; apply uses only intended rows and is idempotent',async()=>{
 const {tables,c,log}=database(),before=JSON.stringify(tables);
 const preview=await planEconomyChanges(c);assert.equal(JSON.stringify(tables),before);
 assert.ok(log.every(([sql])=>sql.startsWith('SELECT')));
 assert.deepEqual(Object.fromEntries(Object.entries(preview.changes).map(([k,v])=>[k,v.length])),{gacha:125,daily:90,shops:2,products:80});
 await applyEconomyChanges(c,preview);
 assert.equal(tables.chronicles_shop_products[0].active,0);
 assert.equal(tables.chronicles_shop_products.length,81);
 const repeat=await planEconomyChanges(c);assert.ok(Object.values(repeat.changes).every(v=>v.length===0));
});
test('aborts on independent admin edits, changed rates, or active season',async()=>{
 for(const mutate of [
  f=>f.tables.gacha_items[0].peso++,
  f=>{f.tables.chronicles_streak_rewards[0].reward_data='{"pokedolares":1,"items":[],"keys":[0,0,0,0]}';},
  f=>f.tables.chronicles_seasons[0].start_date='2026-12-21',
  f=>f.tables.chronicles_seasons[0].demo_week=7,
  f=>f.tables.chronicles_gacha_chamber_rates[0].weight_bp++,
  f=>f.tables.chronicles_shop_products[0].active=1
 ]){
  const f=database();mutate(f);
  await assert.rejects(planEconomyChanges(f.c));
  assert.ok(f.log.every(([sql])=>sql.startsWith('SELECT')));
 }
});
test('daily medallions credit exactly once and use a completed zero-cost key line, not an item or PC grant',async()=>{
 const old={pokedolares:0,items:[],keys:[0,0,0,0]},raw={...old,medallions:1};
 assert.throws(()=>validateReward(1,old));
 for(const n of [-1,1.5,null,101,'1'])assert.throws(()=>validateReward(1,{...raw,medallions:n}));
 assert.equal(rewardText(validateReward(1,raw)),'1 × Medallón Onírico');
 const log=[],orders=new Map(),c={execute:async(sql,args)=>{
  log.push([sql,args]);
  if(sql.startsWith('SELECT user_id'))return [orders.has(args[0])?[orders.get(args[0])]:[]];
  if(sql.startsWith('INSERT INTO chronicles_shop_orders'))orders.set(args[0],{user_id:args[1],request_hash:args[6]});
  return [{affectedRows:1}];
 }};
 const u={id:1,discordid:'123456789012345678',minecraftuuid:'277d9b3a-9104-4f33-8a04-3aa09eeca288',minecraftuser:'Tester'};
 const args={u,seasonId:1,day:3,raw,bridgeEnabled:()=>false};
 const a=await queueDaily(c,args),b=await queueDaily(c,args);
 assert.equal(a.replayed,false);assert.equal(b.replayed,true);
 assert.equal(log.filter(([s])=>s.startsWith('INSERT INTO chronicles_weekly_tickets')).length,1);
 assert.deepEqual(log.find(([s])=>s.startsWith('INSERT INTO chronicles_weekly_tickets'))[1],[u.discordid,1]);
 assert.ok(!log.some(([s])=>s.startsWith('UPDATE coins')));
 const line=log.find(([s])=>s.startsWith('INSERT INTO chronicles_shop_order_lines'))[1];
 assert.equal(line.at(-1),'completed');assert.equal(JSON.parse(line.at(-2)).keyType,6);assert.equal(line[2],1);
});
test('season allowance counts current user or verified Minecraft identity, not medallion purchases',async()=>{
 const products=[{id:1,player_limit:2},{id:2,player_limit:null},{id:3,player_limit:10,code:'key-weekly',shop_code:'server',currency:'PC',delivery:'key'}];
 const db={execute:async(sql,args)=>{
  assert.match(sql,/o\.user_id=\? OR o\.minecraft_uuid=\?/);
  assert.deepEqual(args,['1','uuid',4,1]);
  return [[{product_id:1,n:'1'}]];
 }};
 const a=await seasonPurchaseAllowances(db,{seasonId:4,userId:1,minecraftuuid:'uuid'},products);
 assert.deepEqual(a.get(1),{limit:2,purchased:1,remaining:1});
 assert.equal(a.size,1);
 assert.doesNotThrow(()=>assertSeasonPurchaseAllowance({lines:[{id:1,units:1}]},a));
 assert.throws(()=>assertSeasonPurchaseAllowance({lines:[{id:1,units:1,name:'Mochila'},{id:1,units:1,name:'Mochila'}]},a),/Límite/);
});
test('mod language labels support names and exact identities without changing price',()=>{
 const terms=JSON.parse(readFileSync(new URL('../../frontend/src/utils/modGameTerms.json',import.meta.url)));
 const lex=createGameLexicon(terms),p=plan.products.find(p=>p.registry_id==='sophisticatedbackpacks:backpack');
 assert.equal(lex.name(p,'es'),'Mochila');
 assert.equal(lex.name(p,'en'),'Backpack');
 assert.equal(p.price,2500);
});
