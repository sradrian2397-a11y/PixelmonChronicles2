import test from 'node:test';
import assert from 'node:assert/strict';
import {getGachaHistory,normalizeHistoryQuery} from '../services/gachaHistory.js';
const date='2026-12-14 00:01:00';
const regular=(id,rareza='Comun')=>({line_id:String(id),batch_id:'00000000-0000-4000-8000-000000000001',key_type:1,item:JSON.stringify({name:'Poción',rareza,comando_mc:'private'}),created_at:date,cursor_date:date,state:'completed',units:3,delivered:3});
const weekly=(id,rarity='S')=>({line_id:String(id),batch_id:'00000000-0000-4000-8000-000000000002',week_number:1,pulls:10,result:JSON.stringify({total:'80',keys:'private',rewards:[{name:'Beldum',rarity:'C',pull:1,lineId:id-1},{name:'Dreepy',rarity,pull:10,lineId:id,guaranteed:true,bonus:true}]}),created_at:date,cursor_date:date,state:'pending',units:1,delivered:0});
function fake(a,b){
 const calls=[];
 return {calls,pool:{async execute(sql,args){calls.push({sql,args});assert.deepEqual(args.slice(0,2),['17','17']);const rows=sql.includes('FROM chronicles_gacha_rolls')?a:b;return [sql.includes('COUNT(*)')?[{total:rows.length}]:rows];}}};
}
test('exact rarity matches and exposes one reward not the whole batch',async()=>{
 const x=fake([],[weekly(9)]);
 const r=await getGachaHistory(x.pool,17,{type:'weekly',rarity:'S'});
 assert.equal(r.entries.length,1);assert.equal(r.entries[0].name,'Dreepy');assert.equal(r.entries[0].pullNumber,'80');assert.equal(r.entries[0].bonus,true);
 assert.ok(x.calls[0].sql.includes("JSON_EXTRACT(l.snapshot,'$.weekly.rarity')"));assert.deepEqual(x.calls[0].args,['17','17','S']);
 assert.ok(!JSON.stringify(r).includes('Beldum'));assert.ok(!JSON.stringify(r).includes('private'));
});
test('one row per prize, merged with legacy rows by globally ordered line ID, pagination stable',async()=>{
 const x=fake(Array.from({length:21},(_,i)=>regular(42-i)),Array.from({length:21},(_,i)=>weekly(21-i)));
 const r=await getGachaHistory(x.pool,17,{});assert.equal(r.entries.length,20);
 assert.equal(r.entries[0].id,'42');assert.equal(r.entries[19].id,'23');
 assert.deepEqual(normalizeHistoryQuery({before:r.nextCursor}).cursor,[date,'23']);
 assert.equal(r.total,42);assert.equal(x.calls.filter(c=>c.sql.includes('LIMIT 21')).length,2);
 const y=fake([regular(22)],[weekly(21)]);const b=await getGachaHistory(y.pool,17,{before:r.nextCursor});
 assert.deepEqual(b.entries.map(r=>r.id),['22','21']);assert.deepEqual(y.calls.find(c=>c.sql.includes('LIMIT 21')).args,['17','17',date,date,'23']);
});
test('legacy mapping, invalid filters and cursor rejected',async()=>{
 const x=fake([regular(1,'Muy Rara')],[]);const r=await getGachaHistory(x.pool,17,{type:'1',rarity:'UR'});
 assert.equal(r.entries[0].rarity,'UR');assert.equal(r.entries[0].units,3);assert.deepEqual(x.calls[0].args,['17','17',1,'Muy Rara']);
 await assert.rejects(getGachaHistory(x.pool,17,{type:"1' OR 1=1"}),/Filtro/);
 await assert.rejects(getGachaHistory(x.pool,17,{before:'not-a-cursor'}),/Paginación/);
});

test('explicit decisions, not delivery state, determine claimed label',async()=>{
 const x=fake([],[{...weekly(9),snapshot:{claimRequired:true},state:'pending'},{...weekly(8),snapshot:{claimRequired:true,claimDecision:'claimed'},state:'pending'},{...weekly(7),snapshot:{claimRequired:true,claimDecision:'undecided'},state:'unclaimed'}]);
 const r=await getGachaHistory(x.pool,17,{type:'weekly'});
 assert.deepEqual(r.entries.map(e=>e.decision),[null,'claimed','undecided']);
});
test('a prize from week one remains visible and uses corrected snapshot level under later weekly cap',async()=>{
 const prize={...weekly(9),season_id:1,state:'unclaimed',snapshot:{claimRequired:true,claimDecision:'undecided',pokemon:{level:22},weekly:{unlockLevel:22}}};
 const start=new Date();start.setUTCDate(start.getUTCDate()-14);
 const pool={async execute(sql){
  if(sql.includes('FROM chronicles_seasons'))return [[15,25,40,60,80,100].map((max_level,i)=>({id:1,start_date:start.toISOString().slice(0,10),duration_days:90,week_number:i+1,max_level}))];
  if(sql.includes('COUNT(*)'))return [[{total:1}]];
  return [[prize]];
 }};
 const r=await getGachaHistory(pool,17,{type:'weekly',claimable:'1'});assert.equal(r.entries.length,1);assert.equal(r.entries[0].week,1);assert.equal(r.entries[0].level,22);assert.equal(r.entries[0].locked,false);
});

test('object history uses each batch line prize rather than duplicating the first',async()=>{
 const x=fake([{...regular(2),state:'unclaimed',snapshot:{claimRequired:true,claimOnly:true,claimDecision:'undecided',gacha:{item:{name:'Ultra Ball',rareza:'Rara'},pull:2,count:10}}}],[]);
 const r=await getGachaHistory(x.pool,17,{type:'1',rarity:'R'});
 assert.equal(r.entries[0].name,'Ultra Ball');assert.equal(r.entries[0].rarity,'R');assert.equal(r.entries[0].pull,2);assert.equal(r.entries[0].pulls,10);assert.equal(r.entries[0].claimOnly,true);
 assert.match(x.calls[0].sql,/gacha.item.rareza/);
});
