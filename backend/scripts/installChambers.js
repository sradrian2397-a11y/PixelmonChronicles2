import 'dotenv/config';
import fs from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {pool} from '../config/db.js';
import {FOLDERS} from '../services/imageIdentity.js';
import {validGachaImage} from '../services/gachaImage.js';
import {buildSeed,seedStats} from '../services/gachaChamberSeed.js';
import {normalizeRates,validateChamberPrize,CHAMBER_NAMES} from '../services/gachaChambers.js';

const apply=process.argv.includes('--apply');
const base=fileURLToPath(new URL('../../frontend/public/img/',import.meta.url));
const catalog=JSON.parse(readFileSync(new URL('../data/chamber-catalog-v7.json',import.meta.url),'utf8'));

async function scan(){
 const files=[];
 for(const [category,folder] of Object.entries(FOLDERS)){
  let entries;try{entries=await fs.readdir(path.join(base,folder),{withFileTypes:true});}
  catch(e){if(e.code==='ENOENT')continue;throw e;}
  for(const entry of entries){
   const ref='/img/'+folder+'/'+entry.name;
   if(entry.isFile()&&validGachaImage(ref))files.push({category,name:entry.name,path:ref});
  }
 }
 return files;
}
async function migrate(){
 const [cols]=await pool.query('SHOW COLUMNS FROM gacha_items');
 const exists=new Set(cols.map(x=>x.Field));
 const definitions={
  key_type:'TINYINT UNSIGNED NULL DEFAULT NULL',
  unlock_week:'TINYINT UNSIGNED NOT NULL DEFAULT 1',
  enabled:'TINYINT(1) NOT NULL DEFAULT 1',
  seed_code:'VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL DEFAULT NULL'
 };
 const missing=Object.entries(definitions).filter(([col])=>!exists.has(col));
 if(missing.length)await pool.query('ALTER TABLE gacha_items '+missing.map(([col,def])=>'ADD COLUMN '+col+' '+def).join(', '));
 const [indexes]=await pool.query('SHOW INDEX FROM gacha_items');
 if(!indexes.some(i=>i.Key_name==='uq_chambers_seed_code'))
  await pool.query('ALTER TABLE gacha_items ADD UNIQUE KEY uq_chambers_seed_code (seed_code)');
 if(!indexes.some(i=>i.Key_name==='ix_chambers_pool'))
  await pool.query('ALTER TABLE gacha_items ADD KEY ix_chambers_pool (key_type,enabled,unlock_week)');
 await pool.query(`CREATE TABLE IF NOT EXISTS chronicles_gacha_chamber_rates (
  key_type TINYINT UNSIGNED NOT NULL,
  rareza VARCHAR(20) NOT NULL,
  weight_bp SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (key_type,rareza)
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}
async function save(seed){
 const c=await pool.getConnection();let created=0,unchanged=0;
 try{
  await c.beginTransaction();
  const [existing]=await c.query('SELECT seed_code FROM gacha_items WHERE seed_code IS NOT NULL FOR UPDATE');
  const seen=new Set(existing.map(p=>p.seed_code));
  const [existingRates]=await c.query('SELECT key_type,rareza,weight_bp FROM chronicles_gacha_chamber_rates FOR UPDATE');
  for(const key of [1,2,3,4]){
   const old=existingRates.filter(r=>Number(r.key_type)===key);
   if(old.length){normalizeRates(old);continue;} // Respect future manual adjustments.
   for(const r of seed.rates.filter(x=>x.key_type===key))
    await c.execute('INSERT INTO chronicles_gacha_chamber_rates(key_type,rareza,weight_bp) VALUES(?,?,?)',[key,r.rareza,r.weight_bp]);
  }
  for(const p of seed.prizes){
   if(seen.has(p.seed_code)){unchanged++;continue;}
   const validated=validateChamberPrize({...p,id:null,enabled:true});
   await c.execute('INSERT INTO gacha_items(name,rareza,peso,imagen,comando_mc,key_type,unlock_week,enabled,seed_code) VALUES(?,?,?,?,?,?,?,?,?)',
    [validated.name,validated.rareza,validated.peso,validated.imagen,validated.comando_mc,validated.key_type,validated.unlock_week,validated.enabled,p.seed_code]);
   created++;
  }
  await c.commit();
  console.log('Nuevos premios:',created,'· Premios previamente instalados conservados:',unchanged);
 }catch(e){await c.rollback();throw e;}finally{c.release();}
}
try{
 const [engines]=await pool.query("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gacha_items'");
 if(engines.length!==1||engines[0].ENGINE!=='InnoDB')throw Error('gacha_items debe usar InnoDB antes de instalar el catálogo.');
 const [products]=await pool.query("SELECT name,registry_id,components,image,unlock_week,category,subcategory FROM chronicles_shop_products WHERE delivery='item'");
 const [aliasRows]=await pool.query('SELECT source_path,target_path FROM chronicles_image_aliases');
 const [keys]=await pool.query("SELECT p.code,p.unlock_week,p.price FROM chronicles_shop_products p JOIN chronicles_shops s ON s.id=p.shop_id WHERE s.code='server' AND s.currency='PC' AND p.delivery='key' AND p.code IN ('key-1','key-2','key-3','key-4')");
 const [seasons]=await pool.query("SELECT ultraspace_week FROM chronicles_seasons WHERE code='chronicles-2'");
 if(keys.length!==4||seasons.length!==1)throw Error('No se han encontrado las cuatro llaves y la temporada Chronicles 2.');
 const keyWeeks=Object.fromEntries(keys.map(k=>[Number(k.code.slice(-1)),Number(k.unlock_week)]));
 if(Object.values(keyWeeks).some(w=>!Number.isInteger(w)||w<1||w>6))throw Error('Semana de desbloqueo de llave no válida.');
 const seed=buildSeed(catalog,await scan(),products,Object.fromEntries(aliasRows.map(x=>[x.source_path,x.target_path])));
 console.log('Premios previstos:',catalog.prizes.length,'· Imágenes válidas:',seed.prizes.length,'· Incidencias:',seed.missing.length);
 for(const p of seed.missing)console.warn('Imagen no encontrada:',p.identity,'·',p.name,'·',p.code);
 if(seed.missing.length)throw Error('Faltan imágenes. No se modificarán los datos; revisa estas rutas antes de aplicar.');
 for(const p of seed.prizes)validateChamberPrize({...p,id:null,enabled:true});
 const stats=seedStats(seed,keyWeeks,Number(seasons[0].ultraspace_week));
 for(const s of stats){
  console.log(CHAMBER_NAMES[s.key]+':',s.count,'premios · Semana de apertura:',keyWeeks[s.key],'· Precio actual:',keys.find(k=>k.code==='key-'+s.key).price,'PC');
  for(const w of s.weeks)console.log('  Semana '+w.week+': '+w.eligible+' premios · '+w.rarities.map(r=>r.rareza+' '+(r.probabilidad/100).toFixed(2)+'%').join(' / '));
 }
 if(!apply)console.log('Simulación: ningún dato modificado. Si es correcto, repite con --apply.');
 else{
  // DDL is additive and uses its own commits. Prize insertion is atomic.
  await migrate();await save(seed);
  console.log('Instalación finalizada. El catálogo anterior permanece guardado sin cámara y no participa en las tiradas. No se han tocado saldos, llaves ni historiales.');
 }
}catch(e){console.error('No se pudo completar la instalación:',e.message);process.exitCode=1;}
finally{await pool.end();}
