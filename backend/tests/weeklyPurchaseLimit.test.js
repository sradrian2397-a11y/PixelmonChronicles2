import test from 'node:test';
import assert from 'node:assert/strict';
import {weeklyPurchaseWindow,medallionAllowance,assertMedallionAllowance,isMedallion} from '../services/weeklyPurchaseLimit.js';
const q=n=>({lines:[{delivery:{keyType:6},units:n}]});
test('Monday Madrid midnight and summer clock change reset the store cap',()=>{
 const before=weeklyPurchaseWindow(new Date('2027-03-28T21:59:59Z')),after=weeklyPurchaseWindow(new Date('2027-03-28T22:00:00Z'));
 assert.equal(before.resetDate,'2027-03-29');assert.equal(after.resetDate,'2027-04-05');
 assert.equal(before.end-before.start,167*3600);assert.equal(after.end-after.start,168*3600);assert.equal(before.end,after.start);
 const fall=weeklyPurchaseWindow(new Date('2027-10-30T12:00:00Z'));
 assert.equal(fall.end-fall.start,169*3600);
});
test('historical orders count, using calendar window, not remaining inventory or lifetime total',async()=>{
 const now=new Date('2026-12-14T10:57:00Z');let n=10;
 const db={async execute(sql,args){assert.match(sql,/SUM\(l.units\)/);assert.match(sql,/key-weekly/);assert.match(sql,/created_at>=FROM_UNIXTIME/);assert.equal(args[2],weeklyPurchaseWindow(now).start);return [[{n:String(n)}]];}};
 const get=()=>medallionAllowance(db,{userId:1,minecraftuuid:'test'},now);
 const a=await get();assert.equal(a.remaining,0);assert.throws(()=>assertMedallionAllowance(q(1),a),{status:409});
 n=9;const b=await get();assert.equal(b.remaining,1);assert.doesNotThrow(()=>assertMedallionAllowance(q(1),b));assert.throws(()=>assertMedallionAllowance(q(2),b),{status:409});
 n=0;const c=await get();assert.doesNotThrow(()=>assertMedallionAllowance(q(10),c));assert.throws(()=>assertMedallionAllowance(q(11),c),{status:409});
 assert.equal(isMedallion({code:'key-weekly',shop_code:'server',currency:'PC',delivery:'key'}),true);
 assert.equal(isMedallion({code:'key-1',shop_code:'server',currency:'PC',delivery:'key'}),false);
});
