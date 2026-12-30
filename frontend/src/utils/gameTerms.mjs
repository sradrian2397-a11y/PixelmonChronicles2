// Display-only: no modification of IDs, rewards, costs or commands.
export const normalizeTerm=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
export const termLanguage=value=>value==='en'?'en':'es';
export function createGameLexicon(terms){
 const aliases=new Map();
 const kinds=k=>k.startsWith('item.')||k.startsWith('block.')?'item':k.startsWith('attack.')?'move':k.startsWith('ability.')?'ability':k.startsWith('type.')?'type':k.startsWith('enum.nature.')?'nature':k.startsWith('enum.spawnlocation.')?'location':k.startsWith('pixelmon.generic.form.')?'form':'other';
 const add=(alias,kind,pair)=>{
  if(!alias)return;const key=kind+'|'+normalizeTerm(alias),old=aliases.get(key);
  if(old===null)return;
  // Ambiguous labels never cause an arbitrary translation.
  if(old&&(old[0]!==pair[0]||old[1]!==pair[1]))aliases.set(key,null);
  else aliases.set(key,pair);
 };
 for(const [key,pair] of Object.entries(terms)){
  const [es,en]=pair;const kind=kinds(key);
  if(!en)continue;
  const p=[es||en,en];add(es,kind,p);add(en,kind,p);add(key,kind,p);
 }
 const get=(key,lang,fallback='')=>{
  const p=Object.hasOwn(terms,key)?terms[key]:null;
  return p?(termLanguage(lang)==='en'?p[1]:p[0]||p[1]):fallback;
 };
 const find=(text,kind='item')=>aliases.get(kind+'|'+normalizeTerm(text))||null;
 const display=(text,lang,kind='item')=>{
  const pair=find(text,kind);return pair?pair[termLanguage(lang)==='en'?1:0]:text;
 };
 const resource=(id,lang)=>{
  if(typeof id!=='string'||! /^(minecraft|pixelmon|biomesoplenty|sophisticatedbackpacks|waystones|framedblocks|elevatorid|naturescompass|artifacts):[a-zA-Z0-9_]+$/.test(id))return '';
  const key=id.replace(':','.');
  return get('item.'+key,lang)||get('block.'+key,lang);
 };
 const name=(row,lang,kind='item')=>{
  if(typeof row==='string')return display(row,lang,kind);
  if(!row)return '';
  const fallback=row.nombre||row.name||row.nombre_espanol||row.nombre_original||'';
  if(kind==='item'&&(row.delivery==='manual'||row.delivery==='key'))return fallback;
  if(kind==='biome'||kind==='dimension'||kind==='tag')return termLanguage(lang)==='en'?(row.nombre_original||fallback):(row.nombre_espanol||fallback||row.nombre_original);
  const variant=Boolean(row.variante_nombre_espanol||row.variante_nombre_original);
  if(variant){
   const variantLabel=termLanguage(lang)==='en'?(row.variante_nombre_original||row.variante_nombre_espanol):(row.variante_nombre_espanol||row.variante_nombre_original);
   return display(variantLabel,lang,'item');
  }
  // An exact catalog identity beats a guessed name. For shop products, retain custom/variant labels
  // unless the provided label corresponds to a known localized base item.
  if(kind==='item'&&row.registry_id){
   const es=resource(row.registry_id,'es'),en=resource(row.registry_id,'en');
   if(es&&en&&(row.nombre_original||row.nombre_espanol||row.item_nombre_original||[es,en,row.registry_id].some(s=>normalizeTerm(s)===normalizeTerm(fallback))))return termLanguage(lang)==='en'?en:es;
  }
  const original=termLanguage(lang)==='en'?(row.nombre_original||row.item_nombre_original):(row.nombre_espanol||row.item_nombre_espanol);
  const explicit=kind==='ability'&&row.clave?get('ability.'+row.clave,lang):kind==='move'&&row.clave?get('attack.'+row.clave,lang):'';
  const machine=kind==='item'&&fallback.match(/^((?:MT|DT|MO|TM|TR|HM)\s*\d{1,3}\s*[-–·:]\s*)(.+)$/i);
  if(machine){const move=display(machine[2],lang,'move');return machine[1]+move;}
  const known=find(fallback||original,kind)||find(original,kind);
  return explicit||(known?known[termLanguage(lang)==='en'?1:0]:(original||fallback));
 };
 const searchTerms=(row,kind='item')=>[typeof row==='string'?row:row?.name||row?.nombre,name(row,'es',kind),name(row,'en',kind),row?.registry_id,resource(row?.registry_id,'es'),resource(row?.registry_id,'en'),row?.description].filter(Boolean).join(' ');
 // The streak service formats a list of quantity × item segments. Only exact item labels are translated.
 const rewardText=(text,lang)=>typeof text==='string'?text.split(' · ').map(s=>s.replace(/^(\d+ × )(.+)$/,(all,n,label)=>n+display(label,lang,'item'))).join(' · '):text;
 return {get,display,name,searchTerms,rewardText,resource};
}
// Approximate editorial grouping, inferred from the 9.4.3 source rules + checked wiki examples.
// Never used to calculate, adjust or filter actual spawns.
export function spawnRarity(value,lang='es'){
 if(value==null||value===''||!['number','string'].includes(typeof value)||!Number.isFinite(Number(value))||Number(value)<=0)return {code:'unknown',label:lang==='en'?'Unknown':'Sin clasificar'};
 const n=Number(value);
 const code=n<=10?'ultra':n<=20?'very':n<=50?'rare':n<=200?'uncommon':'common';
 const labels={ultra:['Ultra rara','Ultra Rare'],very:['Muy rara','Very Rare'],rare:['Rara','Rare'],uncommon:['Poco común','Uncommon'],common:['Común','Common']};
 return {code,label:labels[code][termLanguage(lang)==='en'?1:0]};
}
