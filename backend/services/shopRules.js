import {resolveItem} from './itemDelivery.js';
const invalid = message => Object.assign(new Error(message), { status: 400 });
const str = (v, max, field, required=false) => {
  if(typeof v !== 'string' || v.length > max || (required && !v.trim())) throw invalid('Revisa '+field+'.');
  return v.trim();
};
const number = (v, min, max, field, nullable=false) => {
  if(nullable && (v===null || v===undefined || v==='')) return null;
  if(!Number.isInteger(v) || v<min || v>max) throw invalid('Revisa '+field+'.');
  return v;
};
export function available(product, season) {
  const weekly=product.code==='key-weekly'&&product.shop_code==='server'&&product.currency==='PC'&&product.delivery==='key'&&Number(product.unlock_week)===1;
  return Boolean(product.active && product.shop_active && product.price > 0 && (
    (season.status==='active' && product.unlock_week <= season.progression_week) ||
    (weekly && ['draft','scheduled'].includes(season.status))
  ));
}
export function normalizeProduct(input) {
  if(!input || typeof input!=='object' || Array.isArray(input)) throw invalid('Producto inválido.');
  const p={};
  p.shop_id=number(input.shop_id,1,2147483647,'la tienda');
  p.name=str(input.name,200,'el nombre',true);
  p.description=str(input.description??'',1000,'la descripción');
  p.category=str(input.category,100,'la categoría',true);
  p.subcategory=str(input.subcategory??'',100,'la subcategoría');
  p.registry_id=str(input.registry_id??'',191,'el identificador')||null;
  if(p.registry_id && !/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(p.registry_id)) throw invalid('Identificador de Minecraft no válido.');
  let components=input.components??{};
  if(typeof components==='string') { try{components=JSON.parse(components);}catch{throw invalid('Componentes del objeto no válidos.');} }
  if(!components||typeof components!=='object'||Array.isArray(components)||JSON.stringify(components).length>4096)throw invalid('Componentes del objeto no válidos.');
  p.components=JSON.stringify(components);
  p.image=str(input.image??'',500,'la imagen');
  // No aceptar URLs externas ni rutas que puedan escapar de /img.
  if(p.image && (!/^\/img\/[\p{L}\p{N}_./% -]+\.(?:png|webp|jpe?g|gif)$/iu.test(p.image) || p.image.includes('..') || /%2e|%2f|%5c/i.test(p.image)))throw invalid('Selecciona una imagen local válida.');
  p.price=number(input.price,1,1000000000,'el precio',true);
  p.discount5=number(input.discount5,0,50,'el descuento de 5',true);
  p.discount10=number(input.discount10,0,50,'el descuento de 10',true);
  p.unlock_week=number(input.unlock_week,1,6,'la semana');
  p.player_limit=number(input.player_limit,1,1000000,'el límite individual',true);
  if(!['item','manual','key'].includes(input.delivery))throw invalid('Tipo de entrega inválido.');
  p.delivery=input.delivery;
  if(typeof input.active!=='boolean')throw invalid('Estado inválido.');
  p.active=input.active?1:0;
  if(p.active && (!p.price || (p.delivery==='item'&&!p.registry_id)))throw invalid('Para publicar, establece el precio y el identificador del objeto.');
  if(p.active&&p.delivery==='item')resolveItem(p.registry_id,p.components);
  if(p.delivery!=='item'&&(p.discount5!==null||p.discount10!==null))throw invalid('Los packs solo se permiten en objetos.');
  return p;
}
export function normalizeShop(input){
  if(!input||typeof input!=='object')throw invalid('Tienda inválida.');
  const name=str(input.name,100,'el nombre',true), description=str(input.description??'',500,'la descripción');
  if(typeof input.active!=='boolean')throw invalid('Estado inválido.');
  if(!['PD','PC'].includes(input.currency))throw invalid('Moneda inválida.');
  return {name,description,active:input.active?1:0,currency:input.currency};
}
export function packPrice(product,size){
  if(![1,5,10].includes(size)||!Number.isInteger(product.price)||product.price<=0)throw invalid('Pack no válido.');
  const discount=size===1?0:product['discount'+size];
  if(discount==null)throw invalid('Pack no disponible.');
  return Math.floor(product.price*size*(100-discount)/100);
}
