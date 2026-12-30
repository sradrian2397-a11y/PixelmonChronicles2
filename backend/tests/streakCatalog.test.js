import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateReward, snapshot, personalWeek, rewardText } from '../services/streakCatalog.js';

const plan=JSON.parse(readFileSync(new URL('../data/economy-v11-5.json',import.meta.url),'utf8'));
// Verify the exact data that this version installs, not the historical SQL seed.
const rows=plan.daily.map(d=>({day:d.day,reward:d.after}));
test('90 recompensas consecutivas y válidas',()=>{
    assert.equal(rows.length,90);
    rows.forEach(({day,reward},i)=>{
        assert.equal(day,i+1);
        assert.deepEqual(validateReward(day,reward),reward);
        assert.ok(rewardText(reward).length>0);
        const s=snapshot(day,reward);
        assert.ok(s.items.every(i=>i.registry.startsWith('pixelmon:')));
        if (day>=43) assert.equal(personalWeek(day),6);
    });
});
test('respeta desbloqueos, cantidades y llaves',()=>{
    const r={pokedolares:300,items:[{code:'poke_ball',quantity:2}],keys:[0,0,0,0]};
    for(const bad of [{...r,pokedolares:-2},{...r,items:[{code:'mint_adamant',quantity:1}]},{...r,keys:[0,0,0,1]},{...r,items:[{code:'poke_ball',quantity:65}]},{...r,items:[{code:'__proto__',quantity:1}]}])
       assert.throws(()=>validateReward(1,bad));
    assert.deepEqual(validateReward(1,r),r);
});
test('la instantánea no admite comandos arbitrarios',()=>{
    const s=snapshot(1,{pokedolares:300,items:[{code:'poke_ball',quantity:2,registry:'bad',command:'/op'}],keys:[0,0,0,0]});
    assert.equal(s.items[0].registry,'pixelmon:poke_ball');
    assert.equal(s.items[0].command,undefined);
});
