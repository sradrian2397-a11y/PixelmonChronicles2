import test from 'node:test';
import assert from 'node:assert/strict';
import {buildWeeklyPools,emptyCounters,rollWeekly,publicRates,weeklyWeek,RARITIES,LIMITS,normalizeCounters,pickWeeklyPrize,WEIGHTS,rotationRates,weeklyLevelCaps} from '../services/weeklyRules.js';
import {createCartQuote} from '../services/cartQuote.js';
const prize={dex:1,species:'Bulbasaur',form:'base',formId:1,displayName:'Bulbasaur',sprite:'/a',shinySprite:'/b',baseRarity:'UC'};
const pools=Object.fromEntries(RARITIES.map(r=>[r,[prize]]));
const caps=[15,25,40,60,80,100];
const form=(dex,t1,t2,extra={})=>({id:dex,pokemon_id:dex,clave:'base',es_predeterminada:1,tipo1:t1,tipo2:t2,sprite:'pixelmon:pokemon/sample/sprite.png',sprite_shiny:'pixelmon:pokemon/sample/shiny/sprite.png',...extra});
test('prefer unlocked types, next cap, legendary and mythical available from week 1',()=>{
 const forms=[form(1,'GRASS','POISON'),form(2,'GRASS','POISON'),form(3,'GRASS','POISON'),form(149,'DRAGON','FLYING'),form(150,'PSYCHIC'),form(151,'PSYCHIC'),form(0,'GRASS')];
 const schedule=[{type_code:'GRASS',week_number:1},{type_code:'POISON',week_number:2},{type_code:'PSYCHIC',week_number:3},{type_code:'FLYING',week_number:5}];
 const w1=buildWeeklyPools(forms,schedule,1,caps);assert.deepEqual(w1.UC.map(x=>x.dex),[1]);assert.deepEqual(w1.R.map(x=>x.dex),[2]);assert.equal(w1.UR.length,0);assert.ok(w1.SSR.length>=4);assert.deepEqual(w1.SR.map(x=>x.dex),[150,151]);
 assert.ok(buildWeeklyPools(forms,schedule,2,caps).UR.some(p=>p.dex===3));
 assert.equal(buildWeeklyPools(forms,schedule,3,caps).SR.length,2);
 assert.deepEqual(buildWeeklyPools(forms,schedule,5,caps).S.map(x=>x.dex),[149]);
 assert.equal(buildWeeklyPools(forms,[{type_code:'PSYCHIC',week_number:5}],5,caps).SR.length,2);
});
test('independent counters, every 5/10/25/50/100/80 guaranteed with no random hits',()=>{
 let counters=emptyCounters(),wins=[];
 for(let i=1;i<=160;i++){const r=rollWeekly(pools,counters,1,()=>0);counters=r.counters;for(const p of r.rewards)if(p.guaranteed)wins.push([i,p.rarity,p.bonus]);}
 for(const [rarity,n] of Object.entries(LIMITS))assert.deepEqual(wins.filter(w=>w[1]===rarity).map(w=>w[0]),Array.from({length:Math.floor(160/n)},(_,i)=>(i+1)*n));
 assert.equal(wins.filter(w=>w[0]===80).length,3);
 assert.equal(wins.filter(w=>w[0]===80&&w[2]).length,2);
 assert.deepEqual(wins.filter(w=>w[1]==='SSR').map(w=>w[0]),[80,160]);
});
test('natural higher reward does not reset lower rarity; simultaneous guarantees all paid only once',()=>{
 const start={...emptyCounters(),UC:3,R:8,SSR:30};
 const a=rollWeekly(pools,start,1,n=>n===10000?9999:0);
 assert.equal(a.rewards[0].rarity,'SSR');assert.equal(a.counters.SSR,31);assert.equal(a.counters.UC,4);assert.equal(a.counters.R,9);
 const b=rollWeekly(pools,a.counters,1,()=>0);assert.deepEqual(b.rewards.map(x=>[x.rarity,x.bonus]),[['UC',false],['R',true]]);
});
test('unavailable rarities reach and hold the guarantee, normalize and release next available pull',()=>{
 const without={...pools,SR:[]};
 const a=rollWeekly(without,{...emptyCounters(),SR:99},10,()=>0);
 assert.equal(a.counters.SR,100);assert.ok(a.rewards.every(x=>x.rarity!=='SR'));
 assert.equal(publicRates(without,a.counters).find(x=>x.rarity==='SR').weight,0);
 const b=rollWeekly(pools,a.counters,1,()=>0);assert.ok(b.rewards.some(x=>x.rarity==='SR'&&x.guaranteed));
});
test('one and ten only, demo always week 1 and no pool rejected',()=>{
 assert.equal(weeklyWeek({status:'draft'}),1);assert.equal(weeklyWeek({status:'scheduled'}),1);assert.equal(weeklyWeek({status:'active',progression_week:5}),5);assert.equal(weeklyWeek({status:'finished'}),null);
 assert.throws(()=>rollWeekly(pools,emptyCounters(),2),/1 o 10/);
 assert.throws(()=>rollWeekly(Object.fromEntries(RARITIES.map(r=>[r,[]])),emptyCounters(),1),/No hay/);
 assert.equal(normalizeCounters({...emptyCounters(),R:10}).R,10);assert.throws(()=>normalizeCounters({...emptyCounters(),R:11}),/corrupto/);
 const r=rollWeekly(pools,emptyCounters(),10,()=>0);assert.equal(r.rewards.length,11);assert.equal(r.rewards.filter(x=>x.bonus).length,1);
});
test('weekly key in demo shop only, no discount, quote based on actual quantity',()=>{
 const product={id:1,code:'key-weekly',shop_code:'server',currency:'PC',price:2000,active:1,shop_active:1,unlock_week:1,delivery:'key',player_limit:null,name:'Llave Semanal'};
 const q=createCartQuote([{id:1,size:1,qty:10}],[product],{status:'scheduled'});
 assert.equal(q.totals.PC,20000);assert.deepEqual(q.lines[0].delivery,{type:'key',keyType:6,units:10});
 assert.throws(()=>createCartQuote([{id:1,size:10,qty:1}],[product],{status:'scheduled'}));
 assert.throws(()=>createCartQuote([{id:1,size:1,qty:1}],[{...product,code:'key-1'}],{status:'scheduled'}));
});

