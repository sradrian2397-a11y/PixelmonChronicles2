import {planRoll,prizeDelivery,problem,validateAdminPrize} from './gachaRules.js';
import {resolveItem} from './itemDelivery.js';

export const CHAMBER_RARITIES=Object.freeze(['Comun','Poco Comun','Rara','Muy Rara','Mitica']);
export const CHAMBER_NAMES=Object.freeze({1:'Suministros',2:'Captura y exploración',3:'Entrenamiento',4:'Tesoros'});
const integer=(n,min,max)=>(typeof n==='number'||typeof n==='string'&&/^\d+$/.test(n))&&Number.isInteger(Number(n))&&Number(n)>=min&&Number(n)<=max;
const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sorted(v[k])])):v;
export const itemIdentity=spec=>spec.registry_id+'|'+JSON.stringify(sorted(spec.components));
export const shopFloors=products=>{
 const map=new Map();
 for(const p of products){
  if(!integer(p.unlock_week,1,6))continue;
  try{
   const key=itemIdentity(resolveItem(p.registry_id,p.components));
   // Do not bypass a later unlock of an exact item/variant, even if it is currently a draft.
   map.set(key,Math.max(map.get(key)||1,Number(p.unlock_week)));
  }catch{/* Unknown/draft identifiers cannot establish a trusted identity. */}
 }
 return map;
};

export function describeItems(items,floors,ultraWeek=0){
 return items.map(row=>{
  let delivery=null,invalid=null;
  try{delivery=prizeDelivery(row.comando_mc);}catch{invalid='Entrega no verificada';}
  const week=integer(row.unlock_week,1,6)?Number(row.unlock_week):7;
  const shopWeek=delivery?floors.get(itemIdentity(delivery))||1:1;
  const needsUltra=delivery?.components?.['pixelmon:poke_ball']==='beast_ball';
  const gate=needsUltra?(integer(ultraWeek,1,6)?Number(ultraWeek):7):1;
  return {...row,key_type:row.key_type===null?null:Number(row.key_type),enabled:Number(row.enabled)===1,unlock_week:week,
   effectiveWeek:Math.max(week,shopWeek,gate),shopWeek,needsUltra:Boolean(needsUltra),invalid,units:delivery?.units||null};
 });
}
export function normalizeRates(rows){
 const rates=new Map();
 for(const r of rows){
  if(!CHAMBER_RARITIES.includes(r.rareza)||rates.has(r.rareza)||!integer(r.weight_bp,0,10000))
   throw problem(409,'Configuración de probabilidades de cámara inválida.');
  rates.set(r.rareza,Number(r.weight_bp));
 }
 if(rates.size!==5||[...rates.values()].reduce((a,b)=>a+b,0)!==10000||!rates.get('Comun'))
  throw problem(409,'La cámara debe tener cinco rarezas, 100 % de probabilidad y premios comunes.');
 return CHAMBER_RARITIES.map(rareza=>({rareza,probabilidad:rates.get(rareza)}));
}

// First choose the rarity, then weight items only inside that rarity.
// If a future rarity has no available items, transfer its weight DOWN, not up.
// No common pool => disabled chamber rather than silently boosting higher tiers.
export function chamberDistribution(items,rates,week){
 if(!integer(week,1,6))throw problem(409,'Semana de progresión no válida.');
 const normalized=normalizeRates(rates);
 const eligible=items.filter(i=>i.enabled&&i.effectiveWeek<=Number(week));
 for(const i of eligible){
  if(i.invalid||!CHAMBER_RARITIES.includes(i.rareza)||!integer(i.peso,1,1000000000))
   throw problem(409,'Hay premios activos no válidos en esta cámara. Revisa el catálogo.');
 }
 const groups=CHAMBER_RARITIES.map(r=>eligible.filter(i=>i.rareza===r));
 if(!groups[0].length)throw problem(409,'Esta cámara no tiene suministros comunes disponibles todavía.');
 const effective=normalized.map(r=>({...r,probabilidad:0}));
 for(let i=0;i<normalized.length;i++){
  const w=normalized[i].probabilidad;
  if(!w)continue;
  let j=i;
  while(j>0&&(!groups[j].length||normalized[j].probabilidad===0))j--;
  effective[j].probabilidad+=w;
 }
 const odds=new Map();
 groups.forEach((list,k)=>{
  const sum=list.reduce((a,b)=>a+Number(b.peso),0);
  for(const p of list)odds.set(String(p.id),effective[k].probabilidad/10000*(Number(p.peso)/sum));
 });
 return {rarities:effective,eligible,odds};
}
export function planChamberRoll(items,rates,week,random){
 const dist=chamberDistribution(items,rates,week);
 return planRoll(dist.rarities,dist.eligible,random);
}
export function validateChamberPrize(body){
 const p=validateAdminPrize(body);
 if(!integer(body.key_type,1,4)||!integer(body.unlock_week,1,6)||typeof body.enabled!=='boolean')
  throw problem(400,'Selecciona una cámara, semana válida y estado del premio.');
 return {...p,key_type:Number(body.key_type),unlock_week:Number(body.unlock_week),enabled:body.enabled?1:0};
}
export async function readShopFloors(db){
 const [rows]=await db.execute("SELECT registry_id,components,unlock_week FROM chronicles_shop_products WHERE delivery='item' AND registry_id IS NOT NULL");
 return shopFloors(rows);
}
