import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FOLDERS,planOrganization} from '../services/imageIdentity.js';
import {buildSeed,seedStats} from '../services/gachaChamberSeed.js';
import {CHAMBER_RARITIES,chamberDistribution,describeItems,itemIdentity,shopFloors,normalizeRates,planChamberRoll,validateChamberPrize} from '../services/gachaChambers.js';
import {createGachaService} from '../services/gachaService.js';
import {calendarWeek} from '../services/weeklyGacha.js';
import {localDate,seasonState} from '../services/seasonCalendar.js';

const read=name=>JSON.parse(readFileSync(new URL('../data/'+name,import.meta.url),'utf8'));
const catalog=read('chamber-catalog-v7.json'),artwork=read('shop-artwork-source.json');
const files=new Map();
const add=(category,name)=>{const path='/img/'+FOLDERS[category]+'/'+name;files.set(path,{category,name,path});};
for(const name of artwork.files)add('tiendas',name);
for(const p of catalog.prizes)if(p.legacyImage?.startsWith('/img/pokemon/'))add('pokemon',p.legacyImage.split('/').pop());
const products=catalog.prizes.map(p=>({registry_id:p.registry_id,components:p.components,name:p.name,image:p.legacyImage,unlock_week:p.unlock_week}));
const plan=planOrganization([...files.values()],products),aliases={};
for(const p of plan){
 const folder=Object.keys(FOLDERS).find(k=>p.target.startsWith('/img/'+FOLDERS[k]+'/'));
 add(folder,p.target.split('/').pop());for(const ref of p.members)if(ref!==p.target)aliases[ref]=p.target;
}
const seeded=buildSeed(catalog,[...files.values()],products,aliases);
const entries=describeItems(seeded.prizes,seeded.floors,4);
const ratesFor=k=>seeded.rates.filter(r=>r.key_type===k);
const itemsFor=k=>entries.filter(r=>r.key_type===k);

