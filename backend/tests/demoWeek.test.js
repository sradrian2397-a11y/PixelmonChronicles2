import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarWithDemo,demoEnvironment,demoSelection,gameplayState,validateDemoWeek} from '../services/demoWeek.js';
import {chamberWeek} from '../services/adminRewardTesting.js';
import {rewardAvailability} from '../services/gachaRewardState.js';
import {homeCalendar} from '../services/homeContentRules.js';
const env={DB_NAME:'s1_bot_pruebas_20261213_053256',DB_HOST:'127.0.0.1'};
const today='2026-12-22',weeks=[15,25,40,60,80,100].map((max_level,i)=>({week_number:i+1,max_level}));
const season={code:'chronicles-2',name:'Chronicles II',duration_days:90,start_date:null,demo_database:env.DB_NAME};
const state=(week,changes={},e=env)=>calendarWithDemo({...season,demo_week:week,...changes},weeks,today,e);
test('The global simulated week is strictly test-local and does not change official calendar',()=>{
 for(let week=1;week<=7;week++){
  const official=state(week);
  assert.equal(official.status,'draft');assert.equal(official.start_date,null);assert.equal(official.week,null);assert.equal(official.can_edit,true);
  const effective=gameplayState(official);
  assert.equal(effective.status,'active');assert.equal(effective.demo,true);assert.equal(effective.week,week);assert.equal(effective.progression_week,Math.min(week,6));assert.equal(effective.day,week*7);assert.equal(effective.max_level,weeks[Math.min(week,6)-1].max_level);
  assert.equal(chamberWeek(effective,'entrenador'),Math.min(week,6));assert.equal(homeCalendar(effective).ruleWeek,week);
 }
 assert.equal(gameplayState(state(0)).status,'draft');
 assert.equal(rewardAvailability(gameplayState(state(1)),40).locked,true);
 assert.equal(rewardAvailability(gameplayState(state(7)),40).locked,false);
});
test('Production, remote test DB, mismatched actual database, active or scheduled ignore stale demo values',()=>{
 for(const bad of [{...env,DB_NAME:'s1_bot'},{...env,DB_HOST:'10.0.0.1'}])assert.equal(gameplayState(state(7,{},bad)).status,'draft');
 assert.equal(demoEnvironment(env,'s1_bot'),false);
 assert.equal(demoSelection({...season,demo_week:7,demo_database:'s1_bot'},env),0);
 for(const [date,status] of [['2026-12-21','active'],['2027-01-01','scheduled'],['2025-01-01','finished']]){
  const real=gameplayState(state(7,{start_date:date}));assert.equal(real.status,status);assert.equal(real.demo_week,0);assert.equal(real.demo_available,false);
 }
});
test('Administrative switch rejects out-of-range weeks and non-preparation states',()=>{
 const draft=state(0);
 for(const w of [0,1,7])assert.equal(validateDemoWeek(draft,{week:w}),w);
 for(const w of [-1,8,'7',null,1.2])assert.throws(()=>validateDemoWeek(draft,{week:w}),{status:400});
 assert.throws(()=>validateDemoWeek(state(0,{duration_days:42}),{week:7}),{status:400});
 assert.throws(()=>validateDemoWeek(state(0,{start_date:'2026-12-21'}),{week:1}),{status:409});
});

test('Season service persists only the selected demo week, locks real admin row and rejects a live season',async()=>{
 const {mkdtemp,mkdir,cp,writeFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {pathToFileURL}=await import('node:url');
 const root=await mkdtemp(join(tmpdir(),'chron-demo-'));
 const oldEnv={DB_NAME:process.env.DB_NAME,DB_HOST:process.env.DB_HOST};
 try{
  Object.assign(process.env,env);
  for(const d of ['services','config'])await mkdir(join(root,d));
  await writeFile(join(root,'package.json'),'{"type":"module"}');
  for(const f of ['season.service.js','seasonCalendar.js','demoWeek.js'])await cp(new URL('../services/'+f,import.meta.url),join(root,'services',f));
  await writeFile(join(root,'config/db.js'),'export const pool=globalThis.__seasonDemoMock;');
  let chosen=0,role='administrador',start=null,commits=0,rollbacks=0;
  const calls=[];
  const c={beginTransaction:async()=>{},commit:async()=>{commits++;},rollback:async()=>{rollbacks++;},release(){},execute:async(sql,args)=>{
   calls.push([sql,args]);
   if(sql.startsWith('SELECT rol')){assert.match(sql,/FOR UPDATE/);return [[{rol:role}]];}
   if(sql.includes('FROM chronicles_seasons s'))return [weeks.map(w=>({...w,id:1,...season,start_date:start,demo_week:chosen}))];
   if(sql.startsWith('UPDATE chronicles_seasons SET demo_week=')){assert.match(sql,/start_date IS NULL/);chosen=args[0];return [{affectedRows:1}];}
   throw Error(sql);
  }};
  globalThis.__seasonDemoMock={getConnection:async()=>c,execute:c.execute};
  const svc=await import(pathToFileURL(join(root,'services/season.service.js')));
  assert.equal((await svc.updateDemoWeek(10,{week:7})).status,'draft');
  assert.equal((await svc.getGameplaySeason()).state.week,7);
  assert.equal((await svc.getSeason()).state.week,null);
  await svc.updateDemoWeek(10,{week:1});
  assert.equal((await svc.getGameplaySeason()).state.progression_week,1);
  role='entrenador';await assert.rejects(svc.updateDemoWeek(11,{week:7}),{status:403});
  role='administrador';start='2000-01-01';await assert.rejects(svc.updateDemoWeek(10,{week:7}),{status:409});
  assert.equal(commits,2);assert.equal(rollbacks,2);
  assert.equal(calls.filter(([sql])=>sql.startsWith('UPDATE')).length,2);
 }finally{
  for(const [k,v] of Object.entries(oldEnv)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
  delete globalThis.__seasonDemoMock;await rm(root,{recursive:true,force:true});
 }
});
