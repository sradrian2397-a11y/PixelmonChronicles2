import test from 'node:test';
import assert from 'node:assert/strict';
import {createGachaAdmin} from '../services/gachaAdmin.js';
const request={userId:'17',lineId:'3',action:'restore',reason:'Rechazo accidental'};
function setup({role='administrador',state='rejected',decision='rejected',delivered=0,attempt=null,level,receipts=false}={}){
 let row={id:3,state,delivered,snapshot:{claimRequired:true,claimDecision:decision,...(level?{weekly:{unlockLevel:level}}:{})},season_id:1,attempt},audit=[],sqls=[],save;
 const c={async beginTransaction(){save=structuredClone(row);},async commit(){},async rollback(){row=save;},release(){},async execute(sql,args){
  sqls.push(sql);
  if(sql.startsWith('SELECT rol'))return [[{rol:role}]];
  if(sql.startsWith('SELECT id FROM users'))return [[{id:17}]];
  if(sql.includes('FROM chronicles_shop_order_lines l JOIN'))return [args[0]==='17'&&args[1]==='3'?[row]:[]];
  if(sql.startsWith('SELECT attempt'))return [receipts?[{attempt:'a'}]:[]];
  if(sql.includes('FROM chronicles_seasons'))return [[15,25,40,60,80,100].map((max_level,i)=>({id:1,start_date:null,duration_days:90,week_number:i+1,max_level}))];
  if(sql.startsWith('UPDATE chronicles_shop_order_lines')){row.state=args[0];row.snapshot.claimDecision=args[1];return [{affectedRows:1}];}
  if(sql.startsWith('INSERT INTO chronicles_gacha_admin_audit')){audit.push(args);return [{}];}
  throw Error(sql);
 }};
 return {service:createGachaAdmin({getConnection:async()=>c,execute:c.execute}),get:()=>row,audit,sqls};
}
test('admin can restore rejected and then claim once with audit; no pity or wallet edits',async()=>{
 const x=setup();await x.service.change(1,request);assert.equal(x.get().state,'unclaimed');assert.equal(x.get().snapshot.claimDecision,'undecided');
 await x.service.change(1,{...request,action:'claim'});assert.equal(x.get().state,'pending');assert.equal(x.get().snapshot.claimDecision,'claimed');
 await assert.rejects(x.service.change(1,request),/ya está reclamado/);assert.equal(x.audit.length,2);
 // Claiming must preserve the prize owner's ID; the actor is recorded separately.
 assert.deepEqual(x.audit[1].slice(0,4),['3','17','1','claim']);
 assert.ok(!x.sqls.some(s=>/UPDATE.*chronicles_shop_orders/.test(s)));

 assert.ok(!x.sqls.some(s=>/UPDATE.*(coins|pity)|DELETE/.test(s)));
});
test('admin cannot duplicate deliveries, change other player or bypass reserved level',async()=>{
 for(const mode of [{state:'completed',delivered:1},{attempt:'a'},{receipts:true}]){
  const x=setup(mode);await assert.rejects(x.service.change(1,request),/entreg|intento/);assert.equal(x.audit.length,0);
 }
 const x=setup({level:36});await assert.rejects(x.service.change(1,{...request,action:'claim'}),/nivel permitido/);
 await x.service.change(1,request);assert.equal(x.get().state,'unclaimed');
 await assert.rejects(x.service.change(1,{...request,userId:'18'}),/no encontrado/);
 const non=setup({role:'usuario'});await assert.rejects(non.service.change(2,request),/denegado/);assert.equal(non.audit.length,0);
});
