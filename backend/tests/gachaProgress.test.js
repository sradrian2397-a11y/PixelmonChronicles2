import test from 'node:test';
import assert from 'node:assert/strict';
import {createGachaService} from '../services/gachaService.js';
test('SSR home counter is read from the active season and per-user pity, not total rolls',async()=>{
 for(const [raw,expected] of [['57',57],['0',0],['80',80],['81',null],['invalid',null]]){
  const pool={execute:async(sql,args)=>{
   assert.ok(sql.includes('chronicles_weekly_pity'));assert.ok(sql.includes('$.SSR'));assert.deepEqual(args,['chronicles-2',17]);
   return [[{Key1:1,Key2:2,Key3:3,Key4:4,Key5:'0',Key6:'10',weekly_progress:raw}]];
  }};
  const gacha=createGachaService({pool});const result=await gacha.keys(17);
  assert.equal(result.weeklyProgress,expected);assert.equal(result.weeklyGuarantee,80);assert.equal(result.Key6,'10');
 }
});
