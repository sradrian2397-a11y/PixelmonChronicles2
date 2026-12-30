import {readFileSync} from 'node:fs';
import {randomInt} from 'node:crypto';
const pool=JSON.parse(readFileSync(new URL('../data/shiny-pool.json',import.meta.url),'utf8'));
// One entry per National Dex species from the supplied Pixelmon JAR, excludes legendary/mythical/MissingNo.
export const shinyPool=Object.freeze(pool.map(Object.freeze));
const visual=p=>({id:p.dex,name:p.displayName||p.name,rareza:'Shiny',sprite:p.sprite});
export function eligibleShinyPool(visibility){
 const out=[];
 for(const p of shinyPool){
  const form=visibility.eligible.get(String(p.dex));
  if(!form)continue;
  const isDefault=Boolean(Number(form.es_predeterminada));
  // Do not display a base sprite when a different form is the one unlocked.
  const path=typeof form.sprite_shiny==='string' && /^pixelmon:pokemon\/[a-zA-Z0-9_./-]+\/sprite\.(png|webp)$/.test(form.sprite_shiny)&&!form.sprite_shiny.includes('..')
    ?form.sprite_shiny.replace('pixelmon:','/img/pokedex/').replace(/\.png$/,'.webp'):null;
  out.push({...p,displayName:isDefault?p.name:p.name+' · '+(form.nombre_espanol||form.clave),
    sprite:path||(isDefault?p.sprite:null),formId:form.id,form:form.clave});
 }
 return out;
}
export function planShiny(visibility,random=(n)=>randomInt(n)){
 const eligible=eligibleShinyPool(visibility);
 if(!eligible.length){const e=Error('No hay Pokémon disponibles para este gachapón todavía. No se ha gastado ninguna llave.');e.status=409;throw e;}
 const pick=()=>{const n=random(eligible.length);if(!Number.isInteger(n)||n<0||n>=eligible.length)throw Error('RNG no válido');return eligible[n];};
 const winner=pick(),item=visual(winner);
 return {item,roulette:Array.from({length:50},(_,i)=>i===45?item:visual(pick())),
  delivery:{type:'manual',units:1,shiny:{dex:winner.dex,name:winner.name,form:winner.form,formId:winner.formId,shiny:true}}};
}
