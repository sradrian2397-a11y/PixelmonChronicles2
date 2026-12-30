import test from 'node:test';
import assert from 'node:assert/strict';
import {validGachaImage,gachaImageUrl} from '../services/gachaImage.js';
import {validateAdminPrize,planRoll} from '../services/gachaRules.js';
const prize={id:1,name:'Poké Ball',rareza:'Comun',peso:1,imagen:'PokeBall.webp',comando_mc:'/give %player% pixelmon:poke_ball 10'};
test('legacy image names work; new chosen image retains its category and quantity',()=>{
 assert.equal(validateAdminPrize(prize).imagen,'PokeBall.webp');
 for(const folder of ['pokemon','minecraft','ui','shops/artwork','shops/mods/waystones','shops/minecraft']){
  const imagen='/img/'+folder+'/Poké Ball.webp';
  const p=validateAdminPrize({...prize,imagen});
  const result=planRoll([{rareza:'Comun',probabilidad:100}],[p],()=>0);
  assert.equal(p.imagen,imagen);
  assert.equal(result.item.sprite,'/img/'+folder+'/Pok%C3%A9%20Ball.webp');
  assert.equal(result.item.units,10);
 }
});
test('image paths cannot point outside approved local directories or use query, fragment, or traversal',()=>{
 for(const bad of ['../test.webp','/img/pokemon/../x.webp','https://evil.test/image.webp','/img/ui/%2e%2e.webp','/img/shop/other.webp','/img/pokemon/f.webp?aaa','/img/pokemon/f.webp#hash','a\\b.webp','/img/ui/sub/a.webp','/img/shops/mods/../x.webp','/img/shops/mods/waystones/sub/a.png']){
  assert.equal(validGachaImage(bad),false,bad);
  assert.equal(gachaImageUrl(bad),null);
  assert.throws(()=>validateAdminPrize({...prize,imagen:bad}),/imagen/);
 }
 assert.equal(gachaImageUrl('HonorBall.webp'),'/img/pokemon/HonorBall.webp');
 assert.equal(gachaImageUrl('/img/shops/artwork/poke_ball.webp'),'/img/shops/artwork/poke_ball.webp');
});