test('random SSR at 77 does not reset: exact guarantee at 80 and new cycle',()=>{
 let counters={...emptyCounters(),SSR:76};
 let r=rollWeekly(pools,counters,1,n=>n===10000?9999:0);
 assert.equal(r.rewards[0].rarity,'SSR');assert.equal(r.rewards[0].guaranteed,false);assert.equal(r.counters.SSR,77);
 r=rollWeekly(pools,r.counters,1,()=>0);assert.equal(r.counters.SSR,78);
 r=rollWeekly(pools,r.counters,1,()=>0);assert.equal(r.counters.SSR,79);
 r=rollWeekly(pools,r.counters,1,()=>0);assert.ok(r.rewards.some(p=>p.rarity==='SSR'&&p.guaranteed));assert.equal(r.counters.SSR,0);
 r=rollWeekly(pools,r.counters,1,()=>0);assert.equal(r.counters.SSR,1);
});
test('multi-pull across 80 preserves natural SSR and the guaranteed SSR',()=>{
 const r=rollWeekly(pools,{...emptyCounters(),SSR:76},10,n=>n===10000?9999:0);
 assert.ok(r.rewards.some(p=>p.rarity==='SSR'&&!p.guaranteed&&p.pull===1));
 assert.ok(r.rewards.some(p=>p.rarity==='SSR'&&p.guaranteed&&p.pull===4));
 assert.equal(r.counters.SSR,6);
});
test('Greninja and Dragapult never appear more than one progression tranche ahead',()=>{
 const forms=[form(656,'WATER'),form(657,'WATER'),form(658,'WATER','DARK'),form(885,'DRAGON','GHOST'),form(886,'DRAGON','GHOST'),form(887,'DRAGON','GHOST')];
 const schedule=[{type_code:'DARK',week_number:1},{type_code:'GHOST',week_number:1},{type_code:'WATER',week_number:1}];
 const w1=buildWeeklyPools(forms,schedule,1,caps);
 assert.ok(!w1.UR.some(x=>x.dex===658));assert.ok(!w1.S.some(x=>x.dex===887));
 assert.ok(w1.S.some(x=>x.dex===885));
 const greninja=buildWeeklyPools(forms,schedule,2,caps).UR.find(x=>x.dex===658);
 assert.equal(greninja.level,36);assert.equal(greninja.locked,true);
 assert.equal(buildWeeklyPools(forms,schedule,3,caps).UR.find(x=>x.dex===658).locked,false);
 const dragapult=buildWeeklyPools(forms,schedule,3,caps).S.find(x=>x.dex===887);
 assert.equal(dragapult.level,60);assert.equal(dragapult.locked,true);
 assert.equal(buildWeeklyPools(forms,schedule,4,caps).S.find(x=>x.dex===887).locked,false);
});
test('Paradox only after verified spawn level; no known natural spawn is excluded',()=>{
 const forms=[form(984,'GROUND','FIGHTING'),form(1009,'GROUND'),form(985,'GROUND')];
 const schedule=[{type_code:'GROUND',week_number:1}];
 assert.equal(buildWeeklyPools(forms,schedule,1,[54,60,70,80,90,100]).SSR.length,0);
 const p=buildWeeklyPools(forms,schedule,1,[55,60,70,80,90,100]);
 assert.deepEqual(p.UR.map(x=>x.dex),[984,985]);assert.equal(p.UC.length,0);assert.equal(p.SSR.length,2);
});
test('weekly medallion quote cannot exceed ten units',()=>{
 const product={id:1,code:'key-weekly',shop_code:'server',currency:'PC',price:2000,active:1,shop_active:1,unlock_week:1,delivery:'key',player_limit:null,name:'Medallón Onírico'};
 const quote=createCartQuote([{id:1,size:1,qty:10}],[product],{status:'scheduled'});
 assert.equal(quote.totals.PC,20000);assert.equal(quote.lines[0].delivery.units,10);
 assert.throws(()=>createCartQuote([{id:1,size:1,qty:11}],[product],{status:'scheduled'}));
});

