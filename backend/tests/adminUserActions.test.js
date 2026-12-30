import test from 'node:test';
import assert from 'node:assert/strict';
import {adminUserActions} from '../services/adminUserActions.js';
const env={CHRONICLES_ACCOUNT_RESETS:'1',CHRONICLES_MINECRAFT_RELINKS:'1',CHRONICLES_SHOP_CHECKOUT:'0',CHRONICLES_ADMIN_REWARD_TESTS:'0',CHRONICLES_DELIVERY_KEY:'disabled'};
const context={actor:2,db:'s1_bot_pruebas_20261213_053256',season:{status:'draft',demo_week:0},env};
const user={id:1,rol:'entrenador',discordid:'123456789012345678',minecraftuuid:'mock'};
test('buttons reflect the real maintenance gates and preserve linked accounts',()=>{
 const allowed=adminUserActions(user,context);
 assert.equal(allowed.reset_enabled,true);assert.equal(allowed.relink_enabled,true);assert.equal(allowed.password_enabled,true);
 assert.equal(allowed.delete_enabled,false);assert.match(allowed.delete_reason,/vinculada/);
 for(const [patch,re] of [[{CHRONICLES_ACCOUNT_RESETS:'0'},/mantenimiento/],[{CHRONICLES_SHOP_CHECKOUT:'1'},/compras/],[{CHRONICLES_ADMIN_REWARD_TESTS:'1'},/recompensas/],[{CHRONICLES_DELIVERY_KEY:'b'.repeat(64)},/entrega/]]){
  const value=adminUserActions(user,{...context,env:{...env,...patch}});
  assert.equal(value.reset_enabled,false);assert.match(value.reset_reason,re);
 }
 assert.equal(adminUserActions(user,{...context,env:{...env,CHRONICLES_MINECRAFT_RELINKS:'0'}}).relink_enabled,false);
});
test('calendar, demonstration and allowed database govern reset only; no accidental enablement',()=>{
 for(const season of [null,{status:'active'},{status:'scheduled'},{status:'finished'},{status:'draft',demo_week:7}]){
  const value=adminUserActions(user,{...context,season});
  assert.equal(value.reset_enabled,false);assert.ok(value.reset_reason);assert.equal(value.password_enabled,true);
 }
 assert.equal(adminUserActions(user,{...context,db:'s1_bot'}).reset_enabled,false);
 const prod={...context,db:'s1_bot',env:{...env,NODE_ENV:'production',DB_NAME:'s1_bot',CHRONICLES_ACCOUNT_RESET_DATABASE:'s1_bot'}};
 assert.equal(adminUserActions(user,prod).reset_enabled,true);
 assert.equal(adminUserActions(user,{...prod,db:'wrong'}).reset_enabled,false);
});
test('no UI enablement when deliveries, bank or daily claims are in review',()=>{
 for(const field of ['delivery_busy','bank_busy','daily_busy']){
  const value=adminUserActions({...user,[field]:'1'},context);
  assert.equal(value.reset_enabled,false);assert.ok(value.reset_reason);
  if(field!=='daily_busy')assert.equal(value.relink_enabled,false);
 }
});
test('unlinked users with history, self and administrator have explanatory restrictions',()=>{
 const unlinked={id:3,rol:'entrenador',discordid:null,minecraftuuid:null};
 assert.equal(adminUserActions(unlinked,context).delete_enabled,true);
 assert.equal(adminUserActions({...unlinked,has_history:'1'},context).delete_enabled,false);
 assert.equal(adminUserActions(unlinked,context).relink_enabled,false);
 for(const target of [{...user,id:2},{...user,rol:'administrador'}]){
  const result=adminUserActions(target,context);
  for(const name of ['reset','relink','delete','password']){assert.equal(result[name+'_enabled'],false);assert.ok(result[name+'_reason']);}
 }
 assert.equal(adminUserActions({...user,id:2},context).role_edit_enabled,false);
});
