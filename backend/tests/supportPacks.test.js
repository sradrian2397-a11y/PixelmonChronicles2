import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSupportPacks,defaultSupportCatalog,validateSupportCatalog,validImage} from '../services/supportPacks.js';

test('defaults match current price, slots, and five repeatable supplies',()=>{
 const d=defaultSupportCatalog();
 assert.deepEqual(d.seasonal.map(p=>[p.name,p.priceCents,p.slots]),[['Colaborador',300,9],['Explorador',500,18],['Guardián',800,27]]);
 assert.equal(d.supplies.priceCents,200);
 assert.equal(d.supplies.weeklyLimit,2);
 assert.deepEqual(d.supplies.items.map(i=>[i.name,i.quantity]),[['Pan',32],['Tablones de roble',64],['Roca',64],['Cristal',32],['Antorchas',32]]);
});
test('customization validates every advertised field, rejects pricing and quantity tampering',()=>{
 const d=defaultSupportCatalog();
 d.title='Nuevos packs';d.seasonal[0].name='Nuevo';d.seasonal[0].priceCents=349;d.seasonal[0].slots=12;d.seasonal[0].features.push('Ventaja');d.seasonal[0].items.push({name:'Pan',quantity:1,image:'/img/shops/minecraft/bread.png'});
 d.supplies.items.push({name:'Piedra',quantity:64,image:''});
 assert.deepEqual(validateSupportCatalog(d),d);
 for(const modify of [p=>p.supplies.priceCents=-1,p=>p.supplies.priceCents=1.5,p=>p.supplies.items[0].quantity=0,p=>p.supplies.items[0].image='https://evil.example/p.png',p=>p.supplies.items[0].image='/img/../x.png',p=>p.seasonal[0].id='other',p=>p.supplies.coins=20,p=>p.supplies.items[0].image='/img/x.svg',p=>p.seasonal[0].tone='x" onclick="foo']){
  const bad=structuredClone(d);modify(bad);assert.throws(()=>validateSupportCatalog(bad),e=>e.status===400);
 }
 assert.equal(validImage('/img/shops/minecraft/bread.png'),true);
});
function mock(role='administrador'){
 let row=null,commits=0,rollbacks=0;const calls=[];
 const db={
  async beginTransaction(){},async commit(){commits++;},async rollback(){rollbacks++;},release(){},
  async execute(sql,args){
   calls.push({sql,args});
   if(sql.startsWith('SELECT rol'))return [[{rol:role}]];
   if(sql.startsWith('SELECT payload'))return [row?[row]:[]];
   if(sql.startsWith('INSERT INTO')){
    if(row)throw Object.assign(Error('dup'),{code:'ER_DUP_ENTRY'});
    assert.equal(args[0],'support_packs');row={payload:args[1],revision:1};return [{affectedRows:1}];
   }
   if(sql.startsWith('UPDATE chronicles_home_content')){
     assert.equal(args[1],'support_packs');
     if(!row||row.revision!==args[2])return [{affectedRows:0}];
     row={payload:args[0],revision:row.revision+1};return [{affectedRows:1}];
   }
   if(sql.startsWith('SELECT DISTINCT'))return [[{name:'Pan',image:'/img/shops/minecraft/bread.png'},{name:'Bad',image:'https://example.invalid/a.png'}]];
   throw Error('SQL unexpected');
  }
 };
 return {service:createSupportPacks({...db,getConnection:async()=>db}),calls,stats:()=>({commits,rollbacks})};
}
test('missing row returns defaults without a write; updates are isolated and optimistic',async()=>{
 const m=mock(),{service:s}=m;
 const initial=await s.read();assert.equal(initial.revision,0);assert.equal(m.calls.length,1);
 initial.content.supplies.priceCents=255;
 const first=await s.save(1,initial);assert.equal(first.revision,1);assert.deepEqual(await s.read(),first);
 await assert.rejects(s.save(2,initial),e=>e.status===409);
 first.content.seasonal[0].name='Editado';
 const second=await s.save(1,first);assert.equal(second.revision,2);
 await assert.rejects(s.save(2,first),e=>e.status===409);
 assert.deepEqual(m.stats(),{commits:2,rollbacks:2});
});
test('trainer cannot create or change packs; search is parameterized and filters external media',async()=>{
 const m=mock('entrenador'),initial=await m.service.read();
 await assert.rejects(m.service.save(12,initial),e=>e.status===403);
 assert.ok(m.calls.every(c=>!c.sql.startsWith('INSERT')&&!c.sql.startsWith('UPDATE')));
 const q="' OR 1=1 --";assert.deepEqual(await m.service.search(q),[{name:'Pan',image:'/img/shops/minecraft/bread.png'}]);
 assert.deepEqual(m.calls.at(-1).args,[q]);assert.ok(!m.calls.at(-1).sql.includes(q));
});
test('write and admin reads are explicitly guarded; other home section routing stays intact',()=>{
 const routes=readFileSync(new URL('../routes/homeContent.routes.js',import.meta.url),'utf8');
 assert.match(routes,/router\.use\(verifyToken\)/);
 assert.match(routes,/router\.get\('\/admin\/support-packs', verifyAdmin/);
 assert.match(routes,/router\.get\('\/admin\/support-packs\/items', verifyAdmin/);
 assert.match(routes,/router\.put\('\/admin\/support-packs', verifyAdmin/);
 assert.ok(routes.indexOf("router.put('/admin/support-packs'")<routes.indexOf("router.put('/admin/:section'"));
 assert.match(routes,/req\.is\('application\/json'\)/);
});
