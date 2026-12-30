import {chamberWeek} from './adminRewardTesting.js';
import {chamberDistribution,describeItems,readShopFloors} from './gachaChambers.js';
import {readUltraWeek} from './ultraSpace.js';
import {problem} from './gachaRules.js';

// Only return aggregate chances of currently eligible prizes. No commands, future rewards or private unlock configuration.
export async function chamberPreview({pool,getSeason,userId,keyType,testWeek}){
 if(!/^[1-4]$/.test(String(keyType)))throw problem(400,'Gachapón no válido.');
 if(testWeek!==undefined&&(typeof testWeek!=='string'||! /^(?:[1-6])$/.test(testWeek)))throw problem(400,'Semana de prueba inválida.');
 const key=Number(keyType);
 const c=await pool.getConnection();
 try{
  await c.beginTransaction();
  const [users]=await c.execute('SELECT rol FROM users WHERE id=?',[userId]);
  if(users.length!==1)throw problem(403,'Usuario no válido.');
  const {id:seasonId,state}=await getSeason(c);
  const week=chamberWeek(state,users[0].rol,testWeek===undefined?undefined:Number(testWeek));
  const [products]=await c.execute("SELECT p.unlock_week,p.active,s.active AS shop_active FROM chronicles_shop_products p JOIN chronicles_shops s ON s.id=p.shop_id WHERE s.code='server' AND s.currency='PC' AND p.code=? AND p.delivery=?",['key-'+key,'key']);
  const p=products[0];
  if(!p||Number(p.active)!==1||Number(p.shop_active)!==1||Number(p.unlock_week)>week)throw problem(409,'Este gachapón todavía no está disponible.');
  const [rates]=await c.execute('SELECT rareza,weight_bp FROM chronicles_gacha_chamber_rates WHERE key_type=? ORDER BY rareza',[key]);
  const [items]=await c.execute('SELECT id,name,rareza,imagen,comando_mc,peso,key_type,unlock_week,enabled FROM gacha_items WHERE key_type=? AND enabled=1 ORDER BY id',[key]);
  const floors=await readShopFloors(c);
  const ultraWeek=await readUltraWeek(c,seasonId);
  const d=chamberDistribution(describeItems(items,floors,ultraWeek),rates,Number(week));
  const result={keyType:key,week:Number(week),test:testWeek!==undefined,prizeCount:d.eligible.filter(i=>(d.odds.get(String(i.id))||0)>0).length,
   rarities:d.rarities.map(r=>({rarity:r.rareza,basisPoints:r.probabilidad,count:d.eligible.filter(i=>i.rareza===r.rareza&&(d.odds.get(String(i.id))||0)>0).length}))};
  await c.commit();
  return result;
 }catch(error){await c.rollback().catch(()=>{});throw error;}
 finally{c.release();}
}
