import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCartQuote,validateCart,earnsHonorBall} from '../services/cartQuote.js';
const season={status:'active',progression_week:1};
const base={id:1,name:'Poké Ball',registry_id:'pixelmon:poke_ball',components:JSON.stringify({'pixelmon:poke_ball':'poke_ball'}),delivery:'item',currency:'PD',price:200,discount5:10,discount10:15,active:1,shop_active:1,unlock_week:1,player_limit:null};
const friend={...base,id:2,name:'Amigo Ball',components:{'pixelmon:poke_ball':'friend_ball'},price:1000};
const line=(size,qty=1,id=1)=>({id,size,qty});
const q=(lines,products=[base,friend])=>createCartQuote(lines,products,season);
const gift=q=>q.lines.find(l=>l.bonus);
test('normal Poké Balls: 1,4,5,6,10,15,20,24; exact rewards and prices',()=>{
 for(const [lines,n,cost] of [
  [[line(1)],0,200],[[line(1,4)],0,800],[[line(5)],1,900],[[line(5),line(1)],1,1100],
  [[line(10)],2,1700],[[line(10),line(5)],3,2600],[[line(10,2)],4,3400],
  [[line(10,2),line(1,4)],4,4200],[[line(1,5)],1,1000]
 ]){
  const quote=q(lines);assert.equal(gift(quote)?.units||0,n);assert.deepEqual(quote.totals,{PD:cost,PC:0});
  if(n){assert.equal(gift(quote).id,0);assert.equal(gift(quote).subtotal,0);
   assert.equal(gift(quote).delivery.argument,'pixelmon:poke_ball[pixelmon:poke_ball=premier_ball]');
   assert.equal(gift(quote).delivery.units,n);}
 }
});
test('mixed variants, duplicate formats and separate orders do not count incorrectly',()=>{
 assert.equal(earnsHonorBall(base),true);assert.equal(earnsHonorBall(friend),false);
 assert.equal(earnsHonorBall({...base,delivery:'manual'}),false);
 assert.equal(gift(q([line(1,4),line(10,1,2)])),undefined);
 assert.equal(gift(q([line(1,3)])),undefined);
 assert.equal(gift(q([line(1,2)])),undefined);
 assert.equal(gift(q([line(5),line(10,1,2)])).units,1);
 assert.throws(()=>q([line(1,3),line(1,2)]),/duplicadas/);
});
test('client cannot add free lines or inject gift amount',()=>{
 assert.throws(()=>validateCart([line(1,5,0)]),/Línea/);
 assert.throws(()=>validateCart([{...line(5),bonus:true}]),/Línea/);
 assert.throws(()=>q([line(5)],[{...base,active:0}]),/disponibles/);
 assert.throws(()=>q([line(5)],[{...base,player_limit:4}]),/límite/);
 assert.throws(()=>q([line(10,99),line(10,99,2)]),/2.000/);
});
