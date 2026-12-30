import {localDate,SEASON_TZ} from './seasonCalendar.js';
export const WEEKLY_PURCHASE_LIMIT=10;
export const isMedallion=p=>p?.code==='key-weekly'&&p?.shop_code==='server'&&p?.currency==='PC'&&p?.delivery==='key';
const millis=86400000;
function midnight(date){
 const utc=Date.parse(date+'T00:00:00Z');
 // Madrid midnight in UTC; use the offset at Madrid midnight rather than seven fixed 24h days.
 const offset=new Intl.DateTimeFormat('en-US',{timeZone:SEASON_TZ,timeZoneName:'longOffset'}).formatToParts(new Date(utc-3600000)).find(p=>p.type==='timeZoneName')?.value;
 const m=/^GMT([+-])(\d{2}):(\d{2})$/.exec(offset||'');
 if(!m)throw Error('Desfase horario no válido');
 return (utc-(m[1]==='+'?1:-1)*(Number(m[2])*60+Number(m[3]))*60000)/1000;
}
export function weeklyPurchaseWindow(now=new Date()){
 const today=localDate(now),n=Date.parse(today+'T00:00:00Z'),weekday=new Date(n).getUTCDay();
 const start=n-((weekday+6)%7)*millis;
 const date=x=>new Date(x).toISOString().slice(0,10);
 return {start:midnight(date(start)),end:midnight(date(start+7*millis)),resetDate:date(start+7*millis)};
}
// The wallet/user row is locked before checking this during checkout. Historical purchases,
// including pre-V9 purchases and those made in demo, count; grants and gacha do not.
export async function medallionAllowance(db,{userId,minecraftuuid},now=new Date()){
 const window=weeklyPurchaseWindow(now);
 const [rows]=await db.execute("SELECT COALESCE(SUM(l.units),0) n FROM chronicles_shop_order_lines l JOIN chronicles_shop_orders o ON o.id=l.order_id JOIN chronicles_shop_products p ON p.id=l.product_id JOIN chronicles_shops s ON s.id=p.shop_id WHERE p.code='key-weekly' AND s.code='server' AND (o.user_id=? OR o.minecraft_uuid=?) AND o.created_at>=FROM_UNIXTIME(?) AND o.created_at<FROM_UNIXTIME(?)",[String(userId),minecraftuuid||'',window.start,window.end]);
 const purchased=Number(rows[0]?.n);
 if(!Number.isSafeInteger(purchased)||purchased<0)throw Error('Compras semanales no verificadas');
 return {limit:WEEKLY_PURCHASE_LIMIT,purchased,remaining:Math.max(0,WEEKLY_PURCHASE_LIMIT-purchased),resetDate:window.resetDate};
}
export function assertMedallionAllowance(q,allowance){
 const quantity=q.lines.reduce((n,l)=>n+(l.delivery?.keyType===6?l.units:0),0);
 if(quantity>0&&(!allowance||quantity>allowance.remaining))throw Object.assign(Error('Límite semanal de Medallones Oníricos: te quedan '+(allowance?.remaining??0)+' de 10 compras. Se renueva el lunes.'),{status:409});
}
