import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeasonAdmin} from '../services/seasonAdmin.js';
function setup(role='administrador'){
 let start='2026-12-13',gate=4,committed=0,rolled=0,sqls=[];
 const conn={beginTransaction:async()=>{},commit:async()=>{committed++;},rollback:async()=>{rolled++;},release(){},execute:async(sql,args)=>{
  sqls.push(sql);
  if(sql.includes('SELECT rol'))return [[{rol:role}]];
  if(sql.includes('SELECT id,DATE_FORMAT'))return [[{id:1,start_date:start,ultraspace_week:gate}]];
  if(sql.includes('SET start_date=NULL')){start=null;return [{}];}
  if(sql.includes('SET ultraspace_week')){gate=args[0];return [{}];}
  throw Error(sql);
 }};
 const service=createSeasonAdmin({pool:{getConnection:async()=>conn},getSeason:async()=>({id:1,state:{start_date:start,status:start?'active':'draft'}})});
 return {service,sqls,get:()=>({start,gate,committed,rolled})};
}
test('finish changes only start date, preserves gate and all progress',async()=>{
 const x=setup();const s=await x.service.finish(1,{expected_start_date:'2026-12-13'});assert.equal(s.status,'draft');
 assert.equal(x.get().gate,4);assert.deepEqual(x.sqls.filter(s=>s.startsWith('UPDATE')),['UPDATE chronicles_seasons SET start_date=NULL WHERE id=?']);
 await assert.rejects(x.service.finish(1,{expected_start_date:'2026-12-13'}),/cambiado/);
});
test('Ultraespacio admin-only and cannot edit active season',async()=>{
 const non=setup('usuario');await assert.rejects(non.service.ultra(2),/denegado/);await assert.rejects(non.service.finish(2,{expected_start_date:'2026-12-13'}),/denegado/);
 const x=setup();await assert.rejects(x.service.ultra(1,{week:3}),/Acaba/);assert.equal((await x.service.ultra(1)).week,4);
 await x.service.finish(1,{expected_start_date:'2026-12-13'});assert.equal((await x.service.ultra(1,{week:3})).week,3);
 await assert.rejects(x.service.ultra(1,{week:7}),/semana/);
});
