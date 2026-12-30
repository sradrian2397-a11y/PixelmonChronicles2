import test from 'node:test';
import assert from 'node:assert/strict';
import {rewardAvailability,rewardDecisionOf,unlockLevelOf,deliveryAllowedSql} from '../services/gachaRewardState.js';
const weeks=[15,25,40,60,80,100].map((max_level,i)=>({week_number:i+1,max_level}));
test('a reserved Pokémon unlocks in the week matching its required level',()=>{
 const snapshot={weekly:{unlockLevel:36},claimRequired:true,claimDecision:'undecided'};
 const level=unlockLevelOf(JSON.stringify(snapshot));
 assert.deepEqual(rewardAvailability({status:'draft',weeks},level),{locked:true,unlockLevel:36,unlockWeek:3,maxLevel:15});
 assert.equal(rewardAvailability({status:'active',progression_week:2,weeks},level).locked,true);
 assert.equal(rewardAvailability({status:'active',progression_week:3,weeks},level).locked,false);
 assert.equal(rewardAvailability({status:'finished',weeks},level).locked,false);
 assert.throws(()=>rewardAvailability(null,level),/verificar/);
});
test('unknown legacy states are not explicit claims, old rejections remain visible',()=>{
 assert.equal(rewardDecisionOf({snapshot:{claimRequired:true},state:'pending',delivered:0}),null);
 assert.equal(rewardDecisionOf({snapshot:{claimRequired:true},state:'unclaimed',delivered:0}),'undecided');
 assert.equal(rewardDecisionOf({snapshot:{claimRequired:true},state:'rejected',delivered:0}),'rejected');
 assert.equal(rewardDecisionOf({snapshot:{claimRequired:true,claimDecision:'claimed'},state:'pending',delivered:0}),'claimed');
 assert.match(deliveryAllowedSql(), /claimDecision.*='claimed'/);
});
