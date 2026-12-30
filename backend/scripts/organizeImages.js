import 'dotenv/config';
import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {pool} from '../config/db.js';
import {FOLDERS,planOrganization} from '../services/imageIdentity.js';
const base=fileURLToPath(new URL('../../frontend/public/img/',import.meta.url));
const backup=fileURLToPath(new URL('../image-backups/',import.meta.url));
const apply=process.argv.includes('--apply');
const folders=Object.entries(FOLDERS).sort((a,b)=>b[1].length-a[1].length);
const valid=/^[^/\\\x00-\x1f]+\.(webp|png|jpe?g|gif)$/i;
function local(ref){
 const match=folders.find(([,folder])=>ref.startsWith('/img/'+folder+'/'));
 if(!match)throw new Error('Ruta fuera del inventario: '+ref);
 const name=ref.slice(('/img/'+match[1]+'/').length);
 if(!valid.test(name)||name.includes('..'))throw new Error('Nombre no válido: '+ref);
 return path.join(base,match[1],name);
}
async function scan(){
 const rows=[];
 for(const [category,folder] of folders){
  let files;try{files=await fs.readdir(path.join(base,folder),{withFileTypes:true});}catch(e){if(e.code==='ENOENT')continue;throw e;}
  for(const f of files)if(f.isFile()&&valid.test(f.name)&&!f.name.includes('..'))rows.push({category,name:f.name,path:'/img/'+folder+'/'+f.name});
 }
 return rows.sort((a,b)=>a.path.localeCompare(b.path,'es'));
}
async function stat(p){try{return await fs.lstat(p);}catch(e){if(e.code==='ENOENT')return null;throw e;}}
async function regular(p){const s=await stat(p);if(!s?.isFile()||s.isSymbolicLink())throw new Error('No es una imagen regular: '+p);return s;}
async function linkOrCopy(source,dest){
 try{await fs.link(source,dest);}catch(e){if(!['EXDEV','EPERM','ENOTSUP','EACCES'].includes(e.code))throw e;await fs.copyFile(source,dest,constants.COPYFILE_EXCL);}
}
async function rewrite(conn,src,dst){
 for(const [table,col] of [['chronicles_shop_products','image'],['shop','image_url'],['shop_minecraft','image_url'],['gacha_items','imagen']]){
  await conn.execute(`UPDATE \`${table}\` SET \`${col}\`=? WHERE BINARY \`${col}\`=BINARY ?`,[dst,src]);
 }
 // The historical filename-only convention resolves to /img/pokemon.
 if(src.startsWith('/img/pokemon/'))await conn.execute('UPDATE gacha_items SET imagen=? WHERE BINARY imagen=BINARY ?',[dst,path.basename(src)]);
 await conn.execute('UPDATE chronicles_image_aliases SET target_path=? WHERE BINARY target_path=BINARY ?',[dst,src]);
 await conn.execute('INSERT INTO chronicles_image_aliases(source_path,target_path) VALUES (?,?) ON DUPLICATE KEY UPDATE target_path=VALUES(target_path)',[src,dst]);
}
async function makeCompatibilityLink(src,dst){
 if(src===dst||src.toLowerCase()===dst.toLowerCase()||path.extname(src).toLowerCase()!==path.extname(dst).toLowerCase())return false;
 const a=local(src),b=local(dst),sa=await stat(a),sb=await regular(b);
 if(!sa)return false;
 if(!sa.isFile()||sa.isSymbolicLink())throw new Error('No se modifica un enlace simbólico: '+src);
 if(sa.dev===sb.dev&&sa.ino===sb.ino)return false;
 const dir=path.join(backup,src.slice('/img/'.length).split('/').slice(0,-1).join(path.sep));
 await fs.mkdir(dir,{recursive:true});
 const saved=path.join(dir,randomUUID()+'-'+path.basename(a)),temp=a+'.'+randomUUID()+'.tmp';
 // Original is recoverable outside public; never overwrite it with an irreversible operation.
 await linkOrCopy(b,temp);
 try{
  await fs.rename(a,saved);
  try{await fs.rename(temp,a);}catch(e){await fs.rename(saved,a);throw e;}
 }finally{await fs.unlink(temp).catch(()=>{});}
 return true;
}
try{
 const all=await scan();
 const [products]=await pool.query('SELECT name,category,subcategory,registry_id,components,image FROM chronicles_shop_products');
 const [aliasRows]=await pool.query('SELECT source_path,target_path FROM chronicles_image_aliases');
 const aliases=Object.fromEntries(aliasRows.map(x=>[x.source_path,x.target_path]));
 const plan=planOrganization(all,products,aliases);
 const changes=plan.filter(p=>p.members.some(m=>m!==p.target));
 console.log('Archivos encontrados:',all.length,'· imágenes activas previstas:',plan.length,'· operaciones:',changes.length);
 console.log('Por carpeta:',JSON.stringify(plan.reduce((a,x)=>(a[x.origin]=(a[x.origin]||0)+1,a),{})));
 for(const p of changes.filter(x=>x.members.length>1))console.log('Unificar:',p.members.join(' + '),'->',p.target);
 if(!apply){console.log('Simulación: no se modificó ningún archivo ni dato. Ejecuta con --apply para aplicar.');}
 else{
  // Each group gets its own transaction. Original assets remain reachable if any group fails.
  let done=0;
  for(const p of changes){
   const dest=local(p.target),source=local(p.source);
   await regular(source);
   let created=false,conn;
   try{
    if(!await stat(dest)){
     await fs.mkdir(path.dirname(dest),{recursive:true});await linkOrCopy(source,dest);created=true;
    }else{
     await regular(dest);
     if(!p.members.includes(p.target))throw new Error('La ruta destino está ocupada: '+p.target);
    }
    conn=await pool.getConnection();await conn.beginTransaction();
    for(const src of p.members)if(src!==p.target)await rewrite(conn,src,p.target);
    await conn.commit();done++;
   }catch(e){if(conn)await conn.rollback().catch(()=>{});if(created)await fs.unlink(dest).catch(()=>{});throw e;}
   finally{conn?.release();}
  }
  // Old static URLs and history snapshots stay valid. A hardlink shares the canonical picture on NTFS.
  const [rows]=await pool.query('SELECT source_path,target_path FROM chronicles_image_aliases');
  let linked=0,issues=0;
  for(const r of rows){
   try{if(await makeCompatibilityLink(r.source_path,r.target_path))linked++;}
   catch(e){issues++;console.warn('Conservada ruta anterior:',r.source_path,e.message);}
  }
  console.log('Grupos aplicados:',done,'· rutas compatibles actualizadas:',linked,'· incidencias:',issues);
  console.log('Originales sustituidos respaldados en backend/image-backups.');
 }
}catch(e){console.error('Organización interrumpida:',e.message);process.exitCode=1;}
finally{await pool.end();}