test('non-level evolutions inherit only preceding explicit level requirements',async()=>{
 const {minimumEvolutionLevel}=await import('../services/weeklyRules.js');
 assert.equal(minimumEvolutionLevel(169,'base'),22);
 assert.equal(minimumEvolutionLevel(65,'base'),16);
 assert.equal(minimumEvolutionLevel(94,'base'),25);
 assert.equal(minimumEvolutionLevel(658,'base'),36);
 assert.equal(minimumEvolutionLevel(887,'base'),60);
});
test('Ultraentes hidden until private Ultraespacio gate, including shiny; earlier types enter on opening',async()=>{
 const {resolveAvailability}=await import('../services/pokedexUnlocks.js');
 const forms=[form(793,'ROCK','POISON'),form(794,'BUG','FIGHTING'),form(1,'GRASS','POISON')];
 const schedule=[{type_code:'POISON',week_number:1},{type_code:'GRASS',week_number:1},{type_code:'BUG',week_number:4}];
 for(const pool of [buildWeeklyPools(forms,schedule,1,caps,0),buildWeeklyPools(forms,schedule,1,caps,4)]){
  assert.ok(pool.SSR.every(x=>x.dex!==793&&x.dex!==794));
 }
 const opening=buildWeeklyPools(forms,schedule,4,caps,4);
 assert.ok(opening.SSR.some(x=>x.dex===793));assert.ok(opening.SSR.some(x=>x.dex===794));
 assert.ok(opening.UR.some(x=>x.dex===793&&x.group==='current'&&x.level===60));
 assert.ok(opening.UC.some(x=>x.dex===1&&x.group==='older'));
 assert.equal(resolveAvailability(forms,schedule,3,4).visiblePokemon.has('793'),false);
 assert.equal(resolveAvailability(forms,schedule,4,4).visiblePokemon.has('793'),true);
 assert.equal(resolveAvailability(forms,schedule,6,0).visiblePokemon.has('793'),false);
});
test('stone, location, trade, friendship, and other non-level gates inherit the actual family minimum',async()=>{
 const {minimumEvolutionLevel}=await import('../services/weeklyRules.js');
 for(const [dex,level] of [[134,5],[470,5],[212,5],[462,30],[62,25],[700,5],[466,30],[467,30],[475,20],[196,5]])assert.equal(minimumEvolutionLevel(dex,'base'),level);
});

