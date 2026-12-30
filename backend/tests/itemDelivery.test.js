import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveItem,prepareItem,previewGive,buildGiveCommands,isVerifiedItem} from '../services/itemDelivery.js';
import {createCartQuote,validateCart} from '../services/cartQuote.js';
import {normalizeProduct} from '../services/shopRules.js';
const fixtures=JSON.parse(readFileSync(new URL('./shop-delivery-fixtures.json',import.meta.url),'utf8'));
const ball=(variant)=>({'pixelmon:poke_ball':variant});
const tm=(n)=>({'minecraft:custom_data':{Gen9Offset:1,tm:n}});
test('549 identidades comerciales revisadas y sin colisiones',()=>{
  assert.equal(fixtures.length,549);
  const args=new Set();
  for(const row of fixtures){
    const d=prepareItem(row.registry_id,row.components,10);
    assert.equal(d.registry_id,row.registry_id);assert.deepEqual(d.components,row.components);
    assert.equal(d.units,10);
    // Compare exact syntax independently for every stored variant.
    const expected=row.registry_id==='pixelmon:poke_ball'?row.registry_id+'[pixelmon:poke_ball='+row.components['pixelmon:poke_ball']+']':
      row.registry_id==='pixelmon:tm_gen9'?row.registry_id+'[minecraft:custom_data={Gen9Offset:1,tm:'+row.components['minecraft:custom_data'].tm+'}]':row.registry_id;
    assert.equal(d.argument,expected,row.name);
    assert.equal(previewGive(row.registry_id,row.components),'/give %player% '+expected+' 1');
    assert.deepEqual(buildGiveCommands('SrAdrian2',d),['give SrAdrian2 '+expected+' 10']);
    assert(!args.has(d.argument),row.name);args.add(d.argument);
  }
  assert.equal(args.size,549);
});
test('Poké Ball normal, Honor, Super y Ultra diferenciadas',()=>{
  for(const [variant,expected] of [['poke_ball','poke_ball'],['premier_ball','premier_ball'],['great_ball','great_ball'],['ultra_ball','ultra_ball']]){
    assert.equal(previewGive('pixelmon:poke_ball',ball(variant)),'/give %player% pixelmon:poke_ball[pixelmon:poke_ball='+expected+'] 1');
  }
  assert.throws(()=>resolveItem('pixelmon:poke_ball',{}));
  assert.throws(()=>resolveItem('pixelmon:poke_ball',ball('fake_ball')));
});
test('MT229 y MT100 mantienen datos originales; orden JSON irrelevante',()=>{
  assert.equal(resolveItem('pixelmon:tm_gen9',tm(100)).argument,'pixelmon:tm_gen9[minecraft:custom_data={Gen9Offset:1,tm:100}]');
  assert.equal(resolveItem('pixelmon:tm_gen9',{'minecraft:custom_data':{tm:229,Gen9Offset:1}}).argument,'pixelmon:tm_gen9[minecraft:custom_data={Gen9Offset:1,tm:229}]');
  for(const c of [{},tm(0),tm(999),{'minecraft:custom_data':{Gen9Offset:0,tm:100}}, {'minecraft:custom_data':{Gen9Offset:1,tm:'100'}}])assert.throws(()=>resolveItem('pixelmon:tm_gen9',c));
});
test('No se admiten comandos arbitrarios ni componentes inesperados',()=>{
  for(const [id,c] of [['pixelmon:poke_ball',ball('premier_ball] give @a minecraft:diamond')],['pixelmon:potion',{extra:1}],['pixelmon:unknown',{}],['minecraft:command_block',{}],['pixelmon:potion\ngive @a minecraft:diamond',{}],['pixelmon:poke_ball',{...ball('premier_ball'),extra:1}]]){
    assert.equal(isVerifiedItem(id,c),false);
  }
  const d=prepareItem('pixelmon:potion',{},1);
  assert.throws(()=>buildGiveCommands('@a',d));assert.throws(()=>buildGiveCommands('player\nkill @a',d));
  assert.throws(()=>prepareItem('pixelmon:potion',{},0));
  assert.throws(()=>prepareItem('pixelmon:potion',{},991));
  assert.throws(()=>buildGiveCommands('SrAdrian2',{...d,components:{bad:1}}));
  assert.deepEqual(buildGiveCommands('SrAdrian2',{...d,argument:'evil command'}),['give SrAdrian2 pixelmon:potion 1']);
});
test('Packs conservan variante y unidades; lotes suman exacto',()=>{
  const d=prepareItem('pixelmon:poke_ball',ball('premier_ball'),990);
  assert.equal(d.batches.reduce((a,b)=>a+b,0),990);
  assert(d.batches.every(n=>n>0&&n<=64));
  assert(buildGiveCommands('SrAdrian2',d).every(c=>c.includes('[pixelmon:poke_ball=premier_ball]')));
});
const season={status:'active',progression_week:2};
const base={id:1,name:'Honor Ball',code:'test',shop_id:1,shop_active:true,active:true,unlock_week:1,price:200,discount5:10,discount10:15,delivery:'item',currency:'PD',registry_id:'pixelmon:poke_ball',components:ball('premier_ball'),player_limit:null};
test('Cotización desde DB: 2 packs de 5 Honor Ball, una Super Ball y moneda separada',()=>{
  const great={...base,id:2,name:'Super Ball',price:600,components:ball('great_ball')};
  const key={...base,id:3,name:'Llave',code:'key-1',currency:'PC',delivery:'key',price:800,discount5:null,discount10:null};
  const q=createCartQuote([{id:1,size:5,qty:2},{id:2,size:1,qty:1},{id:3,size:1,qty:1}],[base,great,key],season);
  assert.deepEqual(q.totals,{PD:2400,PC:800});
  assert.equal(q.lines[0].units,10);
  assert.deepEqual(buildGiveCommands('SrAdrian2',q.lines[0].delivery),['give SrAdrian2 pixelmon:poke_ball[pixelmon:poke_ball=premier_ball] 10']);
  assert.deepEqual(buildGiveCommands('SrAdrian2',q.lines[1].delivery),['give SrAdrian2 pixelmon:poke_ball[pixelmon:poke_ball=great_ball] 1']);
  assert.equal(q.lines[2].delivery.type,'key');
});
test('Carrito rechaza datos de entrega o precio enviados por cliente, límites y variantes no verificadas',()=>{
  assert.throws(()=>validateCart([{id:1,size:1,qty:1,price:1}]));
  assert.throws(()=>validateCart([{id:1,size:1,qty:1,registry_id:'pixelmon:poke_ball'}]));
  assert.throws(()=>validateCart([{id:1,size:1,qty:1},{id:1,size:1,qty:1}]));
  assert.throws(()=>createCartQuote([{id:1,size:5,qty:2}],[{...base,player_limit:9}],season));
  assert.throws(()=>createCartQuote([{id:1,size:1,qty:1}],[{...base,unlock_week:3}],season));
  assert.throws(()=>createCartQuote([{id:1,size:1,qty:1}],[{...base,components:{}}],season));
});
test('No publicar variante incompleta desde administración',()=>{
  const form={...base,name:'Honor Ball',category:'Captura',subcategory:'Poké Balls',description:'',image:''};
  assert.equal(normalizeProduct(form).active,1);
  assert.throws(()=>normalizeProduct({...form,components:{}}));
  assert.equal(normalizeProduct({...form,components:{},active:false}).active,0);
});
