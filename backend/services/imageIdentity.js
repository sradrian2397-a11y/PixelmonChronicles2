import fs from 'node:fs';
import path from 'node:path';
export const FOLDERS=Object.freeze({pixelmon:'pixelmon',minecraft:'minecraft',chronicles:'chronicles',backpacks:'backpacks',waystones:'waystones',framedblocks:'framedblocks',elevator:'elevator',ui:'ui',revision:'revision',pokemon:'pokemon',tiendas:'shops/artwork'});
export const origins=Object.freeze({pixelmon:'Pixelmon',minecraft:'Minecraft',chronicles:'Chronicles',backpacks:'Sophisticated Backpacks',waystones:'Waystones',framedblocks:'FramedBlocks',elevator:'Elevator',ui:'Interfaz',revision:'Por clasificar'});
const entries=JSON.parse(fs.readFileSync(new URL('../data/image-identities.json',import.meta.url),'utf8'));
const artwork=JSON.parse(fs.readFileSync(new URL('../data/shop-artwork-source.json',import.meta.url),'utf8'));
export const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export const imageKey=v=>norm(String(v).replace(/\.[^.]+$/,''));
// The old filename lost ñ entirely instead of transliterating it to n.
const dreamBall=entries.find(e=>e.id==='pixelmon:dream_ball');
if(dreamBall)dreamBall.aliases.push('EnsueoBall');
const byId=new Map(entries.map(e=>[e.id,e])),lookup=new Map();
for(const e of entries)for(const a of e.aliases){
 const k=norm(a);if(!k)continue;
 if(!lookup.has(k))lookup.set(k,new Set());lookup.get(k).add(e.id);
}
const knownArt=new Set(artwork.files.map(imageKey));
const namespaceOrigin=ns=>({pixelmon:'pixelmon',minecraft:'minecraft',sophisticatedbackpacks:'backpacks',sophisticatedcore:'backpacks',waystones:'waystones',framedblocks:'framedblocks',elevatorid:'elevator',elevator:'elevator',chronicles:'chronicles',pixelmonchronicles:'chronicles'}[ns]||null);
const spanish={
 chronicles_key_poke:'Llave Poké Ball',chronicles_key_super:'Llave Super Ball',chronicles_key_ultra:'Llave Ultra Ball',chronicles_key_master:'Llave Master Ball',chronicles_key_weekly:'Llave Semanal',chronicles_medallion_weekly:'Medallón Onírico',
 chronicles_service_ability:'Cambio de habilidad',chronicles_service_ev:'Redistribución de EV',chronicles_service_form:'Cambio de forma',chronicles_service_iv:'Mejora de 1 IV',chronicles_service_iv_all:'Mejora de los 6 IVs',chronicles_service_nature:'Cambio de naturaleza',chronicles_service_rename:'Cambio de nombre','chronicles_service_shiny-choice':'Pokémon variocolor a elegir','chronicles_service_shiny-random':'Pokémon variocolor aleatorio'
};
const special=new Map(Object.entries(spanish).map(([k,v])=>[norm(k),v]));
for(const [k,v] of Object.entries(spanish))special.set(norm(v),v);
function metadataId(p){
 const id=String(p.registry_id||'');if(id==='pixelmon:poke_ball'){
  let c=p.components;try{if(typeof c==='string')c=JSON.parse(c);}catch{return null;}
  if(typeof c?.['pixelmon:poke_ball']==='string')return 'pixelmon:'+c['pixelmon:poke_ball'].replace(/^pixelmon:/,'');
 }
 return id||null;
}
export function identify(f,products=[]){
 const stem=String(f.name).replace(/\.[^.]+$/,''),key=norm(stem);
 const direct=products.filter(p=>p.image===f.path);
 const specialName=special.get(key);
 if(specialName)return {origin:'chronicles',id:'chronicles:'+norm(specialName),displayName:specialName};
 if(f.category==='ui')return {origin:'ui',id:null,displayName:stem};
 const fixed=f.category==='pokemon'?'pixelmon':f.category==='tiendas'||f.category==='revision'?null:f.category;
 const inferred=[...new Set(direct.map(p=>namespaceOrigin(String(p.registry_id||'').split(':')[0])).filter(Boolean))];
 let origin=fixed||(inferred.length===1?inferred[0]:null)||(knownArt.has(key)?'pixelmon':null);
 if(!origin&&/^chronicles[ _-]/i.test(stem))origin='chronicles';
 // A unique localized name in the intended namespace is reliable. Never merge by a shared product registry alone.
 let ids=[...(lookup.get(key)||[])].filter(id=>!origin||namespaceOrigin(id.split(':')[0])===origin);
 if(!origin&&ids.length===1)origin=namespaceOrigin(ids[0].split(':')[0]);
 if(ids.length>1){
  const refs=new Set(direct.map(metadataId).filter(Boolean));
  const match=ids.filter(id=>refs.has(id));if(match.length===1)ids=match;
 }
 if(ids.length===1){const e=byId.get(ids[0]);return {origin:namespaceOrigin(e.id.split(':')[0])||origin||'revision',id:e.id,displayName:e.name};}
 // Mod origins can be inferred from explicit registry metadata; leave ambiguous or unknown pictures separate.
 if(!origin){
  if(/backpack|mochila/.test(key))origin='backpacks';
  else if(/waystone|warpstone/.test(key))origin='waystones';
  else if(/framedblock/.test(key))origin='framedblocks';
  else if(/elevator|ascensor/.test(key))origin='elevator';
 }
 if(direct.length===1&&direct[0].name)return {origin:origin||'revision',id:null,displayName:direct[0].name};
 return {origin:origin||'revision',id:null,displayName:stem};
}
const safeStem=v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim().split(/\s+/).filter(Boolean).map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join('').slice(0,75)||'Imagen';
export function planOrganization(files,products,aliases={}){
 const active=files.filter(f=>!aliases[f.path]).map(f=>({...f,...identify(f,products)}));
 const groups=new Map();
 for(const f of active){const k=f.id||f.path;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(f);}
 const occupied=new Map(files.map(f=>[f.path.toLowerCase(),f.path]));
 const reserved=new Set();
 const result=[];
 for(const items of groups.values()){
  const ordered=[...items].sort((a,b)=>{
   const rank=f=>(f.category===f.origin?0:4)+(imageKey(f.name)===norm(f.displayName)?0:2)+(f.category==='pokemon'?0:1);
   return rank(a)-rank(b)||a.path.localeCompare(b.path,'es');
  });
  const chosen=ordered[0],ext=path.extname(chosen.name).toLowerCase();
  // Keep the existing canonical filename where possible on repeat runs and keep genuinely unknown files recognizable.
  const stem=chosen.id?safeStem(chosen.displayName):safeStem(chosen.displayName);
  let name=stem+ext,folder=FOLDERS[chosen.origin]||'revision',target='/img/'+folder+'/'+name;
  const itemPaths=new Set(items.map(x=>x.path.toLowerCase()));
  function unavailable(t){const l=t.toLowerCase();return reserved.has(l)||(occupied.has(l)&&!itemPaths.has(l));}
  let count=2;
  while(unavailable(target)){name=stem+'_'+count+++ext;target='/img/'+folder+'/'+name;}
  // A case-only rename on Windows must not produce an alias to the same file.
  if(occupied.has(target.toLowerCase())&&itemPaths.has(target.toLowerCase()))target=occupied.get(target.toLowerCase());
  reserved.add(target.toLowerCase());
  result.push({origin:chosen.origin,id:chosen.id,displayName:chosen.displayName,source:chosen.path,target,members:items.map(x=>x.path)});
 }
 return result;
}
