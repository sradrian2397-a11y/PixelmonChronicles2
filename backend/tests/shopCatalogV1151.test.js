import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalog,validateCatalog,planCatalogChanges,applyCatalogChanges} from '../services/shopCatalogV1151.js';
import {plan as previous} from '../services/economyV115.js';
import {resolveItem,previewGive} from '../services/itemDelivery.js';
import {available} from '../services/shopRules.js';
import {gachaImageUrl} from '../services/gachaImage.js';
function fixture(){
 const shops=[structuredClone(catalog.minecraftShop),...previous.shops.map((s,i)=>({...s.after,id:s.before?.id??20+i}))];
 const rows=[...catalog.products.filter(p=>p.before).map(p=>structuredClone(p.before)),...previous.products.map((p,i)=>{const {shop,...product}=p;return {...product,shop_id:shops.find(s=>s.code===shop).id,id:1000+i};}),{id:4000,shop_id:1,code:'existing',registry_id:'pixelmon:choice_band',active:1,price:2000,image:'/img/pixelmon/ChoiceBand.webp'}];
 const season=structuredClone(previous.season),log=[];
 const decode=(k,v)=>k==='components'&&typeof v==='string'?JSON.parse(v):v;
 const c={execute:async(sql,args)=>{
  log.push([sql,args]);if(sql.startsWith('SELECT ')){const t=sql.match(/ FROM (\w+)/)[1];return [structuredClone(t==='chronicles_seasons'?[season]:t==='chronicles_shops'?shops:rows)];}
  if(sql.startsWith('UPDATE chronicles_shop_products SET ')){const keys=sql.split(' SET ')[1].split(' WHERE ')[0].split(',').map(s=>s.split('=')[0]);const row=rows.find(x=>x.id===args.at(-1));Object.assign(row,Object.fromEntries(keys.map((k,i)=>[k,decode(k,args[i])])));return [{affectedRows:1}];}
  if(sql.startsWith('INSERT INTO chronicles_shop_products')){const keys=sql.match(/\(([^)]+)\) VALUES/)[1].split(',');rows.push({id:Math.max(...rows.map(x=>x.id))+1,...Object.fromEntries(keys.map((k,i)=>[k,decode(k,args[i])]))});return [{affectedRows:1}];}
  throw Error(sql);
 }};return {c,shops,rows,season,log};
}
test('948 Minecraft products: survival selection, names, exact allowlisted IDs, valid pictures',()=>{
 assert.equal(validateCatalog(),true);assert.equal(catalog.products.length,948);
 for(const {after:p} of catalog.products){assert.equal(resolveItem(p.registry_id,{}).argument,p.registry_id);assert.throws(()=>resolveItem(p.registry_id,{arbitrary:true}));assert.equal(previewGive(p.registry_id,p.components),'/give %player% '+p.registry_id+' 1');assert.equal(gachaImageUrl(p.image,{legacy:false}),p.image);const png=readFileSync(new URL('../../frontend/public'+p.image,import.meta.url));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');}
 for(const p of catalog.modImages)assert.equal(readFileSync(new URL('../../frontend/public'+p.image,import.meta.url)).subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 const items=new Map(catalog.products.map(p=>[p.after.registry_id,p.after]));for(const bad of ['nether_star','bedrock','diamond_sword','netherite_pickaxe','elytra','barrier','command_block','diamond','ancient_debris','golden_apple','spawn_egg','tnt'])assert.ok(!items.has('minecraft:'+bad));
 assert.ok(items.has('minecraft:oak_log'));assert.ok(items.has('minecraft:bread'));assert.equal(items.get('minecraft:iron_sword').unlock_week,2);assert.equal(items.get('minecraft:end_stone').unlock_week,5);
 const enabled=p=>({...p,shop_active:true,shop_code:'minecraft',currency:'PD'});assert.equal(available(enabled(items.get('minecraft:iron_sword')),{status:'active',progression_week:1}),false);assert.equal(available(enabled(items.get('minecraft:iron_sword')),{status:'active',progression_week:6}),true);
});
test('preflight read only, updates 11 old drafts in place, inserts 937 and updates 39 images, idempotent',async()=>{
 const f=fixture(),old=JSON.stringify(f.rows),untouched=structuredClone(f.rows.at(-1));const s=await planCatalogChanges(f.c);assert.equal(JSON.stringify(f.rows),old);assert.ok(f.log.every(([sql])=>sql.startsWith('SELECT')));assert.deepEqual(Object.fromEntries(Object.entries(s.changes).map(([k,v])=>[k,v.length])),{activate:11,insert:937,images:39});
 await applyCatalogChanges(f.c,s);assert.equal(f.rows.filter(r=>r.shop_id===2&&r.active===1).length,948);assert.deepEqual(f.rows.find(x=>x.id===4000),untouched);
 for(const {before,after} of catalog.products.filter(p=>p.before))assert.equal(f.rows.find(x=>x.id===before.id).registry_id,after.registry_id);
 const again=await planCatalogChanges(f.c);assert.ok(Object.values(again.changes).every(x=>x.length===0));
});
test('refuses stale catalog, active demo, duplicate product, or independent mod edit before write',async()=>{
 for(const change of [f=>f.rows[0].price=1,f=>f.season.demo_week=7,f=>f.rows.push({...f.rows[0],id:7777}),f=>f.rows.find(x=>x.code===catalog.modImages[0].before.code).price++]){
  const f=fixture();change(f);await assert.rejects(planCatalogChanges(f.c));assert.ok(f.log.every(([s])=>s.startsWith('SELECT')));
 }
});
