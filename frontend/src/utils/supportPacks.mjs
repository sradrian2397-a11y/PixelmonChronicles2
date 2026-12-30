// Display-only: this shop tab has no real purchase or wallet transport.
export const SUPPORT_STORE_CODE='apoyo';
export const SUPPORT_STORE=Object.freeze({code:SUPPORT_STORE_CODE,name:'Packs de apoyo'});
export function orderedStores(shops=[]){
 const normal=shops.filter(s=>s.code!==SUPPORT_STORE_CODE&&s.code!=='server');
 const chronicles=shops.find(s=>s.code==='server');
 return [...(chronicles?[chronicles]:[]),SUPPORT_STORE,...normal];
}
const euro=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',minimumFractionDigits:0,maximumFractionDigits:2});
const euroCents=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',minimumFractionDigits:2,maximumFractionDigits:2});
export const formatSupportPrice=cents=>!Number.isSafeInteger(cents)||cents<0?'—':(cents%100?euroCents:euro).format(cents/100);
export function localSupportImage(v){
 return typeof v==='string'&&v.length<=250&&!v.includes('..')&&/^\/img\/(?:[\p{L}\p{N}_ -]+\/)*[\p{L}\p{N}_ .-]+\.(?:png|webp|jpe?g|gif)$/iu.test(v)?v:'';
}
