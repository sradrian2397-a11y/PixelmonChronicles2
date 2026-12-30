import {identify} from './imageIdentity.js';
export const normalizeImageName=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export const imageKey=n=>normalizeImageName(n.replace(/\.[^.]+$/,''));
const clean=v=>String(v??'').trim();
export function classifyImage(name,category,products=[]){
 const key=imageKey(name),meta=products.map(p=>[p.category,p.subcategory,p.name,p.registry_id].join(' ')).join(' ');
 const terms=normalizeImageName(meta);
 const combined=key+' '+terms;
 if(category==='ui')return 'Interfaz';
 if(/chronicleskey|llave/.test(combined))return 'Llaves';
 if(/medallion|medallon/.test(combined))return 'Medallones';
 if(/chronicleservice|chroniclesservice|servicio/.test(combined))return 'Servicios';
 if(/pokeballs?|\b[a-z]*ball\b|capturapokeball|premierball/.test(combined)&&!/(shellbell|bolaferrea|ironball|lightball|globo|balloon)/.test(combined))return 'Poké Balls';
 if(/berry|baya/.test(combined))return 'Bayas';
 if(/^(tm|hm|tr|mt|mo|dt)(?:\d|[_ -])/i.test(name)||/maquinastecnicas|maquinasocultas|movimientos|technicalmachine|hiddenmachine|technicalrecord/.test(combined))return 'MT / MO / DT';
 const p=products.find(x=>clean(x.category));
 if(p)return clean(p.subcategory)?clean(p.category)+' · '+clean(p.subcategory):clean(p.category);
 if(/potion|pocion|antidoto|antidote|revive|revivir|fullheal|fullrestore|aguafresca|freshwater|lemonade|limonada|ether|elixir|cura/.test(combined))return 'Curación';
 if(/stone|piedra|evolution|evolucion|metalcoat|revestimiento|linkingcord/.test(combined))return 'Evolución';
 if(/mint|menta|vitamin|protein|proteina|candy|caramelo|mochi|power(weight|belt|band|anklet|bracer|lens)/.test(combined))return 'Entrenamiento';
 if(/repel|repelente|lure|cebo|incienso|incense/.test(combined))return 'Captura y exploración';
 if(/backpack|mochila/.test(combined))return 'Mochilas';
 if(/waystone|warpstone|teleport/.test(combined))return 'Waystones';
 if(/elevator|ascensor/.test(combined))return 'Ascensores';
 if(category==='minecraft')return 'Minecraft';
 return 'Sin clasificar';
}
export function catalogRows(files,products,aliases={}){
 const byRef=new Map(),byKey=new Map();
 for(const p of products){
  const ref=clean(p.image);
  if(ref){if(!byRef.has(ref))byRef.set(ref,[]);byRef.get(ref).push(p);}
  for(const key of new Set([normalizeImageName(p.name),ref?imageKey(ref.split('/').pop()):'',normalizeImageName(String(p.registry_id??'').split(':').pop())].filter(Boolean))){
   if(!byKey.has(key))byKey.set(key,[]);byKey.get(key).push(p);
  }
 }
 const groups=new Map(),hashes=new Map(),identities=new Map();
 const identified=new Map(files.map(f=>[f.path,identify(f,products)]));
 for(const f of files){
  if(aliases[f.path])continue;
  const key=imageKey(f.name);
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(f.path);
  const id=identified.get(f.path).id;if(id){if(!identities.has(id))identities.set(id,[]);identities.get(id).push(f.path);}
  if(f.hash){if(!hashes.has(f.hash))hashes.set(f.hash,[]);hashes.get(f.hash).push(f.path);}
 }
 return files.map(({hash,...f})=>{
  const meta=byRef.get(f.path)||byKey.get(imageKey(f.name))||[];
  const info=identified.get(f.path);
  const group=[...new Set([...(groups.get(imageKey(f.name))||[]),...(hash?hashes.get(hash)||[]:[]),...(info.id?identities.get(info.id)||[]:[])])];
  return {...f,...info,subtype:classifyImage(info.displayName+' '+f.name,info.origin,meta),productNames:[...new Set(meta.map(p=>p.name).filter(Boolean))],aliasOf:aliases[f.path]||null,duplicates:aliases[f.path]?[]:group.filter(p=>p!==f.path)};
 });
}