test('all catalog prizes have allowlisted delivery and an active image in the V6 inventory simulation',()=>{
 assert.equal(seeded.missing.length,0);
 assert.equal(seeded.prizes.length,231);
 assert.deepEqual([1,2,3,4].map(k=>itemsFor(k).length),[51,40,72,68]);
 for(const item of seeded.prizes){
  assert.ok(!aliases[item.imagen]);assert.ok(files.has(item.imagen));
  assert.doesNotThrow(()=>validateChamberPrize({...item,id:null,enabled:true}));
 }
 assert.equal(new Set(catalog.prizes.map(p=>p.code)).size,231);
});
test('all four independent chambers have five available rarities for each progression week and exact normalized odds',()=>{
 for(const key of [1,2,3,4]){
  for(let week=1;week<=6;week++){
   const d=chamberDistribution(itemsFor(key),ratesFor(key),week);
   assert.ok(d.rarities.every(r=>r.probabilidad>0));
   assert.equal(d.rarities.reduce((a,b)=>a+b.probabilidad,0),10000);
   assert.ok(Math.abs([...d.odds.values()].reduce((a,b)=>a+b,0)-1)<1e-10);
   assert.ok(d.eligible.every(p=>p.key_type===key&&p.effectiveWeek<=week));
   for(const p of itemsFor(key).filter(p=>p.effectiveWeek>week||!p.enabled))assert.equal(d.odds.has(String(p.id)),false);
   // Select each rarity at its midpoint, then the first weighted prize.
   let start=0;
   for(const r of d.rarities){
    let n=0;const r0=(start+r.probabilidad/2)/10000;
    const rolled=planChamberRoll(itemsFor(key),ratesFor(key),week,()=>n++===0?r0:0);
    assert.equal(rolled.item.rareza,r.rareza);
    assert.ok(d.eligible.some(p=>p.id===rolled.item.id));
    assert.deepEqual(rolled.item,rolled.roulette[45]);
    assert.ok(rolled.delivery.units>0);
    assert.ok(!Object.hasOwn(rolled.item,'comando_mc'));
    start+=r.probabilidad;
   }
  }
 }
});
test('when higher groups are locked, weight goes down only; no common pool fails closed',()=>{
 const group=itemsFor(1).map(p=>({...p,enabled:p.rareza==='Comun'||p.rareza==='Poco Comun'}));
 const d=chamberDistribution(group,ratesFor(1),1);
 assert.equal(d.rarities[0].probabilidad,5800);assert.equal(d.rarities[1].probabilidad,4200);
 assert.ok(d.rarities.slice(2).every(r=>r.probabilidad===0));
 assert.throws(()=>chamberDistribution(group.filter(p=>p.rareza!=='Comun'),ratesFor(1),1),{status:409});
 assert.throws(()=>normalizeRates(ratesFor(1).slice(1)),{status:409});
});
test('exact living shop variant floors and Ultraespacio are enforced; closed gate never appears',()=>{
 const normal=products.find(p=>p.components['pixelmon:poke_ball']==='poke_ball');
 const great={...normal,components:{'pixelmon:poke_ball':'great_ball'},unlock_week:5};
 const later={...great,unlock_week:6};
 const floor=shopFloors([normal,great,later]);
 assert.equal(floor.get(itemIdentity(normal)),normal.unlock_week);
 assert.equal(floor.get(itemIdentity(great)),6);
 const closed=describeItems(seeded.prizes,floor,0).filter(p=>p.key_type===2);
 assert.ok(closed.filter(p=>p.needsUltra).every(p=>p.effectiveWeek===7));
 assert.ok(!chamberDistribution(closed,ratesFor(2),6).eligible.some(p=>p.needsUltra));
 const open=describeItems(seeded.prizes,floor,4).filter(p=>p.key_type===2);
 assert.ok(open.filter(p=>p.needsUltra).every(p=>p.effectiveWeek>=4));
 assert.ok(!chamberDistribution(open,ratesFor(2),3).eligible.some(p=>p.needsUltra));
 assert.ok(chamberDistribution(open,ratesFor(2),4).eligible.some(p=>p.needsUltra));
});
test('Master Ball is Mythic and not before week 6, ability patch and gold cap stay in the Master chamber',()=>{
 const premium=seeded.prizes.filter(p=>['pixelmon:master_ball','pixelmon:ability_patch','pixelmon:gold_bottle_cap'].includes(p.identity));
 assert.equal(premium.length,3);assert.ok(premium.every(p=>p.key_type===4&&p.rareza==='Mitica'&&p.unlock_week===6));
 assert.ok(!chamberDistribution(itemsFor(4),ratesFor(4),5).eligible.some(p=>premium.some(q=>q.id===p.id)));
});
test('invalid chamber ids, commands and wrong status are rejected',()=>{
 const p={...seeded.prizes[0],id:null,enabled:true};
 for(const body of [{...p,key_type:5},{...p,key_type:true},{...p,unlock_week:7},{...p,enabled:1},{...p,comando_mc:'op %player%'},{...p,peso:-1}])
  assert.throws(()=>validateChamberPrize(body));
 const items=itemsFor(1).map((p,i)=>i===0?{...p,invalid:'Entrega no verificada'}:p);
 assert.throws(()=>chamberDistribution(items,ratesFor(1),6),{status:409});
});
test('Monday midnight in Madrid and daylight-saving transition advance the real season calendar, cap progression at week six',()=>{
 // Example Gregorian Monday beginning before the spring change to summer time.
 const season={code:'chronicles-2',name:'Chronicles 2',start_date:'2027-03-22',duration_days:90};
 const weeks=[1,2,3,4,5,6].map(w=>({week_number:w,max_level:w*10}));
 const state=iso=>seasonState(season,weeks,localDate(new Date(iso)));
 assert.equal(state('2027-03-21T22:59:59Z').status,'scheduled');
 assert.equal(state('2027-03-21T23:00:00Z').week,1);
 assert.equal(state('2027-03-28T21:59:59Z').week,1);
 assert.equal(state('2027-03-28T22:00:00Z').week,2);
 assert.equal(state('2027-03-28T22:00:00Z').max_level,20);
 const s=state('2027-05-02T22:00:00Z');
 assert.equal(s.week,7);assert.equal(s.progression_week,6);assert.equal(s.max_level,60);
 assert.equal(calendarWeek(s,s.progression_week),7);assert.equal(calendarWeek({status:'draft'},1),1);assert.equal(calendarWeek({status:'finished'},null),null);
 assert.equal(seasonState(season,weeks,'2027-06-19').week,13);
 assert.equal(seasonState(season,weeks,'2027-06-20').status,'finished');
});
test('seed with missing images reports them rather than guessing',()=>{
 const result=buildSeed(catalog,[],products,{});
 assert.equal(result.prizes.length,0);assert.equal(result.missing.length,231);
});
test('every configured key week works and priced reward value is increasing (no assumption that PD equals PC)',()=>{
 const stats=seedStats(seeded,{1:1,2:2,3:3,4:4},4);
 const values=stats.map(s=>s.weeks.at(-1).expectedPD);
 assert.ok(values.every((v,i)=>i===0||v>values[i-1]));
});
const user={id:1,discordid:'123456789012345678',minecraftuuid:'277d9b3a-9104-4f33-8a04-3aa09eeca288',minecraftuser:'Tester'};
const requestId='c67bf57f-6a67-4fac-ae14-c4d4ccda4652';
function fake({key=1,week=6,blocked=false,invalid=false,replay=null,status='active',role='administrador',storedState='unclaimed',balance=1}={}){
 let committed=false,rolledBack=false,inserted=0;
 const log=[],prizeRows=seeded.prizes.filter(p=>p.key_type===key).map((p,i)=>({...p,id:i+100,...(invalid&&i===0?{comando_mc:'op %player%'}:{})}));
 const c={beginTransaction:async()=>{},commit:async()=>{committed=true;},rollback:async()=>{rolledBack=true;},release:()=>{},
 execute:async(sql,args)=>{
  log.push([sql,args]);
  if(sql.startsWith('SELECT id,discordid'))return [[{...user,rol:role}]];
  if(sql.includes('FROM chronicles_gacha_rolls WHERE'))return [replay?[replay]:[]];
  if(sql.includes('FROM chronicles_verified_links'))return [[{minecraft_uuid:user.minecraftuuid,minecraft_name:user.minecraftuser}]];
  if(sql.includes('FROM users WHERE discordid'))return [[{id:1}]];
  if(sql.startsWith('SELECT CAST'))return [[{n:String(balance)}]];
  if(sql.startsWith('SELECT id FROM coins'))return [[{id:user.discordid}]];
  if(sql.includes('FROM chronicles_pokedex_type_weeks'))return [[{type_code:'GRASS',week_number:1}]];
  if(sql.includes('FROM pdx_pokemon_forms'))return [[{id:1,pokemon_id:1,clave:'base',es_predeterminada:1,tipo1:'GRASS',tipo2:'POISON'}]];
  if(sql.includes('chronicles_shop_products p JOIN chronicles_shops'))return [[{unlock_week:blocked?6:1,active:1,shop_active:1}]];
  if(sql.includes('SELECT registry_id,components,unlock_week FROM chronicles_shop_products'))return [products];
  if(sql.includes('FROM chronicles_gacha_chamber_rates')){assert.deepEqual(args,[key]);return [ratesFor(key)];}
  if(sql.includes('FROM gacha_items')){assert.match(sql,/WHERE key_type=\? AND enabled=1/);assert.deepEqual(args,[key]);return [prizeRows];}
  if(sql.includes('SELECT ultraspace_week'))return [[{ultraspace_week:4}]];
  if(sql.startsWith('SELECT state FROM chronicles_shop_order_lines'))return [Array.from({length:inserted},()=>({state:storedState}))];
  if(sql.startsWith('INSERT INTO chronicles_shop_order_lines'))return [{affectedRows:1,insertId:++inserted}];
  if(sql.startsWith('INSERT')||sql.startsWith('UPDATE'))return [{affectedRows:1}];
  throw Error('Unexpected SQL '+sql);
 }};
 const pool={execute:async(sql,args)=>sql.includes('information_schema.COLUMNS')?[[{COLUMN_TYPE:"enum('unclaimed','rejected')"}]]:[args.map(TABLE_NAME=>({TABLE_NAME,ENGINE:'InnoDB'}))],getConnection:async()=>c};
 return {service:createGachaService({pool,getSeason:async()=>({id:1,state:{status,progression_week:week}}),random:()=>0,bridgeEnabled:()=>true}),log,prizeRows,get committed(){return committed},get rolledBack(){return rolledBack}};
}
test('real service queries only the selected chamber and commits the snapshot before debiting its own key',async()=>{
 for(const key of [1,2,3,4]){
  const f=fake({key});const result=await f.service.roll(1,{requestId,keyType:key});
  assert.ok(f.prizeRows.some(p=>p.id===result.item.id&&p.name===result.item.name));
  const order=f.log.findIndex(([s])=>s.startsWith('INSERT INTO chronicles_gacha_rolls'));
  const debit=f.log.findIndex(([s])=>s.startsWith('UPDATE coins SET Key'+key+'='));
  assert.ok(order>=0&&debit>order&&f.committed&&!f.rolledBack);
  const line=f.log.find(([sql])=>sql.startsWith('INSERT INTO chronicles_shop_order_lines'))[1];
  assert.equal(line.at(-1),'unclaimed');assert.equal(JSON.parse(line.at(-2)).claimRequired,true);assert.equal(JSON.parse(line.at(-2)).claimOnly,true);
 }
});
test('invalid or blocked chamber cannot consume a key; stored roll replay remains untouched',async()=>{
 for(const params of [{key:1,invalid:true},{key:2,blocked:true,week:2}]){
  const f=fake(params);await assert.rejects(f.service.roll(1,{requestId,keyType:params.key}),{status:409});
  assert.ok(f.rolledBack&&!f.log.some(([s])=>s.startsWith('UPDATE coins')));
 }
 const f=fake({key:1,replay:{id:requestId,user_id:'1',key_type:1,item:JSON.stringify({name:'old prize'}),roulette:'[]'}});
 assert.equal((await f.service.roll(1,{requestId,keyType:1})).item.name,'old prize');
 assert.ok(!f.log.some(([s])=>s.startsWith('UPDATE coins')));
});

