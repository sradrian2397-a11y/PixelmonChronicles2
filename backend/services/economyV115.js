import {readFileSync} from 'node:fs';
import {prizeDelivery} from './gachaRules.js';
import {validateReward} from './streakCatalog.js';
import {normalizeProduct} from './shopRules.js';
import {normalizeRates} from './gachaChambers.js';

export const plan=JSON.parse(readFileSync(new URL('../data/economy-v11-5.json',import.meta.url),'utf8'));
export const ECONOMY_DB='s1_bot_pruebas_20261213_053256';
const fail=message=>{throw Error(message);};
const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sorted(v[k])])):v;
const json=v=>typeof v==='string'?JSON.parse(v):v;
const canonical=(key,value,expected)=>key==='components'||key==='reward_data'?sorted(json(value)):typeof expected==='number'&&value!=null?Number(value):value;
export const matches=(actual,expected)=>actual!=null&&Object.entries(expected).every(([k,v])=>JSON.stringify(sorted(canonical(k,actual[k],v)))===JSON.stringify(sorted(canonical(k,v,v))));
function requireMatch(actual,expected,description){if(!matches(actual,expected))fail('BASE DISTINTA: '+description);}
const one=(rows,desc)=>rows.length===1?rows[0]:fail('Fila ausente o duplicada: '+desc);
const select=async(c,sql,args=[])=>{const [rows]=await c.execute(sql,args);return rows;};
const insert=async(c,table,data)=>{
 const f=Object.keys(data);
 // Table and column names are constants in the bundled plan; never user input.
 const [r]=await c.execute('INSERT INTO '+table+' ('+f.join(',')+') VALUES ('+f.map(()=>'?').join(',')+')',f.map(k=>k==='components'?JSON.stringify(data[k]):data[k]));
 if(r.affectedRows!==1)fail('Inserción no confirmada: '+table);
 return r.insertId;
};
export function validateEconomyPlan(p=plan){
 if(p.gacha.length!==231||p.daily.length!==90||p.products.length!==80||p.shops.length!==6)fail('Plan incompleto.');
 for(const {before,after} of p.gacha){
  const old=prizeDelivery(before.comando_mc),next=prizeDelivery(after);
  if(old.argument!==next.argument||next.units>old.units)fail('Cambio de identidad o aumento de cantidad.');
 }
 for(let i=1;i<=4;i++)normalizeRates(p.rates.filter(r=>r.key_type===i));
 for(const [i,d] of p.daily.entries()){
  const b=validateReward(i+1,d.before),a=validateReward(i+1,d.after);
  if(d.day!==i+1||a.pokedolares!==b.pokedolares||JSON.stringify(a.keys)!==JSON.stringify(b.keys)||a.medallions!==Number([3,5,0].includes(d.day%7)))fail('Recompensa diaria no correspondiente.');
  for(const item of a.items)if(item.quantity>(b.items.find(x=>x.code===item.code)?.quantity??0))fail('Aumento de objeto diario.');
 }
 for(const {shop,code,...product} of p.products){
  if(!p.shops.some(s=>s.after.code===shop)||!/^v115-[a-z0-9-]+$/.test(code))fail('Tienda o producto no válido.');
  normalizeProduct({...product,shop_id:1,active:true});
 }
 return true;
}
export async function planEconomyChanges(c,p=plan){
 validateEconomyPlan(p);
 const season=one(await select(c,'SELECT id,code,name,start_date,duration_days,ultraspace_week,demo_week FROM chronicles_seasons WHERE code=? FOR UPDATE',[p.season.code]),'temporada');
 requireMatch(season,p.season,'temporada (debe estar en preparación y sin semana demo)');
 const weeks=await select(c,'SELECT season_id,week_number,max_level FROM chronicles_season_weeks WHERE season_id=? FOR UPDATE',[season.id]);
 if(weeks.length!==p.weeks.length||p.weeks.some(w=>!weeks.some(x=>matches(x,w))))fail('BASE DISTINTA: niveles semanales.');
 const rates=await select(c,'SELECT key_type,rareza,weight_bp FROM chronicles_gacha_chamber_rates FOR UPDATE');
 if(rates.length!==p.rates.length||p.rates.some(r=>!rates.some(x=>matches(x,r))))fail('BASE DISTINTA: probabilidades de cámaras.');
 const gacha=await select(c,'SELECT id,name,rareza,imagen,comando_mc,peso,key_type,unlock_week,enabled,seed_code FROM gacha_items WHERE key_type IS NOT NULL FOR UPDATE');
 const daily=await select(c,'SELECT day_number,reward_data FROM chronicles_streak_rewards WHERE season_id=? FOR UPDATE',[season.id]);
 if(gacha.length!==p.gacha.length||daily.length!==p.daily.length)fail('BASE DISTINTA: cantidad de premios.');
 const changes={gacha:[],daily:[],shops:[],products:[]};
 for(const {before,after} of p.gacha){
  const r=one(gacha.filter(x=>Number(x.id)===before.id),'gacha '+before.id),target={...before,comando_mc:after};
  if(matches(r,target))continue;
  requireMatch(r,before,'gacha '+before.id);changes.gacha.push({id:before.id,after});
 }
 for(const d of p.daily){
  const r=one(daily.filter(x=>Number(x.day_number)===d.day),'día '+d.day);
  if(matches(r,{reward_data:d.after}))continue;
  requireMatch(r,{reward_data:d.before},'día '+d.day);changes.daily.push(d);
 }
 const shops=await select(c,'SELECT id,code,name,currency,description,active FROM chronicles_shops FOR UPDATE');
 const products=await select(c,'SELECT * FROM chronicles_shop_products FOR UPDATE');
 const ids=new Map();
 for(const s of p.shops){
  const found=shops.filter(x=>x.code===s.after.code);
  if(s.before){const row=one(found,s.after.code);requireMatch(row,s.before,'tienda '+s.after.code);ids.set(s.after.code,Number(row.id));}
  else if(found.length){const row=one(found,s.after.code);requireMatch(row,s.after,'tienda '+s.after.code);ids.set(s.after.code,Number(row.id));}
  else {changes.shops.push(s.after);ids.set(s.after.code,null);}
 }
 for(const {shop,...product} of p.products){
  const id=ids.get(shop), rows=products.filter(x=>Number(x.shop_id)===id&&x.code===product.code);
  if(rows.length){const row=one(rows,product.code);requireMatch(row,product,'producto '+product.code);continue;}
  // Existing published product with the same exact registry is a potential duplicate.
  if(products.some(x=>Number(x.shop_id)===id&&Number(x.active)===1&&x.registry_id===product.registry_id))fail('Producto activo duplicado: '+product.registry_id);
  changes.products.push({shop,...product});
 }
 return {changes,ids,seasonId:season.id};
}
export async function applyEconomyChanges(c,{changes,ids,seasonId}){
 for(const g of changes.gacha){const [r]=await c.execute('UPDATE gacha_items SET comando_mc=? WHERE id=?',[g.after,g.id]);if(r.affectedRows!==1)fail('Premio no actualizado: '+g.id);}
 for(const d of changes.daily){const [r]=await c.execute('UPDATE chronicles_streak_rewards SET reward_data=? WHERE season_id=? AND day_number=?',[JSON.stringify(d.after),seasonId,d.day]);if(r.affectedRows!==1)fail('Día no actualizado: '+d.day);}
 for(const s of changes.shops)ids.set(s.code,Number(await insert(c,'chronicles_shops',s)));
 for(const {shop,...p} of changes.products){const id=ids.get(shop);if(!Number.isSafeInteger(id)||id<1)fail('Tienda no disponible.');await insert(c,'chronicles_shop_products',{shop_id:id,...p});}
}
