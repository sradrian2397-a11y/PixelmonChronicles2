import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const scriptDir=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(scriptDir,'../..');
const img=path.join(root,'frontend','public','img');
const apply=process.argv.includes('--aplicar');
const manifest=JSON.parse(await fs.readFile(path.join(scriptDir,'image-cleanup-manifest.json'),'utf8'));
const sha=async p=>createHash('sha256').update(await fs.readFile(p)).digest('hex');
const exists=async p=>{try{return (await fs.lstat(p)).isFile();}catch(e){if(e.code==='ENOENT')return false;throw e;}};
const normalize=s=>String(s??'').replace(/\\/g,'/').replace(/\/{2,}/g,'/').toLowerCase();
const qid=s=>'\x60'+String(s).replace(/\x60/g,'\x60\x60')+'\x60';
const skipDirs=new Set(['node_modules','.git','build','dist','coverage','scripts','logs']);
const refsDb=new Set(),refsCode=new Set();
let pool;
let plan=[],retained=[],already=0;
function addRef(value,target){
 const val=normalize(value);
 for(const x of manifest.shops){
  // Literal exact filenames (legacy manager) and explicit shop paths.
  if(val===x.path.toLowerCase()||val.includes('img/shops/'+x.path.toLowerCase()))target.add('shops/'+x.path);
 }
 // The pixelmon:pokemon/... source identifiers are NOT web URLs.
 for(const m of val.matchAll(/img\/pokedex\/pokemon\/([a-z0-9_./-]+?\/sprite\.png)/g))
  target.add('pokedex/pokemon/'+m[1]);
}
async function scanCode(dir){
 let entries;try{entries=await fs.readdir(dir,{withFileTypes:true});}catch(e){if(e.code==='ENOENT')return;throw e;}
 for(const entry of entries){
  if(entry.isSymbolicLink())continue;
  const p=path.join(dir,entry.name);
  if(entry.isDirectory()){if(!skipDirs.has(entry.name)&&entry.name!=='img')await scanCode(p);continue;}
  if(!/\.(?:[cm]?js|jsx|tsx?|json|html|scss|css|php)$/i.test(entry.name))continue;
  const val=normalize(await fs.readFile(p,'utf8'));
  addRef(val,refsCode);
  // A standalone filename may be joined to a path at runtime. Keep it conservatively.
  for(const x of manifest.shops)if(val.includes(x.path.toLowerCase()))refsCode.add('shops/'+x.path);
 }
}
async function scanDb(){
 // config/db.js carga dotenv desde la carpeta backend, igual que npm run dev.
 process.chdir(path.join(root,'backend'));
 ({pool}=await import('../config/db.js'));
 const [[db]]=await pool.query('SELECT DATABASE() AS db');
 if(db.db!=='s1_bot')throw new Error('La base de datos configurada no es s1_bot; no se borrará nada.');
 const [[shop]]=await pool.query("SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chronicles_shop_products'");
 if(!Number(shop.n))throw new Error('No existe chronicles_shop_products; se cancela la limpieza.');
 const [columns]=await pool.query(`
 SELECT c.TABLE_NAME AS t,c.COLUMN_NAME AS c FROM information_schema.COLUMNS c
 JOIN information_schema.TABLES t ON t.TABLE_SCHEMA=c.TABLE_SCHEMA AND t.TABLE_NAME=c.TABLE_NAME
 WHERE c.TABLE_SCHEMA=DATABASE() AND t.TABLE_TYPE='BASE TABLE'
 AND c.DATA_TYPE IN ('char','varchar','tinytext','text','mediumtext','longtext','json','enum','set')`);
 const names=manifest.shops.map(x=>x.path.toLowerCase());
 const args=Array(names.length).fill('?').join(',');
 for(const c of columns){
  const expression='LOWER(REPLACE(CONVERT('+qid(c.c)+' USING utf8mb4),CHAR(92),\'/\'))';
  const sql='SELECT DISTINCT '+expression+' AS value FROM '+qid(c.t)+' WHERE '+expression+" LIKE '%img%shops%' OR "+expression+" LIKE '%img%pokedex%' OR "+expression+' IN ('+args+')';
  const [values]=await pool.query(sql,names);
  for(const row of values)addRef(row.value,refsDb);
 }
}
async function candidate(key,png,webp,entry){
 if(!await exists(png)){already++;return;}
 if(refsCode.has(key)||refsDb.has(key)){retained.push([key,'referencia en código o BD']);return;}
 if(!await exists(webp)){retained.push([key,'no existe el WebP']);return;}
 if(await sha(png)!==entry.png){retained.push([key,'PNG distinto al original entregado']);return;}
 if(await sha(webp)!==entry.webp){retained.push([key,'WebP distinto al validado']);return;}
 plan.push({key,png,webp,entry});
}
try{
 if(!await exists(path.join(root,'frontend','src','pages','Pokedex.jsx')))throw new Error('No se encuentra el frontend.');
 const spriteCode=await fs.readFile(path.join(root,'frontend','src','pages','Pokedex.jsx'),'utf8');
 if(!spriteCode.includes('failedWebp')||!spriteCode.includes("'.webp'"))throw new Error('No se ha instalado el componente WebP de la Pokédex.');
 console.log('Comprobando referencias en el código y en la base de datos configurada...');
 await scanCode(path.join(root,'frontend','src'));
 await scanCode(path.join(root,'frontend','public'));
 await scanCode(path.join(root,'backend'));
 await scanDb();
 for(const x of manifest.pokedex){
  const key='pokedex/pokemon/'+x.path;
  const png=path.join(img,key);
  const webp=png.replace(/\.png$/i,'.webp');
  await candidate(key,png,webp,x);
 }
 for(const x of manifest.shops){
  const key='shops/'+x.path;
  await candidate(key,path.join(img,key),path.join(img,'shops',x.replacement),x);
 }
 console.log('PNG seguros para retirar: '+plan.length+'; ya retirados: '+already+'; conservados: '+retained.length);
 for(const [key,reason] of retained)console.log('CONSERVADO '+key+' — '+reason);
 if(!apply){console.log('Simulación: ningún archivo borrado. Usa --aplicar para hacer la limpieza.');}
 else{
  // Revalidar cada pareja por si un fichero cambió después del inventario.
  let removed=0;
  for(const p of plan){
   if(!await exists(p.png)||!await exists(p.webp)||await sha(p.png)!==p.entry.png||await sha(p.webp)!==p.entry.webp)throw new Error('Cambió un archivo durante la limpieza: '+p.key);
   await fs.unlink(p.png);removed++;
  }
  console.log('PNG eliminados: '+removed+'. Los WebP y las imágenes personalizadas se conservan.');
 }
 const extras=[];
 const dir=path.join(img,'shops');
 for(const name of await fs.readdir(dir))if(/\.png$/i.test(name)&&!manifest.shops.some(x=>x.path===name))extras.push(name);
 if(extras.length)console.log('PNG de tienda no incluidos en el parche (no se borran): '+extras.join(', '));
}catch(e){console.error('Limpieza interrumpida: '+e.message);process.exitCode=1;}
finally{if(pool)await pool.end();}
