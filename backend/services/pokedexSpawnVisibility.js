import { readFileSync } from 'node:fs';

const labels=JSON.parse(readFileSync(new URL('../data/pokedex-biome-labels.json',import.meta.url),'utf8'));
const labelsEn=JSON.parse(readFileSync(new URL('../data/pokedex-biome-labels-en.json',import.meta.url),'utf8'));
const species=JSON.parse(readFileSync(new URL('../data/weekly-pokemon.json',import.meta.url),'utf8'));
const dexByName=new Map(species.map(p=>[String(p.species).toLowerCase(),String(p.dex)]));
const LOCATIONS=new Set(['biomes','stringBiomes','routeBiome','dimensions']);
const idOf=v=>{
  if(typeof v!=='string')return '';
  const key=v.replace(/^#/,'').toLowerCase();
  return key.includes(':')?key:'minecraft:'+key;
};
// Chronicles permanece cerrado hasta disponer de una asignación de dimensión/semana verificada.
// No se da por abierto un bioma futuro por el simple hecho de que su mod esté instalado.
function blockedId(v,visibility){
  const k=idOf(v);
  return k.startsWith('chronicles:')||
    (!visibility.ultraSpaceOpen&&k.startsWith('pixelmon:')&&/(?:^|[/_:])ultra(?:space|[_/]|$)/i.test(k));
}
function labelBiome(b){
  return labels[b.registry_id]||b.nombre_espanol||b.nombre_original||b.registry_id;
}
const englishBiome=b=>labelsEn[b.registry_id]||b.nombre_original||b.registry_id;
const tagEnglish=id=>String(id).split('/').pop().replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const dimensionEnglish=id=>({'minecraft:overworld':'Overworld','minecraft:the_nether':'The Nether','minecraft:the_end':'The End','pixelmon:ultra_space':'Ultra Space'}[id]||id);
function available(row,visibility){
  return Boolean(row&&Number(row.mod_disponible)===1&&!blockedId(row.registry_id,visibility));
}
export function createSpawnCatalog({biomes,dimensions,tags,members},visibility){
  const byBiome=new Map(biomes.map(b=>[idOf(b.registry_id),b]));
  const byBiomeId=new Map(biomes.map(b=>[String(b.id),b]));
  const byDimension=new Map(dimensions.map(d=>[idOf(d.registry_id),d]));
  const byTag=new Map(tags.map(t=>[idOf(t.registry_id),t]));
  const tagById=new Map(tags.map(t=>[String(t.id),t]));
  const children=new Map();
  for(const m of members){
    const id=String(m.tag_id);
    if(!children.has(id))children.set(id,[]);
    children.get(id).push(m);
  }
  const cache=new Map();
  function expand(root){
    const rootId=String(root.id);
    if(cache.has(rootId))return cache.get(rootId);
    const visited=new Set(),found=new Map(),pending=[rootId];
    while(pending.length){
      const id=pending.pop();
      if(visited.has(id))continue;
      visited.add(id);
      const tag=tagById.get(id);
      if(!tag||blockedId(tag.registry_id,visibility))continue;
      for(const m of children.get(id)||[]){
        if(m.child_tag_id!=null)pending.push(String(m.child_tag_id));
        if(m.biome_id!=null){
          const b=byBiomeId.get(String(m.biome_id));
          if(available(b,visibility))found.set(b.registry_id,{registry_id:b.registry_id,nombre:labelBiome(b),nombre_original:englishBiome(b)});
        }
      }
    }
    const result=[...found.values()].sort((a,b)=>a.registry_id.localeCompare(b.registry_id));
    cache.set(rootId,result);return result;
  }
  function lookup(ref,key,path,pos){
    const id=idOf(ref);
    if(!id||blockedId(ref,visibility))return null;
    if(key==='dimensions'){
      const d=byDimension.get(id);
      return available(d,visibility)?{registry_id:d.registry_id,nombre_espanol:d.nombre_espanol||null,nombre_original:dimensionEnglish(d.registry_id),ruta_condicion:path,posicion:pos,mod_disponible:1}:null;
    }
    if(ref.startsWith('#')){
      const t=byTag.get(id);
      if(!t)return null;
      const list=expand(t);
      if(!list.length)return null;
      return {biome:null,tag:t.registry_id,tag_id:t.id,nombre:t.nombre_espanol||t.registry_id,nombre_original:tagEnglish(t.registry_id),ruta_condicion:path,posicion:pos,biomas_disponibles:list};
    }
    const b=byBiome.get(id);
    return available(b,visibility)?{biome:b.registry_id,tag:null,tag_id:null,nombre:labelBiome(b),nombre_original:englishBiome(b),mod_disponible:1,ruta_condicion:path,posicion:pos,biomas_disponibles:null}:null;
  }
  return {lookup};
}
// No revelar especies/formas futuras que aparezcan como compañeros o requisito de un spawn.
function visibleSpec(spec,visibility){
  if(typeof spec!=='string')return false;
  const m=spec.match(/^(?:species:)?([^\s]+)(?:\s+(form|palette):([\w-]+))?$/i);
  if(!m)return false;
  const dex=dexByName.get(m[1].toLowerCase());
  if(!dex||!visibility.visiblePokemon.has(dex))return false;
  if(m[2]?.toLowerCase()==='form')return visibility.visibleSpawnForms?.has(dex+':'+m[3].toLowerCase())===true;
  // Sin forma expresa, la referencia se interpreta como forma predeterminada.
  return visibility.visibleSpawnForms?.has(dex+':')===true;
}
function hiddenValue(value,visibility){
  if(typeof value==='string')return /(?:^|[#\s])chronicles:/i.test(value)||
    (!visibility.ultraSpaceOpen&&/(?:^|[#\s])pixelmon:(?:[^\s]*\/)?ultra(?:_space|space|_forest|_desert|_deep_sea|_jungle|_plant|_crater|_ruin|_megalopolis)(?:\b|_)/i.test(value));
  if(Array.isArray(value))return value.some(v=>hiddenValue(v,visibility));
  if(value&&typeof value==='object')return Object.values(value).some(v=>hiddenValue(v,visibility))||Object.keys(value).some(k=>hiddenValue(k,visibility));
  return false;
}
function cleanCondition(value,path,catalog,visibility){
  if(value==null)return {value:null,biomas:[],dimensiones:[]};
  if(typeof value!=='object'||Array.isArray(value))return null;
  const out={},biomas=[],dimensiones=[];
  for(const [key,val] of Object.entries(value)){
    if(LOCATIONS.has(key)){
      if(!Array.isArray(val))return null;
      if(!val.length){out[key]=[];continue;}
      const refs=val.map((ref,i)=>catalog.lookup(ref,key,path+'/'+key,i)).filter(Boolean);
      // Las alternativas de una lista son OR. Si ninguna es visible, la condición no se cumple.
      // Especialmente importante para no transformar requisitos/exclusiones en un comodín.
      if(!refs.length)return {impossible:true};
      out[key]=refs.map(r=>key==='dimensions'?r.registry_id:r.tag?'#'+r.tag:r.biome);
      (key==='dimensions'?dimensiones:biomas).push(...refs);
    }else{
      if(hiddenValue(key,visibility)||hiddenValue(val,visibility))return null;
      if(key==='partyHeadSpecies'&&(!Array.isArray(val)||!val.every(v=>visibleSpec(v,visibility))))return null;
      if(key==='routeRoamer'&&!visibleSpec(val,visibility))return null;
      out[key]=val;
    }
  }
  return {value:out,biomas,dimensiones};
}
export function filterSpawn(row,raw,catalog,visibility){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  const positive=cleanCondition(raw.condition,'/condition',catalog,visibility);
  if(!positive||positive.impossible||hiddenValue(row.selector,visibility)||hiddenValue(raw.stringLocationTypes,visibility))return null;
  const negative=cleanCondition(raw.anticondition,'/anticondition',catalog,visibility);
  if(!negative)return null;
  const biomas=[...positive.biomas,...(negative?.biomas||[])],dimensiones=[...positive.dimensiones,...(negative?.dimensiones||[])];
  const multiplicadores=[];
  for(const m of Array.isArray(raw.rarityMultipliers)?raw.rarityMultipliers:[]){
    if(!m||typeof m!=='object')continue;
    const i=multiplicadores.length;
    const c=cleanCondition(m.condition,'/rarityMultipliers/'+i+'/condition',catalog,visibility);
    if(!c||c.impossible||typeof m.multiplier!=='number'||!Number.isFinite(m.multiplier)||m.multiplier<0)continue;
    const a=cleanCondition(m.anticondition,'/rarityMultipliers/'+i+'/anticondition',catalog,visibility);
    if(!a)continue;
    // Solo se exponen los tres campos de uso conocido: nunca el objeto original.
    multiplicadores.push({multiplier:m.multiplier,condition:c.value,anticondition:a?.value??null});
    biomas.push(...c.biomas,...(a?.biomas||[]));dimensiones.push(...c.dimensiones,...(a?.dimensiones||[]));
  }
  const grupo=(Array.isArray(raw.groupSpawnSettings)?raw.groupSpawnSettings:[]).filter(g=>g&&visibleSpec(g.spec,visibility)&&!hiddenValue(g,visibility));
  const {datos_origen,...safe}=row;
  return {...safe,condiciones:positive.value,anticondiciones:negative?.value??null,
    tipos_ubicacion:raw.stringLocationTypes??null,multiplicadores,grupo,biomas,dimensiones};
}
