import {randomInt} from 'node:crypto';
import {prepareItem} from './itemDelivery.js';
import {validGachaImage,gachaImageUrl} from './gachaImage.js';

export const problem=(status,message)=>Object.assign(new Error(message),{status});
export const UUID=r=>typeof r==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(r);
export function keyColumn(k){
 if(!Number.isInteger(k)||k<1||k>4)throw problem(400,'Tipo de llave no válido.');
 return ['Key1','Key2','Key3','Key4'][k-1];
}
// Accepted legacy configuration: /give %player% <verified item> [amount].
// Only parse the allowlisted item/variant; never run the original command.
export function prizeDelivery(command){
 const bad=()=>problem(400,'Premio no verificado: usa /give %player% con un objeto del registro de entrega y cantidad válida.');
 if(typeof command!=='string'||command.length>255||/[\r\n\x00]/.test(command))throw bad();
 const m=command.trim().match(/^\/?give +%player% +([a-z0-9_.-]+:[a-z0-9_./-]+)(\[[^\]\r\n]+\])?(?: +([1-9][0-9]{0,2}))?$/);
 if(!m)throw bad();
 const [,id,raw,qty]=m;
 let components={};
 if(id==='pixelmon:poke_ball'){
  if(!raw)components={'pixelmon:poke_ball':'poke_ball'};
  else{
   const b=raw.match(/^\[pixelmon:poke_ball=([a-z0-9_]+)\]$/);
   if(!b)throw bad();
   components={'pixelmon:poke_ball':b[1]};
  }
 }else if(id==='pixelmon:tm_gen9'){
  const t=raw?.match(/^\[minecraft:custom_data=\{Gen9Offset:1,tm:([0-9]{1,3})\}\]$/);
  if(!t)throw bad();
  components={'minecraft:custom_data':{Gen9Offset:1,tm:Number(t[1])}};
 }else if(raw)throw bad();
 return {type:'item',...prepareItem(id,components,Number(qty||1))};
}
export function publicPrize(p){
 const sprite=gachaImageUrl(p.imagen,{legacy:false});
 return {id:p.id,name:p.name,rareza:p.rareza,imagen:p.imagen,...(sprite?{sprite}:{}),...(p.delivery?.units?{units:p.delivery.units}:{})};
}
function numeric(raw){
 if(typeof raw!=='number'&&typeof raw!=='string')throw problem(409,'Hay pesos no válidos en el gacha.');
 if(!String(raw).trim()||!/^\d+(?:\.\d+)?$/.test(String(raw)))throw problem(409,'Hay pesos no válidos en el gacha.');
 const value=Number(raw);
 if(!Number.isFinite(value)||value<0||value>1e9)throw problem(409,'Hay pesos no válidos en el gacha.');
 return value;
}
// crypto.randomInt over a 2^46 grid avoids Math.random and supports decimals.
export const secureUnit=()=>randomInt(0,2**46)/2**46;
export function weightedPick(rows,weight,random=secureUnit){
 const entries=rows.map(row=>({row,w:numeric(weight(row))})).filter(x=>x.w>0);
 const sum=entries.reduce((a,x)=>a+x.w,0);
 if(!sum||!Number.isFinite(sum))throw problem(409,'No hay premios con probabilidad positiva.');
 const r=random();
 if(!Number.isFinite(r)||r<0||r>=1)throw Error('RNG no válido');
 let target=r*sum;
 for(const x of entries){if(target<x.w)return x.row;target-=x.w;}
 return entries.at(-1).row;
}
export function planRoll(rarities,items,random=secureUnit){
 const seen=new Set(),groups=[];
 for(const r of rarities){
  const w=numeric(r.probabilidad);
  if(seen.has(r.rareza))throw problem(409,'Hay rarezas duplicadas en la configuración.');
  seen.add(r.rareza);
  if(w===0)continue;
  const group=items.filter(i=>i.rareza===r.rareza&&numeric(i.peso)>0).map(i=>{
   // Comprueba todos los premios posibles antes de consumir la llave.
   let delivery;try{delivery=prizeDelivery(i.comando_mc);}catch{throw problem(409,'Hay premios sin entrega verificada en esta llave. Revisa el catálogo de gacha.');}
   if(typeof i.name!=='string'||!i.name.trim()||i.name.length>200)throw problem(409,'Nombre de premio no válido.');
   return {...i,delivery};
  });
  if(!group.length)throw problem(409,'Hay una rareza con probabilidad positiva sin premios. Revisa el catálogo de gacha.');
  groups.push({...r,weight:w,items:group});
 }
 const rarity=weightedPick(groups,r=>r.weight,random);
 const winner=weightedPick(rarity.items,i=>i.peso,random);
 const visual=groups.flatMap(g=>g.items);
 const roulette=Array.from({length:50},(_,i)=>publicPrize(i===45?winner:visual[Math.floor(random()*visual.length)]));
 return {item:publicPrize(winner),delivery:winner.delivery,roulette};
}
const rarities=new Set(['Comun','Poco Comun','Rara','Muy Rara','Mitica']);
export function validateAdminPrize(body){
 const {id,name,rareza,peso,imagen,comando_mc}=body||{};
 const weight=Number(peso);
 if(typeof name!=='string'||!name.trim()||name.trim().length>200||
    !rarities.has(rareza)||!Number.isInteger(weight)||weight<1||weight>1e9||
    !validGachaImage(imagen))throw problem(400,'Revisa el nombre, rareza, peso e imagen del premio.');
 if(id!=null&&(!Number.isSafeInteger(Number(id))||Number(id)<1||Number(id)>2147483647))throw problem(400,'Identificador no válido.');
 prizeDelivery(comando_mc);
 return {id:id==null?null:Number(id),name:name.trim(),rareza,peso:weight,imagen,comando_mc:comando_mc.trim()};
}
