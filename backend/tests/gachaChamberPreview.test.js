import test from 'node:test';
import assert from 'node:assert/strict';
import {chamberPreview} from '../services/gachaChamberPreview.js';
import {chamberDistribution,describeItems,shopFloors} from '../services/gachaChambers.js';
const rates=['Comun','Poco Comun','Rara','Muy Rara','Mitica'].map((rareza,i)=>({rareza,weight_bp:[5500,2900,1200,350,50][i]}));
const item=(id,rareza,unlock_week,comando_mc)=>({id,rareza,unlock_week,comando_mc,name:'item '+id,imagen:'/img/pixelmon/test.webp',peso:10,key_type:2,enabled:1});
const items=[
 item(1,'Comun',1,'/give %player% pixelmon:poke_ball[pixelmon:poke_ball=great_ball] 1'),
 item(2,'Poco Comun',2,'/give %player% pixelmon:poke_ball[pixelmon:poke_ball=quick_ball] 1'),
 item(3,'Rara',3,'/give %player% pixelmon:poke_ball[pixelmon:poke_ball=ultra_ball] 1'),
 item(4,'Muy Rara',2,'/give %player% pixelmon:poke_ball[pixelmon:poke_ball=beast_ball] 1'),
 item(5,'Mitica',6,'/give %player% pixelmon:poke_ball[pixelmon:poke_ball=master_ball] 1')
];
const products=[{registry_id:'pixelmon:poke_ball',components:{'pixelmon:poke_ball':'quick_ball'},unlock_week:4}];
function fixture({week=2,role='usuario',status='active',unlock=2,published=1,ultra=0}={}){
 let committed=false,rolledBack=false,released=false;
 const calls=[];
 const c={async beginTransaction(){},async commit(){committed=true;},async rollback(){rolledBack=true;},release(){released=true;},async execute(sql,args){
   calls.push({sql,args});
   if(sql.startsWith('SELECT rol'))return [[{rol:role}]];
   if(sql.startsWith('SELECT p.unlock_week')){assert.deepEqual(args,['key-2','key']);return [[{unlock_week:unlock,active:published,shop_active:1}]];}
   if(sql.startsWith('SELECT rareza')){assert.deepEqual(args,[2]);return [rates];}
   if(sql.startsWith('SELECT id,name')){assert.deepEqual(args,[2]);return [items];}
   if(sql.startsWith('SELECT registry_id'))return [products];
   if(sql.startsWith('SELECT ultraspace_week'))return [[{ultraspace_week:ultra}]];
   throw new Error('Unexpected SQL '+sql);
 }};
 return {input:{pool:{async getConnection(){return c;}},getSeason:async()=>({id:1,state:{status,progression_week:week}}),userId:1,keyType:'2'},calls,states:()=>({committed,rolledBack,released})};
}
test('preview returns the exact effective draw distribution with shop floors and hidden Ultraespacio',async()=>{
 const f=fixture(),r=await chamberPreview(f.input);
 const d=chamberDistribution(describeItems(items,shopFloors(products),0),rates,2);
 assert.equal(r.prizeCount,1);
 assert.deepEqual(r.rarities.map(x=>x.basisPoints),d.rarities.map(x=>x.probabilidad));
 assert.equal(r.rarities.reduce((a,b)=>a+b.basisPoints,0),10000);
 assert.equal(r.rarities[0].basisPoints,10000);
 assert.deepEqual(Object.keys(r).sort(),['keyType','prizeCount','rarities','test','week'].sort());
 assert.ok(r.rarities.every(x=>Object.keys(x).sort().join(',')==='basisPoints,count,rarity'));
 assert.ok(f.calls.every(x=>x.sql.startsWith('SELECT')));
 assert.deepEqual(f.states(),{committed:true,rolledBack:false,released:true});
});
test('later week shows new eligible prizes and normalized odds',async()=>{
 const f=fixture({week:6,ultra:4}),r=await chamberPreview(f.input);
 assert.equal(r.prizeCount,5);
 assert.deepEqual(r.rarities.map(x=>x.basisPoints),rates.map(x=>x.weight_bp));
});
test('unpublished and future keys fail before exposing rates, and invalid chamber/test inputs are rejected',async()=>{
 for(const config of [{unlock:3},{published:0},{status:'draft'}]){
  const f=fixture(config);
  await assert.rejects(chamberPreview(f.input),{status:409});
  assert.ok(!f.calls.some(c=>c.sql.startsWith('SELECT rareza')));
  assert.deepEqual(f.states(),{committed:false,rolledBack:true,released:true});
 }
 await assert.rejects(chamberPreview({...fixture().input,keyType:'5'}),{status:400});
 await assert.rejects(chamberPreview({...fixture().input,testWeek:['6']}),{status:400});
});
test('test week requires authenticated admin and explicit draft test flag',async()=>{
 const old=process.env.CHRONICLES_ADMIN_REWARD_TESTS;
 process.env.CHRONICLES_ADMIN_REWARD_TESTS='1';
 try{
  const f=fixture({role:'administrador',status:'draft',week:0,ultra:4});
  const result=await chamberPreview({...f.input,testWeek:'6'});
  assert.equal(result.test,true);assert.equal(result.week,6);
  await assert.rejects(chamberPreview({...fixture({status:'draft'}).input,testWeek:'6'}),{status:403});
  await assert.rejects(chamberPreview({...fixture({role:'administrador'}).input,testWeek:'6'}),{status:403});
 }finally{if(old===undefined)delete process.env.CHRONICLES_ADMIN_REWARD_TESTS;else process.env.CHRONICLES_ADMIN_REWARD_TESTS=old;}
});
