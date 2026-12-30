import {isMedallion} from './weeklyPurchaseLimit.js';
const invalid=message=>Object.assign(Error(message),{status:409});
export async function seasonPurchaseAllowances(db,{seasonId,userId,minecraftuuid},products){
 const limited=products.filter(p=>p.player_limit!=null&&!isMedallion(p));
 if(!limited.length)return new Map();
 const [rows]=await db.execute("SELECT l.product_id,CAST(SUM(l.units) AS CHAR) n FROM chronicles_shop_order_lines l JOIN chronicles_shop_orders o ON o.id=l.order_id WHERE (o.user_id=? OR o.minecraft_uuid=?) AND o.season_id=? AND l.product_id IN ("+limited.map(()=>'?').join(',')+") GROUP BY l.product_id",[String(userId),minecraftuuid||'',seasonId,...limited.map(p=>p.id)]);
 const counts=new Map(rows.map(r=>[Number(r.product_id),String(r.n)]));
 return new Map(limited.map(p=>{
  const limit=Number(p.player_limit),raw=counts.get(Number(p.id))||'0';
  if(!Number.isSafeInteger(limit)||limit<1||!/^\d+$/.test(raw))throw invalid('Límite de temporada no verificable.');
  const cap=BigInt(limit),n=BigInt(raw);
  const purchased=Number(n>cap?cap:n);
  return [Number(p.id),{limit,purchased,remaining:limit-purchased}];
 }));
}
export function assertSeasonPurchaseAllowance(q,allowances){
 const requested=new Map();
 for(const l of q.lines)if(allowances.has(Number(l.id)))requested.set(Number(l.id),(requested.get(Number(l.id))||0)+l.units);
 for(const [id,n] of requested)if(n>allowances.get(id).remaining)throw invalid('Límite de temporada alcanzado: '+q.lines.find(l=>Number(l.id)===id).name);
}
