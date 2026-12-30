import {Router,raw} from 'express';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {rateLimit} from 'express-rate-limit';
import {bridgeEnabled,claim,stackOffers,claimStack,receipt,uuid} from '../services/shopOrders.js';
const router=Router(), seen=new Map();
const sign=(key,value)=>createHmac('sha256',Buffer.from(key,'hex')).update(value).digest('hex');
router.use(rateLimit({windowMs:60000,limit:300,standardHeaders:true,legacyHeaders:false}));
router.post('/',raw({type:'application/json',limit:'32kb'}),async(req,res)=>{
 res.set('Cache-Control','no-store');
 const key=process.env.CHRONICLES_DELIVERY_KEY, t=req.get('X-Chronicles-Time')||'', n=req.get('X-Chronicles-Nonce')||'', sig=req.get('X-Chronicles-Signature')||'';
 if(!bridgeEnabled()||!/^\d{10}$/.test(t)||Math.abs(Date.now()/1000-Number(t))>30||!uuid(n)||!(/^[0-9a-f]{64}$/.test(sig))||!Buffer.isBuffer(req.body))return res.sendStatus(401);
 const body=req.body.toString('utf8'), expected=sign(key,'request\n'+t+'\n'+n+'\n'+body);
 if(!timingSafeEqual(Buffer.from(sig,'hex'),Buffer.from(expected,'hex')))return res.sendStatus(401);
 for(const [k,v] of seen)if(v<Date.now())seen.delete(k);
 if(seen.has(n))return res.sendStatus(409);
 seen.set(n,Date.now()+65000);
 const respond=(status,obj)=>{const s=JSON.stringify(obj);res.set('X-Chronicles-Signature',sign(key,'response\n'+n+'\n'+s));res.status(status).type('application/json').send(s);};
 try{
  const p=JSON.parse(body);
  if(p.action==='poll'){
   if(!Array.isArray(p.players)||p.players.length>500||p.players.some(x=>!uuid(x?.uuid)||!Number.isInteger(x.capacity)||x.capacity<0||x.capacity>36)||new Set(p.players.map(x=>x.uuid)).size!==p.players.length)return respond(400,{error:'players'});
   return respond(200,{job:await claim(p.players)});
  }
  if(p.action==='stack-offers'){
   if(!Array.isArray(p.players)||p.players.length>500||p.players.some(x=>!uuid(x?.uuid))||new Set(p.players.map(x=>x.uuid)).size!==p.players.length||!Number.isSafeInteger(p.after)||p.after<0||p.after>4294967295)return respond(400,{error:'players'});
   return respond(200,{offers:await stackOffers(p.players,p.after)});
  }
  if(p.action==='stack-claim')return respond(200,{job:await claimStack(p.line,p.uuid,p.argument,p.capacity)});
  if(p.action==='receipt')return respond(200,await receipt(p.attempt,p.result));
  return respond(400,{error:'action'});
 }catch(e){console.error('[shop delivery]',e.code||e.name);return respond(e.status||500,{error:'delivery'});}
});
export default router;
