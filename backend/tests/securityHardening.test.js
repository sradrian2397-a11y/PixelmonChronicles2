import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,cp,writeFile,rm} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join} from 'node:path';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import {rateLimit,ipKeyGenerator} from 'express-rate-limit';
import {allowedWebOrigins,csrfDecision,cookieOptions,assertRuntimeSecurity,loginAccountKey,browserWrites,apiPrivate,errorResponse} from '../middlewares/security.middleware.js';
import {checkLoginPassword,passwordBytesOk,upgradeLegacyPassword} from '../services/passwordPolicy.js';
import {sessionHash,createWebSession,revokeWebSession,sessionSeconds} from '../services/webSessions.js';
import {imageMagic,uploadMimeTypes} from '../services/imageUploadPolicy.js';
const origin='https://pixelmon-staging.holehosting.net';
test('exact origins, browser write header, safe cookie flags and production secret guard',()=>{
 assert.deepEqual(allowedWebOrigins({NODE_ENV:'production'}),['https://pixelmonchronicles.holehosting.net']);
 assert.deepEqual(allowedWebOrigins({CHRONICLES_STAGE_ORIGIN:origin}),[origin]);
 assert.throws(()=>allowedWebOrigins({CHRONICLES_STAGE_ORIGIN:origin+'.invalid'}));
 for(const m of ['POST','PUT','PATCH','DELETE']){
  assert.ok(csrfDecision(m,origin,'1',[origin]));
  for(const [o,h] of [[undefined,'1'],['null','1'],[origin+'.invalid','1'],[origin,null],['https://holehosting.net','1']])assert.equal(csrfDecision(m,o,h,[origin]),false);
 }
 assert.ok(csrfDecision('GET',undefined,undefined,[origin]));
 assert.deepEqual(cookieOptions({NODE_ENV:'production'}),{httpOnly:true,secure:true,sameSite:'lax',path:'/'});
 assert.throws(()=>assertRuntimeSecurity({NODE_ENV:'production',JWT_SECRET:'short'}));
 assert.throws(()=>assertRuntimeSecurity({NODE_ENV:'production',JWT_SECRET:'a'.repeat(64),DB_PASSWORD:'a'.repeat(64)}));
 assert.doesNotThrow(()=>assertRuntimeSecurity({NODE_ENV:'production',JWT_SECRET:'a'.repeat(64)}));
 assert.equal(loginAccountKey({body:{usuario:'TEST'}},'ip1'),loginAccountKey({body:{usuario:'test'}},'ip2'));
});
test('legacy SHA256 accepts only correct password and upgrades atomically; bcrypt byte boundary',async()=>{
 const p='test-fixture-credential-2026',legacy=createHash('sha256').update(p).digest('hex');
 assert.deepEqual(await checkLoginPassword(bcrypt,p,legacy),{valid:true,legacy:true});
 assert.equal((await checkLoginPassword(bcrypt,'wrong',legacy)).valid,false);
 assert.equal((await checkLoginPassword(bcrypt,p,undefined)).valid,false);
 assert.equal(passwordBytesOk('é'.repeat(37)),false);
 const calls=[];const db={execute:async(q,a)=>{calls.push([q,a]);return [{affectedRows:1}];}};
 const hash=await upgradeLegacyPassword(db,bcrypt,{id:5,passwd:legacy},p);
 assert.match(hash,/^\$2[ab]\$12\$/);assert.ok(await bcrypt.compare(p,hash));
 assert.match(calls[0][0],/BINARY passwd=BINARY \?/);
 assert.deepEqual(calls[0][1].slice(1),[5,legacy]);
 assert.equal(await upgradeLegacyPassword({execute:async()=>[{affectedRows:0}]},bcrypt,{id:5,passwd:legacy},p),null);
});
test('session DB stores only token digest, expires admin sessions after 8h, revokes exact session',async()=>{
 const calls=[];const db={execute:async(q,a)=>{calls.push([q,a]);return [{affectedRows:1}];}};
 const {jti,seconds}=await createWebSession(db,5,'administrador');
 assert.match(jti,/^[a-f0-9]{64}$/);assert.equal(seconds,8*3600);
 assert.equal(sessionSeconds('entrenador'),24*3600);
 assert.equal(calls[0][1][0],sessionHash(jti));assert.notEqual(calls[0][1][0],jti);
 await revokeWebSession(db,5,jti);assert.match(calls[2][0],/session_digest=\? AND user_id=\?/);
 assert.equal(sessionHash('tampered'),null);
});
test('uploads accept only allowed raster signatures/MIME, not SVG or executable masquerade',()=>{
 assert.equal(imageMagic(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')),null);
 assert.equal(imageMagic(Buffer.from('MZ')),null);
 assert.equal(imageMagic(Buffer.from([137,80,78,71,13,10,26,10])), 'png');
 assert.equal(imageMagic(Buffer.from([255,216,255])), 'jpeg');
 assert.equal(imageMagic(Buffer.from('GIF89a')),'gif');assert.equal(imageMagic(Buffer.from('RIFF0000WEBP')),'webp');
 assert.equal(uploadMimeTypes.has('image/svg+xml'),false);
});
test('real Express + JWT + bcrypt HTTP test with isolated DB double: CSRF, login, admin denial and logout replay',async()=>{
 const root=await mkdtemp(join(fileURLToPath(new URL('../',import.meta.url)),'.security-qa-'));
 const oldEnv={NODE_ENV:process.env.NODE_ENV,JWT_SECRET:process.env.JWT_SECRET};
 let server;
 try{
  for(const d of ['config','controllers','middlewares','services','utils'])await mkdir(join(root,d));
  for(const f of ['controllers/auth.controller.js','middlewares/auth.middleware.js','middlewares/security.middleware.js','services/sessionCredentials.js','services/webSessions.js','services/passwordPolicy.js'])await cp(new URL('../'+f,import.meta.url),join(root,f));
  await writeFile(join(root,'config/db.js'),'export const pool=globalThis.__chroniclesSecurityTestDb;');
  await writeFile(join(root,'utils/streakHelper.js'),'export const checkAndUpdateStreak=async()=>0;');
  const password='test-fixture-not-a-real-password',user={id:5,username:'TestFixture',rol:'entrenador',passwd:await bcrypt.hash(password,4),discordid:null,minecraftuser:null,minecraftuuid:null};
  const sessions=new Set();
  globalThis.__chroniclesSecurityTestDb={
   query:async(sql,args)=>{
    assert.ok(Array.isArray(args));
    if(sql.includes('WHERE username = ?'))return [args[0]===user.username?[user]:[]];
    if(sql.includes('WHERE id = ?'))return [[{id:user.id,username:user.username,rol:user.rol}]];
    throw Error('Unexpected mocked query');
   },
   execute:async(sql,args)=>{
    if(sql.startsWith('INSERT INTO chronicles_web_sessions')){sessions.add(args[0]);return [{affectedRows:1}];}
    if(sql.startsWith('DELETE FROM chronicles_web_sessions WHERE expires_at'))return [{affectedRows:0}];
    if(sql.startsWith('DELETE FROM chronicles_web_sessions WHERE session_digest')){sessions.delete(args[0]);return [{affectedRows:1}];}
    if(sql.includes('EXISTS (SELECT 1 FROM chronicles_web_sessions'))return [sessions.has(args[1])&&String(args[0])==='5'?[user]:[]];
    if(sql.startsWith('SELECT username,rol'))return [[user]];
    throw Error('Unexpected mocked execute');
   }
  };
  Object.assign(process.env,{NODE_ENV:'production',JWT_SECRET:'fixture-secret-'+('q'.repeat(64))});
  const auth=await import(pathToFileURL(join(root,'controllers/auth.controller.js')));
  const guard=await import(pathToFileURL(join(root,'middlewares/auth.middleware.js')));
  const app=express();
  app.use('/api',apiPrivate);
  app.use(cors({origin:(o,cb)=>!o||o===origin?cb(null,true):cb(Object.assign(Error('origin'),{status:403})),credentials:true,allowedHeaders:['Content-Type','X-Chronicles-Request']}));
  app.use('/api',browserWrites([origin]));app.use(express.json({limit:'1kb'}));app.use(cookieParser());
  app.post('/api/auth/login',auth.login);app.post('/api/auth/logout',auth.logout);app.get('/api/auth/me',guard.verifyToken,auth.me);
  app.get('/api/admin',guard.verifyToken,guard.verifyAdmin,(req,res)=>res.json({ok:true}));
  app.use(errorResponse);
  server=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s));});
  const url='http://127.0.0.1:'+server.address().port;
  const post=(path,body,headers={})=>fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  const headers={Origin:origin,'X-Chronicles-Request':'1'};
  assert.equal((await post('/api/auth/login',{usuario:user.username,password},{Origin:origin})).status,403);
  assert.equal((await post('/api/auth/login',{usuario:user.username,password},{...headers,Origin:'https://invalid.example'})).status,403);
  assert.equal((await post('/api/auth/login',{usuario:"x' OR '1'='1",password},headers)).status,401);
  assert.equal((await fetch(url+'/api/admin')).status,401);
  const login=await post('/api/auth/login',{usuario:user.username,password},headers);
  assert.equal(login.status,200);assert.equal(sessions.size,1);
  assert.match(login.headers.get('cache-control'),/no-store/);
  const setCookie=login.headers.get('set-cookie');for(const v of [/HttpOnly/i,/Secure/i,/SameSite=Lax/i])assert.match(setCookie,v);
  const cookie=setCookie.split(';')[0],body=await login.json();
  assert.ok(!body.token&&!body.user.passwd);
  assert.equal((await fetch(url+'/api/auth/me',{headers:{cookie}})).status,200);
  assert.equal((await fetch(url+'/api/admin',{headers:{cookie}})).status,403);
  const fake=jwt.sign({id:5,username:user.username,rol:'administrador',credential:'x'.repeat(64),jti:'a'.repeat(64)},'wrong-secret');
  assert.equal((await fetch(url+'/api/admin',{headers:{cookie:'pixelmon_token='+fake}})).status,401);
  assert.equal((await post('/api/auth/logout',{},headers)).status,200);assert.equal(sessions.size,1);
  assert.equal((await post('/api/auth/logout',{},{...headers,cookie})).status,200);assert.equal(sessions.size,0);
  assert.equal((await fetch(url+'/api/auth/me',{headers:{cookie}})).status,401);
 }finally{
  if(server)await new Promise(r=>server.close(r));
  delete globalThis.__chroniclesSecurityTestDb;
  for(const [k,v] of Object.entries(oldEnv)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
  await rm(root,{recursive:true,force:true});
 }
});

