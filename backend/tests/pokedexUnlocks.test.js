import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveAvailability,progression,normalizeTypeWeeks,TYPE_CODES,adminTypeWeeks} from '../services/pokedexUnlocks.js';
import {createPokedexController} from '../services/pokedex.service.js';
const forms=[
 {id:1,pokemon_id:1,es_predeterminada:1,clave:'base',tipo1:'GRASS',tipo2:'POISON'},
 {id:2,pokemon_id:4,es_predeterminada:1,clave:'base',tipo1:'FIRE'},
 {id:3,pokemon_id:4,es_predeterminada:0,clave:'alternate',tipo1:null,hereda_de_id:2},
 {id:4,pokemon_id:7,es_predeterminada:1,clave:'base',tipo1:'WATER'},
 {id:5,pokemon_id:9,es_predeterminada:1,clave:'base',tipo1:'DRAGON',tipo2:'WATER'},
 {id:6,pokemon_id:0,es_predeterminada:1,clave:'base',tipo1:'GRASS'},
];
const schedule=[{type_code:'GRASS',week_number:1},{type_code:'FIRE',week_number:2},{type_code:'WATER',week_number:3},{type_code:'DRAGON',week_number:5}];
test('Cumulative, either type, inheritance and minimum unlock week; no MissingNo',()=>{
 const first=resolveAvailability(forms,schedule,1);assert.deepEqual([...first.visiblePokemon],['1']);
 const second=resolveAvailability(forms,schedule,2);assert.deepEqual([...second.visibleForms],['1','2','3']);
 const third=resolveAvailability(forms,schedule,3);assert.deepEqual([...third.visiblePokemon],['1','4','7','9']);assert.equal(third.pokemonWeeks.get('9'),3);
 assert.equal(resolveAvailability(forms,schedule,0).visibleForms.size,0);
});
test('Dates Madrid schedule; preparation and scheduled season preview week one, after week six capped',()=>{
 const s={start_date:'2027-01-01'};
 assert.equal(progression(s,'2026-12-31'),1);assert.equal(progression(s,'2027-01-01'),1);assert.equal(progression(s,'2027-01-08'),2);assert.equal(progression(s,'2027-03-01'),6);assert.equal(progression({},'2027-01-01'),1);
});
test('Strict admin assignments, and actual DB role checked',async()=>{
 const x=Object.fromEntries(TYPE_CODES.map(t=>[t,0]));x.WATER=2;
 assert.deepEqual(normalizeTypeWeeks(x),[['WATER',2]]);
 assert.throws(()=>normalizeTypeWeeks({...x,WATER:'2'}));assert.throws(()=>normalizeTypeWeeks({...x,BOGUS:1}));
 const conn={beginTransaction:async()=>{},rollback:async()=>{},release:()=>{},execute:async sql=>{assert.match(sql,/SELECT rol/);return [[{rol:'usuario'}]];}};
 await assert.rejects(adminTypeWeeks({getConnection:async()=>conn},1),{status:403});
});
test('Direct hidden species/forms/subresources return same 404 before catalog details',async()=>{
 const calls=[];
 const pool={execute:async(sql,args)=>{calls.push(sql);
  if(sql.includes('SELECT ultraspace_week'))return [[{ultraspace_week:4}]];
  if(sql.includes('FROM chronicles_seasons'))return [[{id:1,start_date:'2026-12-14'}]];
  if(sql.includes('FROM chronicles_pokedex_type_weeks'))return [[schedule[0]]];
  if(sql.includes('FROM pdx_pokemon_forms ORDER BY'))return [forms];
  throw Error('unexpected SQL '+sql);
 }};
 const controller=createPokedexController(pool);
 for(const fn of ['detailPokemon','listForms','pokemonSpawns','pokemonDrops','detailForm','formMoves','formEvolutions','formBreeding']){
  let status,result;
  const res={status(n){status=n;return this;},json(x){result=x;return this;}};
  await controller[fn]({params:{id:fn.includes('Pokemon')||fn==='listForms'||fn.startsWith('pokemon')?'7':'4'},query:{}},res);
  assert.equal(status,404,fn);assert.deepEqual(result,{message:'Registro no encontrado'});
 }
 assert.equal(calls.length,32);
});
