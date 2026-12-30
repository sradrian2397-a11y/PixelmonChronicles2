import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpawnCatalog,filterSpawn} from '../services/pokedexSpawnVisibility.js';
import {getAvailability} from '../services/pokedexUnlocks.js';

const biome=(id,registry_id,mod_disponible=1)=>({id,registry_id,nombre_original:registry_id,mod_disponible});
const tag=(id,registry_id)=>({id,registry_id});
const m=(tag_id,biome_id,child_tag_id=null)=>({tag_id,biome_id,child_tag_id});
const data={
 biomes:[biome(1,'minecraft:forest'),biome(2,'pixelmon:ultra_forest'),biome(3,'biomesoplenty:maple_woods'),biome(4,'biomeswevegone:crag_gardens',0),biome(5,'chronicles:bosque_primigenio')],
 dimensions:[biome(6,'pixelmon:ultra_space'),biome(7,'minecraft:overworld')],
 tags:[tag(1,'pixelmon:spawning/forests'),tag(2,'pixelmon:spawning/nested'),tag(3,'pixelmon:spawning/ultra_forests')],
 members:[m(1,1),m(1,2),m(1,3),m(1,null,2),m(2,4),m(2,5),m(2,null,1),m(3,2)]
};
const open=(ultraSpaceOpen=false)=>({ultraSpaceOpen,visiblePokemon:new Set(['1']),visibleSpawnForms:new Set(['1:','1:base'])});
const row={id:1,selector:'species:Bulbasaur',datos_origen:'MUST_NOT_LEAK',peso_relativo:'5.00000000'};
const run=(raw,ultra=false)=>{const v=open(ultra);return filterSpawn(row,raw,createSpawnCatalog(data,v),v);};
const rule=(condition,extra={})=>({condition,stringLocationTypes:['Land'],...extra});
test('recursive tags expose only installed/current biomes, preserve labels, handle cycles',()=>{
 const r=run(rule({biomes:['#pixelmon:spawning/forests']}));
 assert.deepEqual(r.biomas[0].biomas_disponibles.map(b=>b.registry_id),['biomesoplenty:maple_woods','minecraft:forest']);
 assert.equal(r.biomas[0].biomas_disponibles[1].nombre,'Bosque');
 assert.ok(!JSON.stringify(r).includes('MUST_NOT_LEAK'));
});
test('closed Ultra, absent mod and future custom biome are never returned even for already visible species',()=>{
 for(const id of ['pixelmon:ultra_forest','biomeswevegone:crag_gardens','chronicles:bosque_primigenio','#pixelmon:spawning/ultra_forests'])assert.equal(run(rule({biomes:[id]})),null);
 assert.equal(run(rule({dimensions:['pixelmon:ultra_space']})),null);
});
test('gate opens Ultra only on configured visibility; the installed future mod stays closed',()=>{
 assert.equal(run(rule({biomes:['pixelmon:ultra_forest'],dimensions:['pixelmon:ultra_space']}),true).dimensiones[0].registry_id,'pixelmon:ultra_space');
 assert.equal(run(rule({biomes:['chronicles:bosque_primigenio']}),true),null);
});
test('filter alternatives in positive and negative conditions without weakening active restrictions',()=>{
 const r=run(rule({biomes:['minecraft:forest','pixelmon:ultra_forest']},{anticondition:{biomes:['minecraft:forest','pixelmon:ultra_forest'],times:['MORNING']}}));
 assert.deepEqual(r.condiciones.biomes,['minecraft:forest']);
 assert.deepEqual(r.anticondiciones,{biomes:['minecraft:forest'],times:['MORNING']});
 assert.equal(run(rule({biomes:['minecraft:forest']},{anticondition:{biomes:['pixelmon:ultra_forest']}})).anticondiciones,null);
 assert.equal(run(rule({biomes:['minecraft:forest']},{anticondition:{partyHeadSpecies:['Ivysaur']}})),null);
});
test('routeBiome, dimensions and positive conditions are retained only when reachable',()=>{
 const r=run(rule({routeBiome:['#pixelmon:spawning/forests'],onRoute:true,dimensions:['minecraft:overworld','pixelmon:ultra_space']}));
 assert.deepEqual(r.condiciones.dimensions,['minecraft:overworld']);
 assert.equal(r.biomas[0].ruta_condicion,'/condition/routeBiome');
 assert.equal(run(rule({routeRoamer:'Ivysaur'})),null);
});
test('modifiers and group entries never reveal future conditions or species',()=>{
 const r=run(rule({biomes:['minecraft:forest']},{rarityMultipliers:[
  {multiplier:2,condition:{biomes:['pixelmon:ultra_forest']}},
  {multiplier:3,condition:{biomes:['minecraft:forest']}},
  {multiplier:4,condition:{biomes:['minecraft:forest']},anticondition:{partyHeadSpecies:['Ivysaur']}}
 ],groupSpawnSettings:[{spec:'species:Ivysaur'},{spec:'species:Bulbasaur'}]}));
 assert.equal(r.multiplicadores.length,1);assert.equal(r.multiplicadores[0].multiplier,3);
 assert.equal(r.grupo.length,1);assert.equal(r.grupo[0].spec,'species:Bulbasaur');
 assert.ok(!JSON.stringify(r).includes('Ivysaur'));
});
test('malformed raw or unsafe location conditions fail closed',()=>{
 assert.equal(run(null),null);
 assert.equal(run(rule({biomes:'minecraft:forest'})),null);
 assert.equal(run(rule({partyHeadSpecies:['Ivysaur']})),null);
});
test('database calendar supplies gate from the real season and never from the requesting user',async()=>{
 const forms=[{id:1,pokemon_id:1,clave:'base',es_predeterminada:1,tipo1:'GRASS'}];
 const db={async execute(sql,params){
  if(sql.includes('chronicles_pokedex_type_weeks'))return [[{type_code:'GRASS',week_number:1}]];
  if(sql.includes('pdx_pokemon_forms'))return [forms];
  if(sql.includes('ultra'))return [[{ultra_week:4,week_number:4,ultraspace_week:4}]];
  throw Error(sql);
 }};
 const v=await getAvailability(db,{seasonId:1,week:1});
 assert.equal(v.ultraSpaceOpen,false);assert.equal(v.visiblePokemon.has('1'),true);
 assert.equal(v.visibleSpawnForms.has('1:'),true);
});

