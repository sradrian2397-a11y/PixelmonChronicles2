import test from 'node:test';
import assert from 'node:assert/strict';
import {streakVisibility,visibleStreakRewards} from '../services/streakVisibility.js';
const state=(status='active',duration_days=90)=>({status,duration_days});
test('day 1 shows only the first reward, day 9 allows week 2; partial final week remains bounded',()=>{
 assert.deepEqual(streakVisibility(state(),1),{revealedThrough:1,visibleWeek:1,totalWeeks:13});
 assert.deepEqual(streakVisibility(state(),9),{revealedThrough:9,visibleWeek:2,totalWeeks:13});
 assert.deepEqual(streakVisibility(state(),200),{revealedThrough:90,visibleWeek:13,totalWeeks:13});
 assert.equal(streakVisibility(state(),0).visibleWeek,1);
});
test('future rewards never loaded before launch or while in demo; finished season reveals earned days only',async()=>{
 for(const status of ['draft','scheduled']){
  const v=streakVisibility(state(status),9);
  assert.equal(v.revealedThrough,0);
  assert.deepEqual(await visibleStreakRewards({execute:()=>assert.fail('Catalog should not be queried')},1,v.revealedThrough),[]);
 }
 assert.equal(streakVisibility(state('finished'),9).revealedThrough,9);
});
test('SQL query includes earned day limit, and no secret reward leaks even if returned accidentally',async()=>{
 const rows=Array.from({length:14},(_,i)=>({day_number:i+1,reward_data:'reward '+(i+1)}));
 const returned=await visibleStreakRewards({execute:async(sql,args)=>{
  assert.match(sql,/day_number<=\?/);
  assert.deepEqual(args,[17,9]);
  return [rows];
 }},17,9);
 assert.equal(returned.length,9);
 assert.equal(returned.at(-1).day_number,9);
 assert.ok(returned.every(r=>r.day_number<10));
});
