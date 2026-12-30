import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAdminEdit,applyAdminEdit} from '../services/adminBalanceEdits.js';
const original={id:1,rol:'administrador',pokedolares:'500300',pokecoins:'480000',Key1:'131',Key2:'74',Key3:'85',Key4:'17'};
const update=(extra={})=>({...original,expected:{...original},...extra});
function fixture({wallet={},tickets={},role='administrador'}={}){
 const calls=[],state={wallet:{...original,...wallet},tickets:{...tickets},role};
 return {calls,state,conn:{async execute(sql,args){
   calls.push({sql,args});
   if(sql.startsWith('SELECT CAST(discordid'))return [[{discordid:'123456789012345678',rol:state.role}]];
   if(sql.startsWith('SELECT CAST(pokedolares'))return [[state.wallet]];
   if(sql.startsWith('SELECT CAST(quantity')){const k=sql.includes('weekly')?'Key6':'Key5';return [Object.hasOwn(state.tickets,k)?[{quantity:state.tickets[k]}]:[]];}
   if(sql.startsWith('INSERT INTO chronicles_')){const k=sql.includes('weekly')?'Key6':'Key5';state.tickets[k]=args[1];return [{}];}
   if(sql.startsWith('UPDATE coins SET ')){const columns=sql.split(' SET ')[1].split(' WHERE ')[0].split(',').map(x=>x.split('=')[0]);columns.forEach((k,i)=>state.wallet[k]=args[i]);return [{}];}
   if(sql.startsWith('UPDATE users SET rol=')){state.role=args[0];return [{}];}
   throw Error('Unexpected SQL '+sql);
 }}};
}
test('admin can add first medallions without overwriting a wallet changed since opening edit',async()=>{
 const f=fixture({wallet:{pokecoins:'477000'}});
 const audit=await applyAdminEdit(f.conn,1,parseAdminEdit(update({tokenChanges:{Key6:{expected:'0',value:'10'}}})));
 assert.deepEqual(audit,[{token:'Key6',before:'0',after:'10'}]);
 assert.equal(f.state.tickets.Key6,'10');
 assert.equal(f.state.wallet.pokecoins,'477000');
 assert.ok(!f.calls.some(c=>/^UPDATE (coins|users)|pity|shop_orders|grants/.test(c.sql)));
});
test('both ticket balances can be edited, including zero and exact integer precision',async()=>{
 const f=fixture({tickets:{Key5:'4',Key6:'10'}});
 await applyAdminEdit(f.conn,1,parseAdminEdit(update({tokenChanges:{Key5:{expected:'4',value:'0'},Key6:{expected:'10',value:'9007199254740993'}}})));
 assert.deepEqual(f.state.tickets,{Key5:'0',Key6:'9007199254740993'});
});
test('a roll after opening the modal conflicts instead of restoring spent medallions',async()=>{
 const f=fixture({tickets:{Key6:'9'}});
 await assert.rejects(applyAdminEdit(f.conn,1,parseAdminEdit(update({tokenChanges:{Key6:{expected:'10',value:'20'}}}))),{status:409});
 assert.equal(f.state.tickets.Key6,'9');
 assert.ok(!f.calls.some(c=>/^INSERT|^UPDATE/.test(c.sql)));
});
test('changing another field leaves live ticket balance untouched',async()=>{
 const f=fixture({tickets:{Key6:'9'},wallet:{Key1:'130'}});
 await applyAdminEdit(f.conn,1,parseAdminEdit(update({pokedolares:'100',Key6:'10',tokenChanges:{}})));
 assert.equal(f.state.wallet.pokedolares,'100');
 assert.equal(f.state.wallet.Key1,'130');
 assert.equal(f.state.tickets.Key6,'9');
 assert.ok(!f.calls.some(c=>c.sql.includes('_tickets')));
});
test('stale explicitly edited wallet field conflicts before writing tickets',async()=>{
 const f=fixture({wallet:{Key1:'130'}});
 await assert.rejects(applyAdminEdit(f.conn,1,parseAdminEdit(update({Key1:'200',tokenChanges:{Key6:{expected:'0',value:'10'}}}))),{status:409});
 assert.ok(!f.calls.some(c=>/^INSERT|^UPDATE/.test(c.sql)));
});
test('rejects invalid quantities, unknown keys, unsafe integers and missing expected snapshot',()=>{
 for(const value of ['-1','1.5','1e2','18446744073709551616','',9007199254740992,null,true]){
   assert.throws(()=>parseAdminEdit(update({tokenChanges:{Key6:{expected:'0',value}}})),{status:400});
 }
 assert.throws(()=>parseAdminEdit(update({tokenChanges:{Key7:{expected:'0',value:'10'}}})),{status:400});
 assert.throws(()=>parseAdminEdit({...original,tokenChanges:{Key6:{expected:'0',value:'10'}}}),{status:400});
});
test('legacy client read-only Key5 and Key6 remain ignored',async()=>{
 const f=fixture({tickets:{Key6:'5'}});
 await applyAdminEdit(f.conn,1,parseAdminEdit({...original,Key5:'20',Key6:'20'}));
 assert.equal(f.state.tickets.Key6,'5');
 assert.ok(!f.calls.some(c=>c.sql.includes('_tickets')));
});