test('admin test mode is explicit, limited to draft, and retains exact chamber gates and debit',async()=>{
 const previous=process.env.CHRONICLES_ADMIN_REWARD_TESTS;
 process.env.CHRONICLES_ADMIN_REWARD_TESTS='1';
 try{
  const valid=fake({status:'draft',key:2});const r=await valid.service.roll(1,{requestId,keyType:2,testWeek:6});
  assert.equal(r.item.testWeek,6);assert.ok(valid.committed&&valid.log.some(([s])=>s.startsWith('UPDATE coins SET Key2=')));
  for(const params of [{status:'draft',role:'usuario'},{status:'active'},{status:'draft',blocked:true}]){
   const f=fake(params);await assert.rejects(f.service.roll(1,{requestId,keyType:1,testWeek:1}));
   assert.ok(f.rolledBack&&!f.log.some(([s])=>s.startsWith('UPDATE coins')));
  }
  const f=fake({status:'draft'});await assert.rejects(f.service.roll(1,{requestId,keyType:1}));assert.ok(f.rolledBack);
  process.env.CHRONICLES_ADMIN_REWARD_TESTS='0';
  const off=fake({status:'draft'});await assert.rejects(off.service.roll(1,{requestId,keyType:1,testWeek:6}),{status:403});
 }finally{if(previous===undefined)delete process.env.CHRONICLES_ADMIN_REWARD_TESTS;else process.env.CHRONICLES_ADMIN_REWARD_TESTS=previous;}
});
test('a roll whose rewards were not securely reserved cannot debit a key',async()=>{
 const f=fake({storedState:'pending'});await assert.rejects(f.service.roll(1,{requestId,keyType:1}),{status:409});assert.ok(f.rolledBack&&!f.log.some(([s])=>s.startsWith('UPDATE coins')));
});