test('controller filters before counting/pagination; admin claim or query cannot override calendar',async()=>{
 const {createPokedexController}=await import('../services/pokedex.service.js');
 const rows=[
  {...row,id:1,datos_origen:JSON.stringify(rule({biomes:['pixelmon:ultra_forest']}))},
  {...row,id:2,datos_origen:JSON.stringify(rule({biomes:['minecraft:forest']}))},
  {...row,id:3,datos_origen:JSON.stringify(rule({biomes:['biomesoplenty:maple_woods']}))}
 ];
 let heldParams;
 const pool={async execute(sql,params){
  if(sql.includes('SELECT ultraspace_week'))return [[{ultraspace_week:4}]];
  if(sql.includes('FROM chronicles_seasons'))return [[{id:1,start_date:null}]];
  if(sql.includes('FROM chronicles_pokedex_type_weeks'))return [[{type_code:'GRASS',week_number:1}]];
  if(sql.includes('FROM pdx_pokemon_forms ORDER BY'))return [[{id:1,pokemon_id:1,clave:'base',es_predeterminada:1,tipo1:'GRASS'}]];
  if(sql.includes('FROM pdx_pokemon WHERE'))return [[{id:1}]];
  if(sql.includes('FROM pdx_pokemon_spawns s'))return [rows];
  if(sql.endsWith('FROM pdx_biomas'))return [data.biomes];
  if(sql.endsWith('FROM pdx_dimensions'))return [data.dimensions];
  if(sql.endsWith('FROM pdx_biome_tags'))return [data.tags];
  if(sql.endsWith('FROM pdx_biome_tag_members'))return [data.members];
  if(sql.includes('FROM pdx_pokemon_held_items')){heldParams=params;return [[]];}
  throw Error(sql);
 }};
 const controller=createPokedexController(pool);
 const invoke=async(query,user={rol:'administrador'})=>{
  let status=200,result;
  await controller.pokemonSpawns({params:{id:'1'},query,user},{status(n){status=n;return this;},json(x){result=x;return this;}});
  return {status,result};
 };
 const {status,result}=await invoke({limit:'1',page:'1'});
 assert.equal(status,200);
 assert.equal(result.pagination.total,2);
 assert.equal(result.pagination.pages,2);
 assert.equal(result.data[0].id,2);
 assert.deepEqual(heldParams,[2]);
 assert.ok(!JSON.stringify(result).includes('ultra_forest'));
 assert.equal((await invoke({week:'6'})).status,400);
});
