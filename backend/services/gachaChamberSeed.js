import {prepareItem,resolveItem} from './itemDelivery.js';
import {validGachaImage} from './gachaImage.js';
import {identify} from './imageIdentity.js';
import {itemIdentity,shopFloors,describeItems,chamberDistribution,CHAMBER_RARITIES} from './gachaChambers.js';

// Work exclusively with existing local pictures. Resolve historical links to the
// active physical image; do not generate or rename any files.
export function buildSeed(catalog,files,products,aliases={}){
 const byPath=new Map(files.map(f=>[f.path,{...f,...identify(f,products)}]));
 const byIdentity=new Map();
 for(const f of byPath.values()){
  if(aliases[f.path]||!f.id||!validGachaImage(f.path))continue;
  if(!byIdentity.has(f.id))byIdentity.set(f.id,[]);
  byIdentity.get(f.id).push(f);
 }
 function canonical(ref){
  const chain=new Set();
  while(ref&&aliases[ref]){
   if(chain.has(ref))return null;
   chain.add(ref);ref=aliases[ref];
  }
  return byPath.get(ref)||null;
 }
 const sourceProducts=new Map();
 for(const p of products){
  try{
   const key=itemIdentity(resolveItem(p.registry_id,p.components));
   if(!sourceProducts.has(key))sourceProducts.set(key,[]);
   sourceProducts.get(key).push(p);
  }catch{/* Nonverified/draft identities must not be used. */}
 }
 const prizes=[],missing=[],seen=new Set(),floors=shopFloors(products);
 for(const p of catalog.prizes){
  if(seen.has(p.code))throw Error('Código de premio duplicado: '+p.code);
  seen.add(p.code);
  const spec=prepareItem(p.registry_id,p.components,p.units);
  const identity=itemIdentity(spec);
  const possible=[
   ...(byIdentity.get(p.identity)||[]).sort((a,b)=>Number(b.category==='pixelmon')-Number(a.category==='pixelmon')||a.path.localeCompare(b.path,'es')),
   ...((sourceProducts.get(identity)||[]).map(row=>canonical(row.image))),
   ...(p.artwork?[canonical('/img/shops/artwork/'+p.artwork)]:[]),
   canonical(p.legacyImage)
  ];
  // A known contradictory identity must never be used (e.g. ball lid versus ball).
  const chosen=possible.find(f=>f&&validGachaImage(f.path)&&(!f.id||f.id===p.identity));
  if(!chosen){missing.push({code:p.code,name:p.name,identity:p.identity});continue;}
  const row={...p,id:p.code,seed_code:p.code,enabled:1,imagen:chosen.path,
   // Seed the curated week; runtime additionally enforces the current shop floor.
   comando_mc:'/give %player% '+spec.argument+' '+spec.units};
  prizes.push(row);
 }
 const rates=Object.entries(catalog.rates).flatMap(([k,weights])=>CHAMBER_RARITIES.map((rareza,i)=>({key_type:Number(k),rareza,weight_bp:weights[i]})));
 return {prizes,missing,rates,floors};
}
export function seedStats(seed,keyWeeks,ultraWeek){
 const desc=describeItems(seed.prizes,seed.floors,ultraWeek);
 return Object.entries(keyWeeks).map(([k,start])=>{
  const key=Number(k),items=desc.filter(p=>p.key_type===key),rates=seed.rates.filter(r=>r.key_type===key);
  const weeks=Array.from({length:6-start+1},(_,i)=>{
   const week=start+i,d=chamberDistribution(items,rates,week);
   let pricedMass=0,expectedPD=0;
   for(const p of items){
    const odds=d.odds.get(String(p.id))||0;
    if(p.referencePD!=null){pricedMass+=odds;expectedPD+=odds*p.referencePD*p.units;}
   }
   return {week,eligible:d.eligible.length,probabilitySum:[...d.odds.values()].reduce((a,b)=>a+b,0),
    pricedMass,expectedPD,rarities:d.rarities};
  });
  return {key,count:items.length,weeks};
 });
}