test('ten keys make ten independent immutable reward lines; not delivered before collection',async()=>{
 const f=fake({key:3,balance:10});
 const r=await f.service.roll(1,{requestId,keyType:3,count:10});
 assert.equal(r.count,10);assert.equal(r.rewards.length,10);
 assert.equal(new Set(r.rewards.map(x=>x.lineId)).size,10);
 const lines=f.log.filter(([sql])=>sql.startsWith('INSERT INTO chronicles_shop_order_lines'));
 assert.equal(lines.length,10);
 for(let i=0;i<10;i++){const a=lines[i][1],snap=JSON.parse(a.at(-2));assert.equal(a.at(-1),'unclaimed');assert.equal(snap.claimOnly,true);assert.equal(snap.gacha.pull,i+1);assert.equal(snap.gacha.count,10);}
 const debit=f.log.find(([sql])=>sql.startsWith('UPDATE coins SET Key3='));assert.deepEqual(debit[1],[10,user.discordid,10]);
 const replay=fake({key:3,replay:{id:requestId,user_id:'1',key_type:3,item:JSON.stringify(r.item),roulette:'[]'}});
 assert.deepEqual((await replay.service.roll(1,{requestId,keyType:3,count:10})).rewards,r.rewards);
 await assert.rejects(replay.service.roll(1,{requestId,keyType:3,count:1}),{status:409});
 const poor=fake({key:3,balance:9});await assert.rejects(poor.service.roll(1,{requestId,keyType:3,count:10}),{status:409});
 assert.ok(!poor.log.some(([s])=>s.startsWith('INSERT')||s.startsWith('UPDATE coins')));
});

test('Owned Variocolor ticket works in active week 1 even if sale is locked; preparation and zero tickets refuse',async()=>{
 const f=fake({key:5,week:1,blocked:true,balance:1});
 const r=await f.service.roll(1,{requestId,keyType:5});
 assert.equal(r.keyType,5);assert.equal(r.rewards.length,1);assert.ok(f.committed);
 assert.ok(!f.log.some(([sql])=>sql.includes('chronicles_shop_products p JOIN chronicles_shops')));
 assert.ok(f.log.some(([sql])=>sql.startsWith('UPDATE chronicles_shiny_tickets')));
 for(const params of [{key:5,status:'draft',week:1,balance:1},{key:5,week:1,balance:0}]){
  const g=fake(params);await assert.rejects(g.service.roll(1,{requestId,keyType:5}),{status:409});
  assert.ok(g.rolledBack&&!g.log.some(([sql])=>sql.startsWith('UPDATE chronicles_shiny_tickets')));
 }
});
