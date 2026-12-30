import {readFileSync} from 'node:fs';
import {randomInt} from 'node:crypto';
import {readUltraWeek} from './ultraSpace.js';
import {resolveAvailability,TYPE_CODES} from './pokedexUnlocks.js';

export const RARITIES=Object.freeze(['C','UC','R','UR','S','SR','SSR']);
export const LIMITS=Object.freeze({UC:5,R:10,UR:25,S:50,SR:100,SSR:80});
export const WEIGHTS=Object.freeze({C:6410,UC:2300,R:900,UR:300,S:70,SR:10,SSR:10});
const pseudoLine=new Set([147,148,149,246,247,248,371,372,373,374,375,376,443,444,445,633,634,635,704,705,706,782,783,784,885,886,887,996,997,998]);
export const ROTATION_WEIGHTS=Object.freeze({current:60,previous:30,next:10});
const meta=JSON.parse(readFileSync(new URL('../data/weekly-pokemon.json',import.meta.url),'utf8'));
const catalog=new Map(meta.flatMap(p=>p.forms.map(f=>[p.dex+'|'+f.form,{...f,dex:p.dex,species:p.species,paradox:p.paradox,ultrabeast:p.ultrabeast,spawnMin:p.spawnMin}])));
export const emptyCounters=()=>Object.fromEntries(Object.keys(LIMITS).map(r=>[r,0]));
export function weeklyWeek(state){
 if(['draft','scheduled'].includes(state.status))return 1;
 if(state.status==='active'&&Number.isInteger(state.progression_week)&&state.progression_week>=1&&state.progression_week<=6)return state.progression_week;
 return null;
}
const isShinyPath=p=>typeof p==='string'&&/^pixelmon:pokemon\/[a-zA-Z0-9_./-]+\/sprite\.(png|webp)$/.test(p)&&!p.includes('..');
function sprite(p){return isShinyPath(p)?p.replace('pixelmon:','/img/pokedex/').replace(/\.png$/,'.webp'):null;}
export function weeklyLevelCap(state,week){
 const cap=Number(state.weeks?.find(w=>Number(w.week_number)===week)?.max_level??state.max_level);
 if(!Number.isInteger(cap)||cap<1||cap>100)throw Error('Nivel máximo semanal no configurado.');
 return cap;
}
const keyOf=m=>m.dex+'|'+m.form;
const parents=m=>(m.parents||[]).map(edge=>({meta:catalog.get(edge.dex+'|'+edge.form),level:edge.level})).filter(e=>e.meta);
const minimumCache=new Map();
function required(m,seen=new Set()){
 const key=keyOf(m);
 if(seen.has(key))return Infinity;
 if(minimumCache.has(key))return minimumCache.get(key);
 const edges=parents(m),path=new Set([...seen,key]);
 const level=edges.length?Math.min(...edges.map(e=>Math.max(e.level,required(e.meta,path)))):m.stage>1?Infinity:1;
 if(Number.isFinite(level))minimumCache.set(key,level);
 return level;
}
export function minimumEvolutionLevel(dex,form){const m=catalog.get(dex+'|'+form);return m?Math.max(5,required(m),m.paradox?(m.spawnMin??Infinity):m.ultrabeast?(m.spawnMin??(m.dex===804?40:Infinity)):1):Infinity;}
export function weeklyLevelCaps(state){
 const caps=Array.from({length:6},(_,i)=>Number(state.weeks?.find(w=>Number(w.week_number)===i+1)?.max_level));
 if(!validCaps(caps))throw Error('Configura los seis límites de nivel en orden ascendente.');
 return caps;
}
const validCaps=caps=>Array.isArray(caps)&&caps.length===6&&caps.every((n,i)=>Number.isInteger(n)&&n>=1&&n<=100&&(i===0||n>=caps[i-1]));
function rawRarity(m){return (m.paradox||m.ultrabeast)?'UR':pseudoLine.has(m.dex)?'S':m.rarity;}
function groupFor(unlockWeek,week){return unlockWeek===week?'current':unlockWeek===week-1?'previous':unlockWeek===week+1?'next':'older';}
const groupRank={current:3,previous:2,older:1,next:0};
// Keep earlier Pokémon as a reserve if fewer than five immediate species exist.
// Apply independently to each base rarity, including shiny.
export function rotationCandidates(items){
 const near=items.filter(p=>p.group==='current'||p.group==='previous').length;
 return near>=5?items.filter(p=>p.group!=='older'):items;
}
function eligiblePools(forms,schedule,week,caps,ultraWeek=0){
 const result=Object.fromEntries(RARITIES.map(r=>[r,[]]));
 if(!Number.isInteger(week)||week<1||week>6||!validCaps(caps))return result;
 const cap=caps[week-1],nextCap=caps[Math.min(5,week)];
 // Prefer currently available types; the separate rarity reserve may relax only the type gate.
 const visibility=resolveAvailability(forms,schedule.filter(w=>Number(w.week_number)<=week),week,ultraWeek);
 const selected=new Map();
 for(const f of forms){
  if(!visibility.visibleForms.has(String(f.id)))continue;
  const m=catalog.get(f.pokemon_id+'|'+f.clave);
  if(!m||(m.paradox&&(!Number.isInteger(m.spawnMin)||m.spawnMin>cap)))continue;
  const unlockLevel=minimumEvolutionLevel(m.dex,m.form);
  if(!Number.isFinite(unlockLevel)||unlockLevel>nextCap||!sprite(f.sprite))continue;
  const levelWeek=caps.findIndex(c=>unlockLevel<=c)+1;
  if(!levelWeek)continue;
  // A low-level species first made accessible this week counts as current,
  // not as old. The dimensional gate cannot be bypassed.
  const unlockWeek=Math.max(levelWeek,visibility.formWeeks.get(String(f.id)));
  if(unlockWeek>Math.min(6,week+1))continue;
  const group=groupFor(unlockWeek,week),pid=String(f.pokemon_id),current=selected.get(pid);
  // One form per species. Never pick a future-locked alternate over a usable form.
  if(!current||groupRank[group]>groupRank[current.group]||(group===current.group&&Number(f.es_predeterminada)>Number(current.f.es_predeterminada)))selected.set(pid,{f,m,unlockLevel,unlockWeek,group});
 }
 for(const {f,m,unlockLevel,unlockWeek,group} of selected.values()){
  const rarity=rawRarity(m);
  const normal={dex:m.dex,species:m.species,form:f.clave,formId:Number(f.id),name:f.nombre_espanol||m.species,
    displayName:(f.nombre_pokemon||m.species)+(Number(f.es_predeterminada)?'':' · '+(f.nombre_espanol||f.clave)),
    sprite:sprite(f.sprite),shinySprite:sprite(f.sprite_shiny),level:unlockLevel,baseRarity:rarity,
    unlockLevel,unlockWeek,group,locked:unlockLevel>cap};
  result[rarity].push(normal);
  if(normal.shinySprite)result.SSR.push(normal);
 }
 for(const r of RARITIES.filter(r=>r!=='SSR'))result[r]=rotationCandidates(result[r]);
 result.SSR=RARITIES.filter(r=>r!=='SSR').flatMap(r=>rotationCandidates(result.SSR.filter(p=>p.baseRarity===r)));
 return result;
}
// Keep all rarity bands playable throughout the season. Normally use unlocked
// types; if that empties a band, allow gacha-only species from any type within
// the same level window. This does not alter the Pokédex or Ultraespacio.
export function buildWeeklyPools(forms,schedule,week,caps,ultraWeek=0){
 const pools=eligiblePools(forms,schedule,week,caps,ultraWeek);
 if(!RARITIES.some(r=>!pools[r].length))return pools;
 const reserve=eligiblePools(forms,TYPE_CODES.map(type_code=>({type_code,week_number:1})),week,caps,ultraWeek);
 for(const r of RARITIES.filter(r=>r!=='SSR')){
  if(!pools[r].length&&reserve[r].length){
   pools[r]=reserve[r];
   // Keep the shiny counterpart of a rarity opened by this fallback.
   const seen=new Set(pools.SSR.map(p=>p.dex));
   pools.SSR.push(...reserve.SSR.filter(p=>p.baseRarity===r&&!seen.has(p.dex)));
  }
 }
 if(!pools.SSR.length)pools.SSR=reserve.SSR;
 return pools;
}
export async function loadWeeklyPools(db,seasonId,week,caps){
 const [schedule]=await db.execute('SELECT type_code,week_number FROM chronicles_pokedex_type_weeks WHERE season_id=? AND week_number<=?',[seasonId,week]);
 const [forms]=await db.execute(`SELECT f.id,f.pokemon_id,f.clave,f.nombre_espanol,f.es_predeterminada,f.hereda_de_id,
 f.tipo1,f.tipo2,f.sprite,f.sprite_shiny,COALESCE(p.nombre_espanol,p.nombre_original) AS nombre_pokemon
 FROM pdx_pokemon_forms f JOIN pdx_pokemon p ON p.id=f.pokemon_id ORDER BY f.es_predeterminada DESC,f.id`);
 return buildWeeklyPools(forms,schedule,week,caps,await readUltraWeek(db,seasonId));
}
export function normalizeCounters(counters){
 const out=emptyCounters();
 for(const [rarity,limit] of Object.entries(LIMITS)){
  const n=counters?.[rarity]??0;
  if(!Number.isInteger(n)||n<0||n>limit)throw Error('Contador corrupto');
  out[rarity]=n;
 }
 return out;
}
export function publicRates(pools,counters){
 const total=RARITIES.reduce((a,r)=>a+(pools[r].length?WEIGHTS[r]:0),0);
 return RARITIES.map(r=>({rarity:r,available:pools[r].length>0,species:pools[r].length,weight:pools[r].length?WEIGHTS[r]:0,totalWeight:total,
  guarantee:LIMITS[r]??null,progress:counters[r]??null,rotation:r==='SSR'?shinyRotationRates(pools[r]):rotationRates(pools[r])}));
}
function pick(items,random){
 const n=random(items.length);
 if(!Number.isInteger(n)||n<0||n>=items.length)throw Error('RNG no válido');
 return items[n];
}
// If any immediately usable candidates exist, reserve at most 10% for
// next-week prizes. The remaining 90% is divided 2:1 between current/previous.
// If neither immediate group exists, use older eligible species as the reserve.
export function rotationRates(items){
 const candidates=rotationCandidates(items);
 const counts=Object.fromEntries(['current','previous','older','next'].map(g=>[g,candidates.filter(p=>p.group===g).length]));
 // Compatibility for isolated test fixtures without a group.
 if(candidates.length&&!Object.values(counts).some(Boolean))counts.current=candidates.length;
 const immediate=counts.current+counts.previous+counts.older;
 const future=counts.next?(immediate?10:100):0;
 const reserve=counts.older?(counts.current||counts.previous?30:100-future):0;
 const rest=immediate?100-future-reserve:0;
 const current=counts.current?(counts.previous?rest*2/3:rest):0;
 const previous=counts.previous?(counts.current?rest-current:rest):0;
 return {current:{species:counts.current,percent:current},previous:{species:counts.previous,percent:previous},older:{species:counts.older,percent:reserve},next:{species:counts.next,percent:future}};
}
function checkedRandom(random,n){
 const value=random(n);
 if(!Number.isInteger(value)||value<0||value>=n)throw Error('RNG no válido');
 return value;
}
// Shiny rarity is chosen FIRST, independently of time band. Otherwise late
// weeks with only legendary current candidates make guaranteed shinies legendary.
const shinyTypes=items=>RARITIES.filter(r=>r!=='SSR'&&items.some(p=>p.baseRarity===r));
export function shinyRotationRates(items){
 const types=shinyTypes(items);
 if(!types.length)return rotationRates(items);
 const total=types.reduce((a,r)=>a+WEIGHTS[r],0);
 const out=Object.fromEntries(['current','previous','older','next'].map(k=>[k,{species:0,percent:0}]));
 for(const r of types){
  const rates=rotationRates(items.filter(p=>p.baseRarity===r));
  for(const [k,v] of Object.entries(rates)){out[k].species+=v.species;out[k].percent+=v.percent*WEIGHTS[r]/total;}
 }
 return out;
}
export function pickWeeklyPrize(items,rarity,random){
 if(rarity==='SSR'){
  const types=shinyTypes(items);
  if(types.length){
   const total=types.reduce((a,r)=>a+WEIGHTS[r],0);
   let target=checkedRandom(random,total);
   for(const r of types){
    if(target<WEIGHTS[r])return pickWeeklyPrize(items.filter(p=>p.baseRarity===r),r,random);
    target-=WEIGHTS[r];
   }
   throw Error('Sorteo variocolor inválido');
  }
 }
 const candidates=rotationCandidates(items);
 const rates=rotationRates(candidates);
 const groups=Object.entries(rates).filter(([,v])=>v.percent>0);
 let group;
 if(groups.length===1){
  group=candidates.filter(p=>(p.group??'current')===groups[0][0]);
 }else{
  let target=checkedRandom(random,300);
  for(const [name,v] of groups){
   const units=Math.round(v.percent*3);
   if(target<units){group=candidates.filter(p=>p.group===name);break;}target-=units;
  }
 }
 if(!group?.length)throw Error('Rotación inválida');
 return pick(group,random);
}
function randomRarity(pools,random){
 const eligible=RARITIES.filter(r=>pools[r].length);
 const total=eligible.reduce((a,r)=>a+WEIGHTS[r],0);
 if(!total)throw Object.assign(Error('No hay Pokémon disponibles en esta semana.'),{status:409});
 let n=random(total);
 if(!Number.isInteger(n)||n<0||n>=total)throw Error('RNG no válido');
 for(const r of eligible){if(n<WEIGHTS[r])return r;n-=WEIGHTS[r];}
 throw Error('Sorteo inválido');
}
export function rollWeekly(pools,rawCounters,count,random=randomInt){
 if(![1,10].includes(count))throw Object.assign(Error('Elige 1 o 10 tiradas.'),{status:400});
 if(!RARITIES.some(r=>pools[r]?.length))throw Object.assign(Error('No hay Pokémon disponibles. No se ha gastado ninguna llave.'),{status:409});
 const counters=normalizeCounters(rawCounters),rewards=[];
 for(let i=1;i<=count;i++){
  // Only paid attempts count; guarantees at the same attempt are additional prizes.
  for(const [r,limit] of Object.entries(LIMITS))counters[r]=Math.min(limit,counters[r]+1);
  const due=Object.keys(LIMITS).filter(r=>pools[r].length&&counters[r]>=LIMITS[r]);
  const rarities=due.length?due:[randomRarity(pools,random)];
  for(const [j,r] of rarities.entries()){
   const p=pickWeeklyPrize(pools[r],r,random),shiny=r==='SSR';
   rewards.push({dex:p.dex,species:p.species,form:p.form,formId:p.formId,name:p.displayName,sprite:shiny?p.shinySprite:p.sprite,
    rarity:r,baseRarity:p.baseRarity,shiny,level:p.level??5,unlockLevel:p.unlockLevel??p.level??5,locked:Boolean(p.locked),guaranteed:due.length>0,bonus:j>0,pull:i});
   // SSR guarantee is fixed: a naturally rolled shiny is a bonus and never
   // resets its progress. Only the guaranteed SSR at 80 starts a new cycle.
   if(Object.hasOwn(LIMITS,r)&&(r!=='SSR'||due.includes(r)))counters[r]=0;
  }
 }
 return {counters,rewards};
}
