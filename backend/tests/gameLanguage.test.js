import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGameLexicon,termLanguage,spawnRarity,normalizeTerm} from '../../frontend/src/utils/gameTerms.mjs';
import {createSpawnCatalog,filterSpawn} from '../services/pokedexSpawnVisibility.js';

const terms=JSON.parse(readFileSync(new URL('../../frontend/src/utils/gameTerms.json',import.meta.url),'utf8'));
const lex=createGameLexicon(terms);

test('supported preference only, exact game terminology from supplied 9.4.3 resources',()=>{
 assert.equal(termLanguage('en'),'en');assert.equal(termLanguage('ES'),'es');
 assert.equal(lex.resource('pixelmon:fire_stone','en'),'Fire Stone');
 assert.equal(lex.resource('pixelmon:fire_stone','es'),'Piedra fuego');
 assert.equal(lex.get('ability.Overgrow','es'),'Espesura');
 assert.equal(lex.get('ability.Overgrow','en'),'Overgrow');
 assert.equal(lex.get('attack.solar_beam','en'),'Solar Beam');
 assert.equal(lex.get('type.grass','en'),'Grass');
 assert.equal(lex.get('pixelmon.time.morning','en'),'Morning');
});
test('bilingual item and machine search terms without modifying product identity',()=>{
 const row=Object.freeze({id:42,name:'Piedra fuego',registry_id:'pixelmon:fire_stone',price:100});
 for(const lang of ['es','en'])assert.ok(lex.name(row,lang));
 assert.equal(lex.name(row,'en'),'Fire Stone');
 assert.ok(normalizeTerm(lex.searchTerms(row)).includes('fire stone'));
 assert.ok(normalizeTerm(lex.searchTerms(row)).includes('piedra fuego'));
 assert.equal(lex.name({name:'MT 01 - Rayo Solar',registry_id:'pixelmon:tm'},'en'),'MT 01 - Solar Beam');
 assert.equal(row.price,100);assert.equal(row.id,42);
});
test('custom names and delivery services not guessed, no variant identity erased',()=>{
 assert.equal(lex.name({name:'Medallón Onírico'},'en'),'Medallón Onírico');
 assert.equal(lex.name({name:'Piedra fuego',delivery:'manual'},'en'),'Piedra fuego');
 assert.equal(lex.name({nombre:'MT personalizada',variante_nombre_espanol:'MT personalizada',variante_nombre_original:'Custom TM',registry_id:'pixelmon:tm'},'en'),'Custom TM');
 assert.equal(lex.name({name:'Unknown variant',registry_id:'pixelmon:fire_stone'},'en'),'Unknown variant');
 const amb=createGameLexicon({'item.a.one':['Igual','One'],'item.a.two':['Igual','Two']});
 assert.equal(amb.display('Igual','en'),'Igual');
});
test('compound daily reward text translates exact items only, not quantities, currency or keys',()=>{
 const text='300 PD · 2 × Super Ball · 1 × Llave 2';
 assert.equal(lex.rewardText(text,'en'),'300 PD · 2 × Great Ball · 1 × Llave 2');
 assert.equal(lex.rewardText(text,'es'),text);
 assert.equal(lex.rewardText('Recompensa misteriosa','en'),'Recompensa misteriosa');
});
test('rarity is an editorial label with five tiers, not a percent or spawn change',()=>{
 const expected=[[5,'ultra'],[10,'ultra'],[15,'very'],[20,'very'],[30,'rare'],[50,'rare'],[60,'uncommon'],[200,'uncommon'],[220,'common']];
 for(const [w,code] of expected)assert.equal(spawnRarity(w).code,code);
 assert.equal(spawnRarity(null).code,'unknown');assert.equal(spawnRarity(0).code,'unknown');
 assert.equal(spawnRarity(10,'en').label,'Ultra Rare');
});
test('both languages expose only currently available biome names, never the closed Ultra or custom names',()=>{
 const b=(id,registry_id)=>({id,registry_id,mod_disponible:1});
 const biomes=[b(1,'minecraft:forest'),b(2,'biomesoplenty:maple_woods'),b(3,'pixelmon:ultra_forest'),b(4,'chronicles:bosque_primigenio')];
 const tags=[{id:1,registry_id:'pixelmon:spawning/forests'}];
 const members=biomes.map(x=>({tag_id:1,biome_id:x.id,child_tag_id:null}));
 const v={ultraSpaceOpen:false,visiblePokemon:new Set(['1']),visibleSpawnForms:new Set(['1:','1:base'])};
 const catalog=createSpawnCatalog({biomes,tags,members,dimensions:[]},v);
 const r=filterSpawn({id:1,selector:'species:Bulbasaur',peso_relativo:'10.0'},{condition:{biomes:['#pixelmon:spawning/forests']}},catalog,v);
 assert.deepEqual(r.biomas[0].biomas_disponibles.map(b=>b.nombre_original),['Maple Woods','Forest']);
 assert.ok(!JSON.stringify(r).includes('ultra_forest'));
 assert.ok(!JSON.stringify(r).includes('bosque_primigenio'));
 // No biome names or progression map added to the JS locale data.
 assert.equal(Object.keys(terms).some(k=>k.startsWith('biome.')||k.startsWith('chronicles:')),false);
});