test('HTTP login rate limits return 429 after the allowed failures; successful requests do not consume failure budget',async()=>{
 const app=express();app.use(express.json());
 const ipKey=req=>ipKeyGenerator(req.ip);
 const ipLimit=rateLimit({windowMs:60000,limit:10,skipSuccessfulRequests:true,keyGenerator:ipKey,standardHeaders:true,legacyHeaders:false});
 const accountLimit=rateLimit({windowMs:60000,limit:15,skipSuccessfulRequests:true,keyGenerator:req=>loginAccountKey(req,ipKey(req)),standardHeaders:true,legacyHeaders:false});
 app.post('/login',ipLimit,accountLimit,(req,res)=>res.sendStatus(req.body.good===true?200:401));
 const server=await new Promise(r=>{const x=app.listen(0,'127.0.0.1',()=>r(x));});
 try{
  const url='http://127.0.0.1:'+server.address().port+'/login';
  const send=good=>fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({usuario:'SecurityFixture',good})});
  for(let i=0;i<3;i++){const r=await send(true);assert.equal(r.status,200);await r.text();}
  for(let i=0;i<10;i++){const r=await send(false);assert.equal(r.status,401);await r.text();}
  const blocked=await send(false);assert.equal(blocked.status,429);assert.ok(blocked.headers.get('retry-after'));await blocked.text();
 }finally{await new Promise(r=>server.close(r));}
});
