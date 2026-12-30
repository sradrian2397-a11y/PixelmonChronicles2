import test from 'node:test';
import assert from 'node:assert/strict';
import {available,normalizeProduct,normalizeShop,packPrice} from '../services/shopRules.js';
const p={shop_id:1,name:'Poké Ball',description:'',category:'Captura',subcategory:'Poké Balls',registry_id:'pixelmon:poke_ball',components:{'pixelmon:poke_ball':'poke_ball'},image:'/img/pokemon/pokeball.webp',price:200,discount5:10,discount10:15,unlock_week:1,active:true,player_limit:null,delivery:'item'};
test('Los packs respetan precio unitario y descuento',()=>{
 assert.equal(packPrice(p,1),200);assert.equal(packPrice(p,5),900);assert.equal(packPrice(p,10),1700);
 assert.throws(()=>packPrice({...p,discount5:null},5));assert.throws(()=>packPrice(p,3));
});
test('Desbloqueo acumulativo y temporada sin comenzar o terminada',()=>{
 const row={...p,shop_active:true,unlock_week:2};
 assert.equal(available(row,{status:'draft',progression_week:null}),false);
 assert.equal(available(row,{status:'active',progression_week:1}),false);
 assert.equal(available(row,{status:'active',progression_week:2}),true);
 assert.equal(available(row,{status:'active',progression_week:6}),true);
 assert.equal(available(row,{status:'finished',progression_week:6}),false);
 assert.equal(available({...row,shop_active:false},{status:'active',progression_week:6}),false);
});
test('Validación de publicación, precios, packs y rutas',()=>{
 assert.equal(normalizeProduct(p).active,1);
 assert.throws(()=>normalizeProduct({...p,price:null}));
 assert.equal(normalizeProduct({...p,price:null,active:false}).price,null);
 assert.throws(()=>normalizeProduct({...p,price:-1}));
 assert.throws(()=>normalizeProduct({...p,unlock_week:7}));
 assert.throws(()=>normalizeProduct({...p,discount10:99}));
 assert.throws(()=>normalizeProduct({...p,registry_id:'give @a anything'}));
 assert.throws(()=>normalizeProduct({...p,image:'/img/../private.png'}));
 assert.throws(()=>normalizeProduct({...p,image:'https://example.com/image.png'}));
 assert.throws(()=>normalizeProduct({...p,delivery:'manual'}));
 assert.equal(normalizeProduct({...p,player_limit:2}).player_limit,2);
});
test('Moneda fija por tienda',()=>{assert.equal(normalizeShop({name:'Minecraft',active:true,currency:'PD'}).currency,'PD');assert.throws(()=>normalizeShop({name:'Minecraft',active:true,currency:'EUR'}));});
