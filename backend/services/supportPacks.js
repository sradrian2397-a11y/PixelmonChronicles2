import {readFileSync} from 'node:fs';

const KEY='support_packs';
const defaults=JSON.parse(readFileSync(new URL('../data/support-packs-default.json',import.meta.url),'utf8'));
const ids=['colaborador','explorador','guardian'];
const tones=['bronze','blue','gold'];
const error=(status,message)=>Object.assign(new Error(message),{status});
const invalid=field=>{throw error(400,'Revisa el campo: '+field+'.');};
const object=(o,keys,field)=>{
 if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).length!==keys.length||keys.some(k=>!Object.hasOwn(o,k)))invalid(field);
 return o;
};
function str(v,max,field,empty=false){
 if(typeof v!=='string'||v.length>max||(!empty&&!v.trim())||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v))invalid(field);
 return v.trim();
}
function integer(v,min,max,field){if(!Number.isSafeInteger(v)||v<min||v>max)invalid(field);return v;}
export function validImage(v){
 return typeof v==='string'&&v.length<=250&&!v.includes('..')&&/^\/img\/(?:[\p{L}\p{N}_ -]+\/)*[\p{L}\p{N}_ .-]+\.(?:png|webp|jpe?g|gif)$/iu.test(v);
}
function items(arr,field){
 if(!Array.isArray(arr)||arr.length>80)invalid(field);
 return arr.map((item,i)=>{
  object(item,['name','quantity','image'],field);
  const name=str(item.name,100,field+' nombre '+(i+1));
  if(item.image!==''&&!validImage(item.image))invalid(field+' imagen '+(i+1));
  return {name,quantity:integer(item.quantity,1,4096,field+' cantidad '+(i+1)),image:item.image};
 });
}
export function validateSupportCatalog(input){
 object(input,['title','description','notes','seasonal','supplies'],'catálogo');
 if(!Array.isArray(input.seasonal)||input.seasonal.length!==3)invalid('packs de temporada');
 const seasonal=input.seasonal.map((p,i)=>{
  object(p,['id','name','badge','tone','priceCents','storageLabel','slots','features','items'],'pack de temporada');
  if(p.id!==ids[i]||!tones.includes(p.tone))invalid('identificador o color del pack');
  if(!Array.isArray(p.features)||p.features.length>30)invalid('ventajas del pack');
  return {id:p.id,name:str(p.name,80,'nombre'),badge:str(p.badge,120,'distintivo',true),tone:p.tone,priceCents:integer(p.priceCents,0,100000,'precio'),storageLabel:str(p.storageLabel,80,'nombre del cofre',true),slots:integer(p.slots,0,999,'espacios'),features:p.features.map(v=>str(v,180,'ventaja')),items:items(p.items,'objetos del pack')};
 });
 const p=object(input.supplies,['name','badge','description','priceCents','weeklyLimit','notes','items'],'suministros');
 return {title:str(input.title,120,'título'),description:str(input.description,1500,'introducción',true),notes:str(input.notes,1500,'nota del catálogo',true),seasonal,supplies:{name:str(p.name,80,'nombre de suministros'),badge:str(p.badge,120,'distintivo de suministros',true),description:str(p.description,1500,'descripción de suministros',true),priceCents:integer(p.priceCents,0,100000,'precio de suministros'),weeklyLimit:integer(p.weeklyLimit,0,100,'límite semanal'),notes:str(p.notes,1000,'nota de suministros',true),items:items(p.items,'objetos de suministros')}};
}
export function defaultSupportCatalog(){return validateSupportCatalog(structuredClone(defaults));}
async function assertAdmin(db,id){
 const [rows]=await db.execute('SELECT rol FROM users WHERE id=? FOR UPDATE',[id]);
 if(rows.length!==1||rows[0].rol!=='administrador')throw error(403,'Acceso denegado.');
}
export function createSupportPacks(pool){
 return {
  async read(){
   const [rows]=await pool.execute('SELECT payload,revision FROM chronicles_home_content WHERE section_key=?',[KEY]);
   if(!rows.length)return {revision:0,content:defaultSupportCatalog()};
   const revision=Number(rows[0].revision);
   if(rows.length!==1||!Number.isSafeInteger(revision)||revision<1)throw Error('Revisión inválida');
   return {revision,content:validateSupportCatalog(typeof rows[0].payload==='string'?JSON.parse(rows[0].payload):rows[0].payload)};
  },
  async save(id,body){
   object(body,['revision','content'],'petición');
   const revision=integer(body.revision,0,4294967294,'revisión');
   const content=validateSupportCatalog(body.content);
   const db=await pool.getConnection();
   try{
    await db.beginTransaction();
    await assertAdmin(db,id);
    if(revision===0){
     try{await db.execute('INSERT INTO chronicles_home_content(section_key,payload,revision) VALUES(?,?,1)',[KEY,JSON.stringify(content)]);}
     catch(e){if(e.code==='ER_DUP_ENTRY')throw error(409,'El catálogo ha cambiado. Recarga antes de guardar.');throw e;}
    }else{
     const [r]=await db.execute('UPDATE chronicles_home_content SET payload=?,revision=revision+1 WHERE section_key=? AND revision=?',[JSON.stringify(content),KEY,revision]);
     if(r.affectedRows!==1)throw error(409,'El catálogo ha cambiado. Recarga antes de guardar.');
    }
    await db.commit();
    return {revision:revision+1,content};
   }catch(e){await db.rollback();throw e;}finally{db.release();}
  },
  async search(q){
   const query=str(q??'',80,'búsqueda',true);
   if(query.length<2)return [];
   const [rows]=await pool.execute("SELECT DISTINCT name,image FROM chronicles_shop_products WHERE active=1 AND delivery='item' AND name LIKE CONCAT('%',?,'%') AND image<>'' ORDER BY name LIMIT 40",[query]);
   return rows.filter(r=>typeof r.name==='string'&&validImage(r.image)).map(r=>({name:r.name,image:r.image}));
  }
 };
}
