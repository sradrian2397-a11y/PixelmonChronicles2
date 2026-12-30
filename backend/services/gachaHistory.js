import {gachaImageUrl} from './gachaImage.js';
import {undecidedSql,rewardDecisionOf,unlockLevelOf,rewardAvailability,rewardSeason} from './gachaRewardState.js';
const PAGE_SIZE=20;
const TYPES=new Set(['all','1','2','3','4','5','weekly']);
const RARITIES=new Set(['all','C','UC','R','UR','M','S','SR','SSR']);
const LEGACY={C:'Comun',UC:'Poco Comun',R:'Rara',UR:'Muy Rara',M:'Mitica',SSR:'Shiny'};
const LEGACY_CODES=Object.fromEntries(Object.entries(LEGACY).map(([k,v])=>[v,k]));
const problem=message=>Object.assign(new Error(message),{status:400});
const parse=value=>typeof value==='string'?JSON.parse(value):value;
const cursorFor=row=>Buffer.from(JSON.stringify([row.cursor_date,String(row.line_id)]),'utf8').toString('base64url');
function readCursor(value){
 if(value==null||value==='')return null;
 if(typeof value!=='string'||value.length>200||!/^[A-Za-z0-9_-]+$/.test(value))throw problem('Paginación no válida.');
 try{
  const c=JSON.parse(Buffer.from(value,'base64url').toString('utf8'));
  if(!Array.isArray(c)||c.length!==2||typeof c[0]!=='string'||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(c[0])||typeof c[1]!=='string'||!/^\d{1,20}$/.test(c[1])||BigInt(c[1])>18446744073709551615n)throw Error();
  return c;
 }catch{throw problem('Paginación no válida.');}
}
export function normalizeHistoryQuery(query={}){
 const type=query.type??'all',rarity=query.rarity??'all',claimable=query.claimable??'0';
 if(!TYPES.has(type)||!RARITIES.has(rarity)||!['0','1'].includes(claimable))throw problem('Filtro no válido.');
 return {type,rarity,claimable:claimable==='1',cursor:readCursor(query.before)};
}
function orderAfter(alias,cursor,args){
 if(!cursor)return '';
 args.push(cursor[0],cursor[0],cursor[1]);
 return ' AND ('+alias+'.created_at<? OR ('+alias+'.created_at=? AND l.id<CAST(? AS UNSIGNED)))';
}
const lineColumns="CAST(l.id AS CHAR) line_id,l.units,l.delivered,l.snapshot,o.season_id,CASE WHEN l.delivery='item' AND l.state='processing' AND l.attempt_at<NOW()-INTERVAL 60 SECOND THEN 'review' ELSE l.state END state";
const delivery=r=>({state:r.state||'pending',units:Number(r.units??1),delivered:Number(r.delivered??0)});
const compare=(a,b)=>a.cursor_date===b.cursor_date?(BigInt(a.line_id)===BigInt(b.line_id)?0:BigInt(a.line_id)>BigInt(b.line_id)?-1:1):a.cursor_date>b.cursor_date?-1:1;
export async function getGachaHistory(pool,userId,rawQuery){
 const {type,rarity,claimable,cursor}=normalizeHistoryQuery(rawQuery),uid=String(userId),sources=[],counts=[];
 if(type!=='weekly'&&(rarity==='all'||LEGACY[rarity])){
  const args=[uid,uid];
  let filter='g.user_id=? AND o.user_id=?';
  if(type!=='all'){filter+=' AND g.key_type=?';args.push(Number(type));}
  if(rarity!=='all'){filter+=" AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(l.snapshot,'$.gacha.item.rareza')),JSON_UNQUOTE(JSON_EXTRACT(g.item,'$.rareza')))=?";args.push(LEGACY[rarity]);}
  if(claimable)filter+=' AND '+undecidedSql();
  const from=" FROM chronicles_gacha_rolls g JOIN chronicles_shop_orders o ON o.id=g.id JOIN chronicles_shop_order_lines l ON l.order_id=o.id WHERE ";
  counts.push(pool.execute('SELECT COUNT(*) total'+from+filter,[...args]).then(([[r]])=>Number(r.total)));
  filter+=orderAfter('g',cursor,args);
  sources.push(pool.execute("SELECT g.id batch_id,g.key_type,g.item,g.created_at,DATE_FORMAT(g.created_at,'%Y-%m-%d %H:%i:%s') cursor_date,"+lineColumns+" FROM chronicles_gacha_rolls g JOIN chronicles_shop_orders o ON o.id=g.id JOIN chronicles_shop_order_lines l ON l.order_id=o.id WHERE "+filter+' ORDER BY g.created_at DESC,l.id DESC LIMIT '+(PAGE_SIZE+1),args).then(([rows])=>rows.map(r=>({...r,source:'regular'}))));
 }
 if((type==='all'||type==='weekly')&&rarity!=='M'){
  const args=[uid,uid];
  let filter='w.user_id=? AND o.user_id=?';
  if(rarity!=='all'){filter+=" AND JSON_UNQUOTE(JSON_EXTRACT(l.snapshot,'$.weekly.rarity'))=?";args.push(rarity);}
  if(claimable)filter+=' AND '+undecidedSql();
  const from=" FROM chronicles_weekly_rolls w JOIN chronicles_shop_orders o ON o.id=w.id JOIN chronicles_shop_order_lines l ON l.order_id=o.id WHERE ";
  counts.push(pool.execute('SELECT COUNT(*) total'+from+filter,[...args]).then(([[r]])=>Number(r.total)));
  filter+=orderAfter('w',cursor,args);
  sources.push(pool.execute("SELECT w.id batch_id,w.week_number,w.pulls,w.result,w.created_at,DATE_FORMAT(w.created_at,'%Y-%m-%d %H:%i:%s') cursor_date,"+lineColumns+" FROM chronicles_weekly_rolls w JOIN chronicles_shop_orders o ON o.id=w.id JOIN chronicles_shop_order_lines l ON l.order_id=o.id WHERE "+filter+' ORDER BY w.created_at DESC,l.id DESC LIMIT '+(PAGE_SIZE+1),args).then(([rows])=>rows.map(r=>({...r,source:'weekly'}))));
 }
 const [sourceRows,countRows]=await Promise.all([Promise.all(sources),Promise.all(counts)]);
 const sorted=sourceRows.flat().sort(compare),rows=sorted.slice(0,PAGE_SIZE);
 const nextCursor=sorted.length>PAGE_SIZE?cursorFor(rows[rows.length-1]):null;
 const seasons=new Map();
 for(const r of rows){
  const level=unlockLevelOf(r.snapshot);
  if(level!=null&&!seasons.has(r.season_id))seasons.set(r.season_id,rewardSeason(pool,r.season_id));
 }
 const resolved=new Map(await Promise.all([...seasons].map(async([id,p])=>[id,await p])));
 const entries=rows.flatMap(r=>{
  const decision=rewardDecisionOf(r),level=unlockLevelOf(r.snapshot);
  const availability=rewardAvailability(resolved.get(r.season_id),level);
  const common={id:String(r.line_id),batchId:r.batch_id,createdAt:r.created_at,decision,claimRequired:String(parse(r.snapshot)?.claimRequired)==='true',...availability,...delivery(r)};
  if(r.source==='regular'){
   const g=parse(r.snapshot)?.gacha;
   const item=g?.item??parse(r.item);
   return [{...common,type:String(r.key_type),week:null,testWeek:item.testWeek??null,claimOnly:[true,'true'].includes(parse(r.snapshot)?.claimOnly),pulls:g?.count??1,name:item.name,sprite:item.sprite||gachaImageUrl(item.imagen),rarity:LEGACY_CODES[item.rareza]||'other',rarityLabel:item.rareza,shiny:item.rareza==='Shiny',pull:g?.pull??1,pullNumber:null}];
  }
  const result=parse(r.result),p=result.rewards.find(p=>String(p.lineId)===String(r.line_id));
  if(!p||(rarity!=='all'&&p.rarity!==rarity))return [];
  let pullNumber=null;
  try{if(/^\d+$/.test(String(result.total)))pullNumber=(BigInt(result.total)-BigInt(r.pulls)+BigInt(p.pull)).toString();}catch{}
  return [{...common,type:'weekly',week:Number(r.week_number),pulls:Number(r.pulls),name:p.name,sprite:p.sprite,rarity:p.rarity,baseRarity:p.baseRarity,shiny:Boolean(p.shiny),level:parse(r.snapshot)?.pokemon?.level??p.level,pull:p.pull,pullNumber,guaranteed:Boolean(p.guaranteed),bonus:Boolean(p.bonus)}];
 });
 return {entries,nextCursor,total:countRows.reduce((a,b)=>a+b,0)};
}