test('rotation 60/30/10, reserve only when needed and weighted shiny base rarity',()=>{
 const prizes=[{dex:1,group:'previous',baseRarity:'C'},{dex:2,group:'current',baseRarity:'C'},{dex:3,group:'next',baseRarity:'C'},{dex:4,group:'older',baseRarity:'C'}, ...[5,6,7].map(dex=>({dex,group:'current',baseRarity:'C'}))];
 assert.deepEqual(Object.fromEntries(Object.entries(rotationRates(prizes)).map(([k,v])=>[k,v.percent])),{current:60,previous:30,older:0,next:10});
 const choose=n=>pickWeeklyPrize(prizes,'C',size=>size===300?n:0).dex;
 assert.equal(choose(179),2);assert.equal(choose(180),1);assert.equal(choose(269),1);assert.equal(choose(270),3);
 const reserve=[prizes[2],prizes[3]];
 assert.equal(rotationRates(reserve).older.percent,90);assert.equal(rotationRates(reserve).next.percent,10);
 assert.equal(pickWeeklyPrize(reserve,'C',n=>n===300?269:0).dex,4);
 assert.equal(rotationRates([prizes[1],prizes[2]]).current.percent,90);
 assert.equal(rotationRates([prizes[2]]).next.percent,100);
 assert.equal(rotationRates([prizes[1],prizes[0]]).current.percent+rotationRates([prizes[1],prizes[0]]).previous.percent,100);
 const shiny=[{dex:1,baseRarity:'C',group:'current'},{dex:150,baseRarity:'SR',group:'current'}];
 assert.equal(pickWeeklyPrize(shiny,'SSR',()=>0).dex,1);
 assert.equal(pickWeeklyPrize(shiny,'SSR',n=>n-1).dex,150);
 assert.equal(Object.values(WEIGHTS).reduce((a,b)=>a+b),10000);
});
test('all ten pseudolegendary lines in S, reserve if type gate empties S',()=>{
 const ids=[147,148,149,246,247,248,371,372,373,374,375,376,443,444,445,633,634,635,704,705,706,782,783,784,885,886,887,996,997,998];
 const forms=ids.map(d=>form(d,'DRAGON'));
 const schedule=[{type_code:'DRAGON',week_number:1}];
 const seen=new Set();
 for(let w=1;w<=6;w++){
  const p=buildWeeklyPools(forms,schedule,w,caps);
  for(const prize of p.S){seen.add(prize.dex);assert.ok(prize.unlockLevel<=caps[Math.min(w,5)]);}
  assert.ok(['C','UC','R','UR','SR'].every(r=>!p[r].length));
 }
 assert.deepEqual([...seen].sort((a,b)=>a-b),ids);
 assert.ok(buildWeeklyPools(forms,[{type_code:'DRAGON',week_number:2}],1,caps).S.length>0);
});
test('early pity reaches 100, saturates while legendary closed, next paid eligible pull pays and resets',()=>{
 const without={...pools,SR:[]};
 let counters=emptyCounters();
 for(let i=0;i<13;i++)counters=rollWeekly(without,counters,10,()=>0).counters;
 assert.equal(counters.SR,100);
 const rates=publicRates(without,counters).find(x=>x.rarity==='SR');
 assert.equal(rates.available,false);assert.equal(rates.progress,100);
 const result=rollWeekly(pools,counters,1,()=>0);
 assert.ok(result.rewards.some(r=>r.rarity==='SR'&&r.guaranteed));assert.equal(result.counters.SR,0);
 assert.throws(()=>weeklyLevelCaps({weeks:[{week_number:1,max_level:15}]}),/seis/);
});

test('sparse late tier retains older variety; shiny base odds do not become legendary at week 6',()=>{
 const old={dex:1,group:'older',baseRarity:'C'}, now={dex:635,group:'previous',baseRarity:'S'}, earlier={dex:149,group:'older',baseRarity:'S'};
 assert.equal(rotationRates([now,earlier]).older.percent,30);
 assert.equal(rotationRates([now,earlier]).previous.percent,70);
 const shiny=[old,{dex:150,group:'previous',baseRarity:'SR'}];
 assert.equal(pickWeeklyPrize(shiny,'SSR',()=>0).dex,1);
 assert.equal(pickWeeklyPrize(shiny,'SSR',n=>n-1).dex,150);
 const forms=[form(1,'GRASS'),form(150,'GRASS')];
 const late=buildWeeklyPools(forms,[{type_code:'GRASS',week_number:1}],6,caps);
 assert.equal(late.SSR.length,2);
 assert.ok(publicRates(late,emptyCounters()).find(r=>r.rarity==='SSR').rotation.older.percent>99);
});

test('all seven rarity bands are available from week 1 through 6 even with an empty type schedule',()=>{
 const forms=[form(10,'BUG'),form(1,'GRASS'),form(25,'ELECTRIC'),form(12,'BUG'),form(147,'DRAGON'),form(150,'PSYCHIC')];
 for(let w=1;w<=6;w++){
  const p=buildWeeklyPools(forms,[],w,caps,0);
  assert.ok(RARITIES.every(r=>p[r].length>0));
  assert.ok(publicRates(p,emptyCounters()).every(r=>r.available&&r.totalWeight===10000));
  assert.ok(RARITIES.every(r=>p[r].every(q=>q.level<=caps[Math.min(w,5)])));
 }
});
