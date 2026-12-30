import sharp from 'sharp';
import {imageMagic,uploadFormats} from '../services/imageUploadPolicy.js';
import path from 'path';
import fs from 'fs/promises';
import {randomUUID,createHash} from 'crypto';
import {createReadStream} from 'fs';
import {fileURLToPath} from 'url';
import {pool} from '../config/db.js';
import {catalogRows,imageKey} from '../services/imageCatalog.js';
import {FOLDERS,identify} from '../services/imageIdentity.js';

const BASE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/public/img');

const fail=(status,message)=>Object.assign(new Error(message),{status});
const categoryDir=c=>{
    if(!Object.hasOwn(FOLDERS,c))throw fail(400,'Categoría de imagen no válida.');
    return path.join(BASE,FOLDERS[c]);
};
const validName=n=>{
    if(typeof n!=='string'||n.length>100||!/^[\p{L}\p{N}_ -][\p{L}\p{N}_. -]*\.(webp|png|jpe?g|gif)$/iu.test(n)||n.includes('..'))throw fail(400,'Nombre de imagen no válido.');
    return n;
};
const customName=(value,fallback)=>{
    const base=String(value||'').trim()||fallback;
    return validName(base+'.webp');
};
const target=(c,n)=>path.join(categoryDir(c),validName(n));
const url=(c,n)=>'/img/'+FOLDERS[c]+'/'+n;
const wrap=fn=>async(req,res)=>{
    try{await fn(req,res);}catch(e){
        if(!e.status)console.error('[images]',e.code||e.name);
        res.status(e.status||500).json({message:e.status?e.message:'No se pudo completar la operación de imagen.'});
    }
};
async function regular(p){
    let st;
    try{st=await fs.lstat(p);}catch(e){if(e.code==='ENOENT')throw fail(404,'Imagen no encontrada.');throw e;}
    if(!st.isFile()||st.isSymbolicLink())throw fail(400,'Archivo no válido.');
}
async function webp(input){
    try{
        const claimed=Buffer.isBuffer(input)?imageMagic(input):null;
        if(Buffer.isBuffer(input)&&!claimed)throw Error('Formato no admitido');
        const image=sharp(input,{limitInputPixels:16000000,failOn:'error'});
        const meta=await image.metadata();
        if(!uploadFormats.has(meta.format)||(claimed&&meta.format!==claimed))throw Error('Formato no admitido');
        return await image.resize(512,512,{fit:'inside',withoutEnlargement:true}).webp({lossless:true}).toBuffer();
    }catch{throw fail(400,'No se pudo leer una imagen PNG, JPEG, GIF o WebP válida.');}
}
async function create(p,b){
    try{await fs.writeFile(p,b,{flag:'wx'});}catch(e){if(e.code==='EEXIST')throw fail(409,'Ya existe una imagen con ese nombre.');throw e;}
}
function references(c,n){
    const ref=url(c,n);
    const refs=[['chronicles_shop_products','image',ref],['shop','image_url',ref],['shop_minecraft','image_url',ref],['gacha_items','imagen',ref]];
    if(c==='pokemon')refs.push(['gacha_items','imagen',n]);
    return refs;
}
async function updateRefs(c,n,newName,db){
    const old=references(c,n),next=references(c,newName);
    for(let i=0;i<old.length;i++){
        const [table,col,value]=old[i];
        await db.execute(`UPDATE \`${table}\` SET \`${col}\`=? WHERE BINARY \`${col}\`=BINARY ?`,[next[i][2],value]);
    }
}
async function inUse(c,n){
    for(const [table,col,value] of references(c,n)){
        const [r]=await pool.execute(`SELECT 1 FROM \`${table}\` WHERE BINARY \`${col}\`=BINARY ? LIMIT 1`,[value]);
        if(r.length)return true;
    }
    return false;
}
async function replace(c,n,newName,buffer){
    const oldPath=target(c,n),newPath=target(c,newName);
    await regular(oldPath);
    if(n===newName){
        if(!buffer)return;
        const tmp=oldPath+'.'+randomUUID()+'.tmp';
        await create(tmp,buffer);
        try{await fs.rename(tmp,oldPath);}finally{await fs.unlink(tmp).catch(()=>{});}
        return;
    }
    // Keep the old image until all database references have been committed.
    const data=buffer || (/\.webp$/i.test(n)?await fs.readFile(oldPath):await webp(oldPath));
    await create(newPath,data);
    let conn,committed=false;
    try{
        conn=await pool.getConnection();await conn.beginTransaction();
        await updateRefs(c,n,newName,conn);
        const oldRef=url(c,n),newRef=url(c,newName);
        await conn.execute('UPDATE chronicles_image_aliases SET target_path=? WHERE BINARY target_path=BINARY ?',[newRef,oldRef]);
        await conn.execute('INSERT INTO chronicles_image_aliases(source_path,target_path) VALUES (?,?)',[oldRef,newRef]);
        await conn.commit();committed=true;
    } catch(e){
        if(conn)await conn.rollback().catch(()=>{});
        throw e;
    } finally{
        if(conn)conn.release();
        if(!committed)await fs.unlink(newPath).catch(()=>{});
    }
    // Old URL remains readable for historic snapshots; the alias is hidden from the catalog.
}
async function imageNames(category){
    const dir=categoryDir(category);
    let entries;
    try{entries=await fs.readdir(dir,{withFileTypes:true});}catch(e){if(e.code==='ENOENT')return [];throw e;}
    return entries.filter(e=>e.isFile()&&/\.(webp|png|jpe?g|gif)$/i.test(e.name)).map(e=>e.name).sort((a,b)=>a.localeCompare(b,'es'));
}
async function files(){
    const groups=await Promise.all(Object.keys(FOLDERS).map(async c=>(await imageNames(c)).map(name=>({category:c,name,path:url(c,name)}))));
    return groups.flat().sort((a,b)=>a.name.localeCompare(b.name,'es')||a.category.localeCompare(b.category,'es'));
}
// Compare exact file content as well as normalized names. Limit simultaneous I/O.
const hashCache=new Map();
async function fileHash(file){
    const hash=createHash('sha256');
    for await(const chunk of createReadStream(file))hash.update(chunk);
    return hash.digest('hex');
}
async function withHashes(all){
    const sizes=new Map(),current=new Map();
    for(let i=0;i<all.length;i+=16){
        await Promise.all(all.slice(i,i+16).map(async f=>{
            try{
                const p=target(f.category,f.name),st=await fs.lstat(p);
                if(!st.isFile()||st.isSymbolicLink())return;
                const entry={f,p,stamp:st.size+':'+st.mtimeMs+':'+st.ctimeMs};
                current.set(f.path,entry);
                if(!sizes.has(st.size))sizes.set(st.size,[]);
                sizes.get(st.size).push(entry);
            }catch{}
        }));
    }
    const candidates=[...sizes.values()].filter(g=>g.length>1).flat();
    for(let i=0;i<candidates.length;i+=8){
        await Promise.all(candidates.slice(i,i+8).map(async ({f,p,stamp})=>{
            try{
                const cached=hashCache.get(f.path);
                f.hash=cached?.stamp===stamp?cached.hash:await fileHash(p);
                hashCache.set(f.path,{stamp,hash:f.hash});
            }catch{}
        }));
    }
    for(const key of hashCache.keys())if(!current.has(key))hashCache.delete(key);
    return all;
}
async function aliases(db=pool,lock=false){
    const [rows]=await db.query('SELECT source_path,target_path FROM chronicles_image_aliases'+(lock?' FOR UPDATE':''));
    return Object.fromEntries(rows.map(r=>[r.source_path,r.target_path]));
}
async function protectAlias(c,n,allowTarget=false){
    const ref=url(c,n);
    const [rows]=await pool.execute(allowTarget?'SELECT 1 FROM chronicles_image_aliases WHERE source_path=? LIMIT 1':'SELECT 1 FROM chronicles_image_aliases WHERE source_path=? OR target_path=? LIMIT 1',allowTarget?[ref]:[ref,ref]);
    if(rows.length)throw fail(409,'Esta imagen forma parte de una unificación. Conserva su ruta para no romper referencias anteriores.');
}
export const getImages=wrap(async(req,res)=>{
    const category=req.params.category;
    const map=await aliases();
    if(category==='catalog'){
        const all=await files();
        const [products]=await pool.query('SELECT name,category,subcategory,registry_id,components,image FROM chronicles_shop_products');
        return res.json(catalogRows(await withHashes(all),products,map));
    }
    if(category==='all')return res.json((await files()).filter(f=>!map[f.path]).map(({category,name})=>({category,name})));
    res.json((await imageNames(category)).filter(n=>!map[url(category,n)]));
});
export const mergeImages=wrap(async(req,res)=>{
    const {source,destination}=req.body||{};
    if(typeof source!=='string'||typeof destination!=='string'||source===destination)throw fail(400,'Selecciona dos imágenes diferentes.');
    const all=await files(),a=all.find(f=>f.path===source),b=all.find(f=>f.path===destination);
    if(!a||!b)throw fail(404,'No se encontraron ambas imágenes.');
    const ap=target(a.category,a.name),bp=target(b.category,b.name);
    const [products]=await pool.query('SELECT name,registry_id,components,image FROM chronicles_shop_products');
    const ai=identify(a,products),bi=identify(b,products),sameId=ai.id&&ai.id===bi.id;
    await regular(ap);await regular(bp);
    if(!sameId&&imageKey(a.name)!==imageKey(b.name)&&await fileHash(ap)!==await fileHash(bp))throw fail(400,'Solo pueden unificarse candidatos con el mismo identificador, nombre normalizado o contenido idéntico.');
    const conn=await pool.getConnection();
    try{
        await conn.beginTransaction();
        const map=await aliases(conn,true);
        if(map[source]||map[destination])throw fail(409,'Selecciona imágenes activas, no archivadas.');
        // Historic snapshots and hard-coded URLs are protected by leaving the original file in place.
        for(const [table,col,ref] of references(a.category,a.name)){
            // Bare legacy gacha filenames resolve first to the pokemon folder; otherwise do not assume identity.
            if(ref===a.name&&a.category!=='pokemon')continue;
            await conn.execute(`UPDATE \`${table}\` SET \`${col}\`=? WHERE BINARY \`${col}\`=BINARY ?`,[destination,ref]);
        }
        await conn.execute('UPDATE chronicles_image_aliases SET target_path=? WHERE target_path=?',[destination,source]);
        await conn.execute('INSERT INTO chronicles_image_aliases(source_path,target_path) VALUES (?,?)',[source,destination]);
        await conn.commit();
    }catch(e){await conn.rollback().catch(()=>{});throw e;}finally{conn.release();}
    res.json({message:'Imágenes unificadas. La copia anterior queda archivada para proteger el historial.'});
});
export const uploadImage=wrap(async(req,res)=>{
    const c=req.body.category||'pixelmon';const dir=categoryDir(c);
    if(!req.file)throw fail(400,'No se ha subido ninguna imagen.');
    const n=customName(req.body.customName,'img-'+randomUUID());
    const b=await webp(req.file.buffer);await fs.mkdir(dir,{recursive:true});await create(target(c,n),b);
    res.json({message:'Imagen subida.',filename:n,category:c});
});
export const deleteImage=wrap(async(req,res)=>{
    const c=req.params.category,n=validName(req.params.filename),p=target(c,n);
    await regular(p);
    await protectAlias(c,n);
    if(await inUse(c,n))throw fail(409,'La imagen está en uso. Cambia primero la imagen del producto o recompensa.');
    await fs.unlink(p);res.json({message:'Imagen eliminada correctamente.'});
});
export const replaceImage=wrap(async(req,res)=>{
    const c=req.params.category,n=validName(req.params.filename);
    if(req.body.category&&req.body.category!==c)throw fail(400,'La categoría no coincide.');
    const next=customName(req.body.customName,n.replace(/\.[^.]+$/,''));
    await protectAlias(c,n,true);
    await replace(c,n,next,req.file?await webp(req.file.buffer):null);
    res.json({message:'Imagen actualizada correctamente.',filename:next});
});
export const convertImage=wrap(async(req,res)=>{
    const c=req.params.category,n=validName(req.params.filename);
    await regular(target(c,n));
    await protectAlias(c,n,true);
    if(/\.webp$/i.test(n))return res.json({message:'La imagen ya es WebP.',filename:n});
    const next=n.replace(/\.[^.]+$/,'.webp');
    await replace(c,n,next,await webp(target(c,n)));
    res.json({message:'Imagen convertida a WebP.',filename:next});
});
