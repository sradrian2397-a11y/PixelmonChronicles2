import test from 'node:test';
import assert from 'node:assert/strict';
import {createGachaClaims,validateDecision} from '../services/gachaClaims.js';
function setup({locked=false,ambiguous=false,claimOnly=false}={}){
 let rows=Array.from({length:10},(_,i)=>({id:i+1,state:'unclaimed',delivered:0,owner:'17',season_id:1,snapshot:{claimRequired:true,claimDecision:'undecided',...(claimOnly?{claimOnly:true}:{}),...(locked&&i===0?{weekly:{unlockLevel:36}}:{})}})),snapshot;
 if(ambiguous){rows[0].state='pending';delete rows[0].snapshot.claimDecision;}
 const calls=[];
 const c={async beginTransaction(){snapshot=structuredClone(rows);},async commit(){},async rollback(){rows=snapshot;},release(){},async execute(sql,args){
  calls.push(sql);
  if(sql.startsWith('SELECT id FROM users'))return [[{id:args[0]}]];
  if(sql.includes('FROM chronicles_seasons'))return [[15,25,40,60,80,100].map((max_level,i)=>({id:1,start_date:null,duration_days:90,week_number:i+1,max_level}))];
  if(sql.startsWith('SELECT')){
   assert.ok(sql.includes('FOR UPDATE'));assert.ok(sql.includes('o.user_id=?'));assert.ok(sql.includes('l.product_id=0'));assert.ok(sql.includes('claimRequired'));
   return [rows.filter(r=>r.owner===args[0]&&args.slice(1).includes(String(r.id)))];
  }
  assert.ok(sql.startsWith('UPDATE chronicles_shop_order_lines'));let n=0;
  for(const r of rows)if(args.slice(2).includes(String(r.id))&&r.state==='unclaimed'&&r.delivered===0){r.state=args[0];r.snapshot.claimDecision=args[1];n++;}
  return [{affectedRows:n}];
 }};
 return {decide:createGachaClaims({getConnection:async()=>c}),rows:()=>rows,calls};
}
test('10 pulls stay 10; reject 4, claim 6, repeat is safe and never mutates pity or wallet',async()=>{
 const x=setup(),reject={action:'reject',lineIds:['1','2','3','4']},claim={action:'claim',lineIds:['5','6','7','8','9','10']};
 assert.equal((await x.decide(17,reject)).changed,4);
 assert.equal((await x.decide(17,reject)).changed,0);
 assert.equal((await x.decide(17,claim)).changed,6);
 assert.equal((await x.decide(17,claim)).changed,0);
 assert.equal(x.rows().filter(r=>r.state==='rejected').length,4);
 assert.equal(x.rows().filter(r=>r.state==='pending').length,6);
 assert.equal(x.rows().length,10);
 assert.ok(x.calls.every(sql=>!/(UPDATE|DELETE).*chronicles_weekly_pity|UPDATE.*coins|DELETE.*chronicles_weekly_rolls/.test(sql)));
 await assert.rejects(x.decide(17,{action:'claim',lineIds:['1']}),/distinta/);
 await assert.rejects(x.decide(17,{action:'reject',lineIds:['7']}),/distinta/);
});
test('foreign rewards rejected, conflicting batch is atomic, invalid or duplicate IDs rejected',async()=>{
 const x=setup();
 await assert.rejects(x.decide(18,{action:'claim',lineIds:['1']}),/pertenece/);
 await x.decide(17,{action:'reject',lineIds:['2']});
 await assert.rejects(x.decide(17,{action:'claim',lineIds:['1','2']}),/distinta/);
 assert.equal(x.rows()[0].state,'unclaimed');
 assert.throws(()=>validateDecision({action:'claim',lineIds:['1','01']}),/duplicados/);
 assert.throws(()=>validateDecision({action:'reject',lineIds:['1 OR 1=1']}),/no válido/);
});

test('reserved evolution cannot be claimed even in a mixed selection, but may be rejected',async()=>{
 const x=setup({locked:true});
 await assert.rejects(x.decide(17,{action:'claim',lineIds:['2','1']}),/nivel 36/);
 assert.equal(x.rows()[1].state,'unclaimed');
 assert.equal((await x.decide(17,{action:'reject',lineIds:['1']})).changed,1);
});
test('ambiguous legacy pending reward is never assumed to have been claimed',async()=>{
 const x=setup({ambiguous:true});await assert.rejects(x.decide(17,{action:'claim',lineIds:['1']}),/distinta/);
 assert.equal(x.rows()[0].snapshot.claimDecision,undefined);
});

test('item batch can be collected once but may not be rejected',async()=>{
 const x=setup({claimOnly:true}),ids=Array.from({length:10},(_,i)=>String(i+1));
 await assert.rejects(x.decide(17,{action:'reject',lineIds:ids}),/no se pueden rechazar/);
 assert.ok(x.rows().every(r=>r.state==='unclaimed'));
 assert.equal((await x.decide(17,{action:'claim',lineIds:ids})).changed,10);
 assert.equal((await x.decide(17,{action:'claim',lineIds:ids})).changed,0);
 assert.ok(x.rows().every(r=>r.state==='pending'));
});
