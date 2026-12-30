import {createHash,randomUUID} from 'node:crypto';
const safeMethods=new Set(['GET','HEAD','OPTIONS']);
const localOrigins=['http://localhost:3000','http://localhost:5173','http://127.0.0.1:3000','http://127.0.0.1:5173'];
export function allowedWebOrigins(env=process.env){
 if(env.CHRONICLES_STAGE_ORIGIN){
  const u=new URL(env.CHRONICLES_STAGE_ORIGIN);
  if(u.origin!==env.CHRONICLES_STAGE_ORIGIN||
     !((u.origin==='https://pixelmon-staging.holehosting.net')||
       (u.origin==='http://localhost:18082')))throw Error('Origen STAGING invalido');
  return [u.origin];
 }
 return env.NODE_ENV==='production'?['https://pixelmonchronicles.holehosting.net']:localOrigins;
}
export function assertRuntimeSecurity(env=process.env){
 if(env.NODE_ENV!=='production')return;
 const secret=env.JWT_SECRET;
 if(typeof secret!=='string'||Buffer.byteLength(secret,'utf8')<32||
    /^(?:secret|password|changeme|default|replace|test)(?:[\W_\d]*)$/i.test(secret)||
    secret===env.DB_PASSWORD||secret===env.CHRONICLES_DELIVERY_KEY)throw Error('JWT_SECRET de produccion insuficiente o reutilizado');
}
export function csrfDecision(method,origin,requestHeader,allowed){
 if(safeMethods.has(method))return true;
 return typeof origin==='string'&&allowed.includes(origin)&&requestHeader==='1';
}
// Strict Origin AND a non-safelisted header prevent browser form submissions and
// cross-origin AJAX from creating authenticated changes. CORS is exact, not suffix matching.
export const browserWrites=allowed=>(req,res,next)=>{
 if(!csrfDecision(req.method,req.get('Origin'),req.get('X-Chronicles-Request'),allowed)){
  res.locals.securityReason='csrf';return res.status(403).json({message:'Petición no autorizada. Recarga la página.'});
 }
 next();
};
export function cookieOptions(env=process.env){return {httpOnly:true,secure:env.NODE_ENV==='production',sameSite:'lax',path:'/'};}
export const loginAccountKey=(req,ip)=>{
 const name=req.body?.usuario;
 if(typeof name!=='string'||name.length===0||name.length>100)return 'ip:'+ip;
 const norm=name.normalize('NFKD').replace(/\p{M}/gu,'').trim().toLowerCase();
 return 'account:'+createHash('sha256').update(norm).digest('hex');
};
export function securityEvents(req,res,next){
 const trace=randomUUID();res.set('X-Request-ID',trace);
 res.on('finish',()=>{
  const status=res.statusCode,admin=req.user?.rol==='administrador';
  if(![401,403,429].includes(status)&&!(admin&&!safeMethods.has(req.method)&&status>=200&&status<300))return;
  // Do not store request bodies, tokens, cookies, credentials, query strings or URLs.
  const part=(req.originalUrl||'').split(/[/?]/)[2]||'other';
  const group=['auth','admin','gacha','streak','season','upload','shops','home','pokedex'].includes(part)?part:'other';
  const actor=/^[1-9]\d{0,19}$/.test(String(req.user?.id))?String(req.user.id):undefined;
  console.info(JSON.stringify({event:'web-security',at:new Date().toISOString(),trace,group,method:req.method,status,reason:res.locals.securityReason||undefined,actor,ip:req.ip}));
 });
 next();
}
export function apiPrivate(req,res,next){res.set('Cache-Control','private, no-store');res.vary('Cookie');next();}
export function errorResponse(err,req,res,next){
 if(res.headersSent)return next(err);
 const code=err?.code;
 const status=code==='LIMIT_FILE_SIZE'||err?.type==='entity.too.large'?413:
   err?.status===403?403:err?.status===415?415:
   err?.type==='entity.parse.failed'||(typeof code==='string'&&code.startsWith('LIMIT_'))||err?.status===400?400:500;
 console.warn(JSON.stringify({event:'web-request-error',status,trace:res.get('X-Request-ID')||null}));
 res.status(status).json({message:status===413?'Archivo o solicitud demasiado grande.':status===403?'Origen no permitido.':status===415?'Tipo de archivo no permitido.':status===400?'Solicitud no válida.':'Error interno del servidor.'});
}
