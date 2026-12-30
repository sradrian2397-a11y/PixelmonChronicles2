import {readFileSync} from 'node:fs';

const registry=JSON.parse(readFileSync(new URL('../data/shop-delivery-registry.json',import.meta.url),'utf8'));
const plain=new Set(registry.simple), balls=new Set(registry.balls), tm9=new Set(registry.tmGen9);
const invalid=message=>Object.assign(new Error(message),{status:400});
const hasKeys=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&
    (Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null)&&
    Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
function parseComponents(raw){
    let c=raw;
    if(typeof c==='string'){
        if(c.length>4096)throw invalid('Componentes demasiado largos.');
        try{c=JSON.parse(c);}catch{throw invalid('Componentes JSON no válidos.');}
    }
    if(!c||typeof c!=='object'||Array.isArray(c)||!(Object.getPrototypeOf(c)===Object.prototype||Object.getPrototypeOf(c)===null))throw invalid('Componentes inválidos.');
    return c;
}
// Strict component schemas. Never pass arbitrary JSON/SNBT or user text into RCON.
export function resolveItem(registryId,rawComponents){
    if(typeof registryId!=='string'||registryId.length>191)throw invalid('Identificador de objeto no válido.');
    const c=parseComponents(rawComponents);
    if(registryId==='pixelmon:poke_ball'){
        if(!hasKeys(c,['pixelmon:poke_ball'])||typeof c['pixelmon:poke_ball']!=='string'||!balls.has(c['pixelmon:poke_ball']))throw invalid('Selecciona el tipo exacto de Poké Ball, incluida la normal.');
        const variant=c['pixelmon:poke_ball'];
        return {registry_id:registryId,components:{'pixelmon:poke_ball':variant},argument:registryId+'[pixelmon:poke_ball='+variant+']'};
    }
    if(registryId==='pixelmon:tm_gen9'){
        const d=c['minecraft:custom_data'];
        if(!hasKeys(c,['minecraft:custom_data'])||!hasKeys(d,['Gen9Offset','tm'])||d.Gen9Offset!==1||!Number.isInteger(d.tm)||!tm9.has(d.tm))throw invalid('La MT debe tener número y componentes exactos de la generación 9.');
        return {registry_id:registryId,components:{'minecraft:custom_data':{Gen9Offset:1,tm:d.tm}},argument:registryId+'[minecraft:custom_data={Gen9Offset:1,tm:'+d.tm+'}]'};
    }
    if(!plain.has(registryId)||!hasKeys(c,[]))throw invalid('Objeto o variante pendiente de verificar en el catálogo del servidor.');
    return {registry_id:registryId,components:{},argument:registryId};
}
export function isVerifiedItem(registryId,components){
    try{resolveItem(registryId,components);return true;}catch{return false;}
}
export function prepareItem(registryId,components,units){
    if(!Number.isSafeInteger(units)||units<1||units>990)throw invalid('Cantidad de entrega no válida.');
    const spec=resolveItem(registryId,components);
    // Each batch is independently accounted for by the future delivery queue.
    const batches=[];
    for(let n=units;n>0;n-=64)batches.push(Math.min(n,64));
    return {...spec,units,batches};
}
export function previewGive(registryId,components){
    return '/give %player% '+resolveItem(registryId,components).argument+' 1';
}
// Only a server-resolved, authenticated Minecraft nickname is accepted.
// Revalidate snapshot when generating commands; never trust stored raw command text.
export function buildGiveCommands(nickname,snapshot){
    if(typeof nickname!=='string'||!/^[A-Za-z0-9_]{3,16}$/.test(nickname))throw invalid('Nombre de Minecraft no válido.');
    const item=prepareItem(snapshot.registry_id,snapshot.components,snapshot.units);
    return item.batches.map(n=>'give '+nickname+' '+item.argument+' '+n);
}
