import '../styles/GachaMotion.scss';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import axios from 'axios';
import {Link,useNavigate} from 'react-router-dom';
import {FaGem, FaMoon, FaStar, FaHistory, FaLock, FaShoppingCart,FaMeteor,FaRegStar,FaSun} from 'react-icons/fa';
import ChroniclesModal from './ChroniclesModal.jsx';
import WeeklyInvocationStage from './WeeklyInvocationStage.jsx';
import {ENV} from '../utils/env.js';
import '../styles/WeeklyGacha.scss';
import '../styles/GachaBatch.scss';

const url=ENV.REACT_APP_BACKEND_URL+'/api/gacha/weekly';
const credentials={withCredentials:true};
const artwork='/img/shops/artwork/chronicles_medallion_weekly.webp';
const labels={C:'Común',UC:'Poco común',R:'Raro',UR:'Ultra raro',S:'Pseudolegendario',SR:'Legendario / singular',SSR:'Variocolor'};
const orbits=[
 {id:'I',name:'Umbral',codes:['C','UC'],desc:'Comunes y poco comunes',Icon:FaMoon,color:'#b3c1d5'},
 {id:'II',name:'Ascensión',codes:['R','UR'],desc:'Raros y ultra raros',Icon:FaSun,color:'#77d5af'},
 {id:'III',name:'Eclipse',codes:['S'],desc:'Pseudolegendarios',Icon:FaMeteor,color:'#b995fc'},
 {id:'IV',name:'Trascendencia',codes:['SR','SSR'],desc:'Legendarios / singulares y variocolores',Icon:FaRegStar,color:'#f9cf81'}
];
const orbitOf=rarity=>orbits.find(o=>o.codes.includes(rarity))||orbits[0];
function OrbitGuide({rates}){
 return <div className="weekly-orbit-guide">{orbits.map(o=>{
  const rows=rates.filter(r=>o.codes.includes(r.rarity)),prob=rows.reduce((n,r)=>n+(r.available&&r.totalWeight>0?100*r.weight/r.totalWeight:0),0);
  return <div className="weekly-orbit-tile" key={o.id} style={{'--orbit-color':o.color}}><o.Icon aria-hidden="true"/><div><strong>Órbita {o.id} · {o.name}</strong><small>{o.desc}</small></div><b>{prob.toLocaleString('es-ES',{maximumFractionDigits:2})}%</b></div>;
 })}</div>;
}
const states={unclaimed:'Sin reclamar',rejected:'Rechazado',pending:'Pendiente',processing:'Entregando',completed:'Entregado',review:'En revisión'};
function newId(){
 if(window.crypto.randomUUID)return window.crypto.randomUUID();
 const bytes=window.crypto.getRandomValues(new Uint8Array(16));
 bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const h=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
 return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
}
function spriteError(e){
 const img=e.currentTarget;
 if(img.src.endsWith('.webp'))img.src=img.src.replace(/\.webp$/,'.png');
 else img.style.visibility='hidden';
}
function Reward({reward,visible,index,animated}){
 const orbit=orbitOf(reward.rarity);
 return visible?<article style={{'--orbit-color':orbit.color}} className={'weekly-reward weekly-orbit-card orbit-'+orbit.id+' weekly-'+reward.rarity+(animated?' weekly-card-arrival':'')}>
   <div className="weekly-card-top"><strong className="weekly-rarity">{reward.rarity}{reward.shiny&&<FaStar/>}</strong><span>#{index+1}</span></div>
   <div className="weekly-orbit-label"><orbit.Icon aria-hidden="true"/> {orbit.id} · {orbit.name}</div>
   <div className="weekly-card-art">{reward.sprite?<img src={reward.sprite} alt="" decoding="async" onError={spriteError}/>:<FaGem className="weekly-placeholder"/>}</div>
   <strong className="weekly-card-name">{reward.name}</strong><small>{labels[reward.rarity]} · Nv. {reward.level}</small>
   {reward.locked&&<span className="weekly-card-lock"><FaLock/> Nivel {reward.unlockLevel} requerido</span>}
   {reward.guaranteed&&<small className="weekly-card-guarantee">{reward.bonus?'Garantía adicional':'Garantizado'}</small>}
   {reward.deliveryState&&<small>{states[reward.deliveryState]||'Pendiente'}</small>}
 </article>:<div className="weekly-reward weekly-concealed" aria-label={'Premio '+(index+1)+' por revelar'}><span className="weekly-card-number">#{index+1}</span><FaMoon/><span>Por revelar</span></div>;
}
function WeeklyResult({result,animate,interactive,onBack,onRoll,onBuy,balance,enabled,busy}){
 const all=result.rewards;
 const [count,setCount]=useState(0),[skipped,setSkipped]=useState(!animate);
 const done=count>=all.length;
 useEffect(()=>{
  if(interactive||done)return;
  const previous=all[count-1],delay=count===0?300:previous&&['S','SR','SSR'].includes(previous.rarity)?1200:800;
  const timer=setTimeout(()=>setCount(n=>Math.min(n+1,all.length)),animate&&!skipped?delay:0);
  return()=>clearTimeout(timer);
 },[all,animate,interactive,count,done,skipped]);
 function revealOne(){setCount(n=>Math.min(all.length,n+1));}
 function revealAll(){setSkipped(true);setCount(all.length);}
 return <section className="weekly-result weekly-result-full weekly-cinematic-results">
  <div className="weekly-result-title">
   <div><h4>{all.length} {all.length===1?'Pokémon obtenido':'Pokémon obtenidos'}</h4><small>{result.count} {result.count===1?'tirada':'tiradas'} · Semana {result.week}</small></div>
   {!done?(<div className="gacha-reveal-controls">{interactive&&<button type="button" className="weekly-reveal-next" onClick={revealOne}>{all.length===1?'Revelar premio':'Revelar siguiente premio'}</button>}{all.length>1&&<button type="button" onClick={revealAll}>Revelar todos</button>}</div>):<span className="weekly-finished"><FaStar/> Invocación completada</span>}
  </div>
  <div className="weekly-reveal-progress"><span role="status">{count} de {all.length} revelados</span><progress max={all.length} value={count} aria-label="Progreso de revelación"/></div>
  {count>0&&<div className="weekly-orbit-totals" aria-label="Órbitas obtenidas">{orbits.map(o=>{const n=all.slice(0,count).filter(r=>o.codes.includes(r.rarity)).length;return <span key={o.id} style={{'--orbit-color':o.color}} className={n?'has-reward':''}><o.Icon/> {o.name} · {n}</span>;})}</div>}
  <div className="weekly-cards" style={{'--card-columns':Math.min(5,all.length)}}>{all.map((r,i)=><Reward key={i} index={i} reward={r} visible={i<count} animated={animate&&!skipped}/>)}</div>
  {done&&<><p className="weekly-note">Premios registrados. Reclámalos o recházalos desde Recompensas.</p>
   <div className="weekly-repeat"><span>{balance} {Number(balance)===1?'medallón disponible':'medallones disponibles'}</span><div>
    {Number(balance)<1?<button type="button" disabled={busy} onClick={onBuy}><FaShoppingCart/> Comprar medallones</button>:<>
     <button type="button" disabled={busy||!enabled} onClick={()=>onRoll(1)}><FaMoon/> Tirar 1 vez <small>×1</small></button>
     <button type="button" disabled={busy||!enabled||Number(balance)<10} onClick={()=>onRoll(10)}><FaGem/> Tirar 10 veces <small>×10</small></button>
    </>}
   </div></div>
   <div className="weekly-result-actions"><button type="button" onClick={onBack}>Volver al gachapón</button><Link to="/gachapon/recompensas?type=weekly" className="weekly-history-link">Ir a recompensas</Link><Link to="/gachapon/historial?type=weekly" className="weekly-history-link">Ver historial</Link></div></>}
 </section>;
}
export default function WeeklyGacha({owner,keysCount,progress,guarantee=80,onChanged,disabled,interactive=true,motion=true}){
 const navigate=useNavigate();
 const [open,setOpen]=useState(false),[data,setData]=useState(null),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [pending,setPending]=useState(null),[result,setResult]=useState(null),[skipReveal,setSkipReveal]=useState(false),[stageDone,setStageDone]=useState(false);
 const lock=useRef(false),mounted=useRef(false),statusVersion=useRef(0);
 const storage='chronicles.weekly.pending.'+owner;
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  ++statusVersion.current;setPending(null);setResult(null);setData(null);setOpen(false);
  if(!owner)return;
  try{const p=JSON.parse(sessionStorage.getItem('chronicles.weekly.pending.'+owner)||'null');if(p?.requestId&&[1,10].includes(p.count))setPending(p);}catch{}
 },[owner]);
 const refresh=useCallback(async(quiet=false)=>{
  const version=++statusVersion.current;
  try{const r=await axios.get(url,credentials);if(mounted.current&&version===statusVersion.current&&String(r.data.owner)===String(owner))setData(r.data);}
  catch{if(!quiet&&mounted.current&&version===statusVersion.current)setNotice('No se pudo cargar el gachapón. Vuelve a intentarlo.');}
 },[owner]);
 useEffect(()=>{
  if(!open||!owner)return undefined;
  const check=()=>{if(!lock.current&&document.visibilityState==='visible')refresh(true);};
  const timer=setInterval(check,60000);
  window.addEventListener('focus',check);document.addEventListener('visibilitychange',check);
  return()=>{clearInterval(timer);window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check);};
 },[open,owner,refresh]);
 function show(){setResult(null);setOpen(true);setNotice('');refresh();}
 function buyMedallions(){if(lock.current||pending)return;setResult(null);setStageDone(false);setOpen(false);navigate('/tiendas/server');}
 async function roll(count){
  if(lock.current||!owner||(!pending&&(!data?.enabled||Number(data.keys)<count)))return;
  let request;
  try{request=pending||{requestId:newId(),count};sessionStorage.setItem(storage,JSON.stringify(request));}
  catch{setNotice('No se puede guardar una solicitud segura. No se ha iniciado la tirada.');return;}
  ++statusVersion.current;setPending(request);lock.current=true;setBusy(true);setNotice('');setResult(null);
  try{
   const setting=interactive;
   const r=await axios.post(url+'/roll',request,credentials);
   if(!mounted.current)return;
   try{sessionStorage.removeItem(storage);}catch{}
   setPending(null);setStageDone(!motion&&!setting);setSkipReveal(!motion);setResult({...r.data,interactive:setting});
   setData(d=>d?{...d,week:r.data.week??d.week,progressionWeek:r.data.progressionWeek??d.progressionWeek,maxLevel:r.data.maxLevel??d.maxLevel,nextMaxLevel:r.data.nextMaxLevel??d.nextMaxLevel,keys:r.data.keys,rates:r.data.rates,total:r.data.total}:d);
   if(r.data.replayed)refresh();Promise.resolve(onChanged()).catch(()=>{});
  }catch(e){
   if(!mounted.current)return;
   const status=e.response?.status,uncertain=!status||status>=500||status===429||status===401||e.response?.data?.retryable;
   if(!uncertain){try{sessionStorage.removeItem(storage);}catch{}setPending(null);}
   setNotice((e.response?.data?.message||'No se pudo confirmar la tirada.')+(uncertain?' Recupera la misma solicitud para evitar gastar otro medallón.':''));
   if(status!==429)refresh();
  }finally{lock.current=false;if(mounted.current)setBusy(false);}
 }
 const pity=data?.rates?.find(r=>r.rarity==='SSR');
 const shownProgress=open?(pity?.progress??progress):progress;
 const shownLimit=guarantee??pity?.guarantee??80;
 return <>
  <button type="button" className="gacha-btn weekly-entry" onClick={show} disabled={disabled}>
   <div className="btn-icon"><img src={artwork} alt="" onError={e=>{e.currentTarget.style.display='none';}}/><FaMoon className="gacha-key-fallback"/></div>
   <div className="btn-text"><span>Órbita Onírica</span><small>{pending?'Recuperar invocación':Number(keysCount)>0?'Tienes '+keysCount+(Number(keysCount)===1?' medallón':' medallones'):'0 medallones · Ver órbitas'}</small></div>
   <div className="weekly-entry-progress"><span>Garantía SSR</span><strong>{shownProgress==null?'—':shownProgress}/{shownLimit}</strong><progress aria-label="Progreso de garantía SSR" max={shownLimit} value={shownProgress??0}/></div>
  </button>
  {open&&<ChroniclesModal title="Órbita Onírica" size="wide" className={"weekly-modal"+(result?" weekly-fullscreen":"")} busy={busy} onClose={()=>{setResult(null);setOpen(false);}}
   footer={result?null:<button type="button" onClick={()=>setOpen(false)} disabled={busy}>Cerrar</button>}>
    {result ? (!stageDone?<WeeklyInvocationStage key={result.id} count={result.count} interactive={result.interactive} animate={motion} onFinish={skip=>{setSkipReveal(Boolean(skip));setStageDone(true);}}/>:
      <WeeklyResult key={result.id} result={result} animate={motion&&!skipReveal} interactive={result.interactive} onRoll={roll} onBuy={buyMedallions} balance={data?.keys??result.keys} enabled={Boolean(data?.enabled)} busy={busy} onBack={()=>{setResult(null);setStageDone(false);}}/>):<>
    {!data&&!notice&&<p>Cargando invocaciones…</p>}
    {data&&<>
     <div className="weekly-banner"><img src={artwork} alt=""/><div><h4>Órbita Onírica · {data.week?'Semana '+data.week:'Temporada finalizada'}{data.demo&&data.week?' · Demo':''}</h4><small>{data.keys} medallones disponibles · {data.total} tiradas</small></div></div>
     <p className="weekly-note">Primero se sortea la rareza y después un Pokémon según el nivel de temporada (priorizando los tipos desbloqueados; si una rareza se queda vacía, se usan otros tipos solo en la Órbita): 60% de la semana actual, 30% de la anterior y 10% de la siguiente si existen los tres grupos. Si hay menos de cinco especies utilizables de la semana actual/anterior, se recupera una reserva de semanas anteriores (30% si además hay opciones actuales o anteriores, hasta 100% si no las hay). El grupo adelantado solo puede superar el 10% si no existe ninguno utilizable. Límite actual: nivel {data.maxLevel??"—"}; máximo de premio: nivel {data.nextMaxLevel??"—"}. Los Pokémon de nivel superior quedan reservados hasta su nivel permitido. Cada tirada cuesta un Medallón Onírico ({data.price==null?'precio no disponible':Number(data.price).toLocaleString('es-ES')+' PC'} en la tienda Chronicles).</p>
     {notice&&<p role="alert" className="weekly-error">{notice}</p>}
     {!data.enabled&&!pending&&<p className="weekly-note">Invocaciones no disponibles actualmente.</p>}
     <OrbitGuide rates={data.rates}/>
     <p className="weekly-note">Las órbitas indican la categoría que te ha tocado. Una única invocación, un medallón por tirada. Porcentajes base sin garantías.</p>
     <div className="weekly-actions">
      {pending?<button type="button" onClick={()=>roll(pending.count)} disabled={busy}>Recuperar {pending.count} tirada(s)</button>:Number(data.keys)<1?<button type="button" className="weekly-buy" disabled={busy} onClick={buyMedallions}><FaShoppingCart/> Comprar medallones</button>:<>
       <button type="button" disabled={busy||!data.enabled||Number(data.keys)<1} onClick={()=>roll(1)}>Tirar ×1 · 1 medallón</button>
       <button type="button" disabled={busy||!data.enabled||Number(data.keys)<10} onClick={()=>roll(10)}>Tirar ×10 · 10 medallones</button>
      </>}
     </div>
     <p className="weekly-note">Apertura {interactive?'manual':'automática'} · Animaciones {motion?'activadas':'desactivadas'}. Puedes cambiarlo desde Gachapones.</p>
     {busy&&<p role="status">Confirmando invocación…</p>}
     <details className="weekly-details"><summary>Probabilidades y garantías</summary>
      <p className="weekly-note">Cada rareza tiene su propio contador. Un SSR aleatorio no reinicia tu garantía de 80 tiradas; solo el SSR asegurado la reinicia. Si coinciden garantías, recibes los premios adicionales. Todas las tiradas consumidas cuentan aunque una rareza esté cerrada. Al llegar al límite, queda preparada y se activa en la siguiente tirada con esa rareza disponible.</p>
      {data.rates.map(r=><div key={r.rarity} className={'weekly-rate weekly-'+r.rarity}>
       <strong>{r.rarity} · {labels[r.rarity]}</strong><span>{r.available?(100*r.weight/r.totalWeight).toLocaleString('es-ES',{maximumFractionDigits:2})+'%':'No disponible'}</span>
       {r.available&&r.rotation&&<small className="weekly-rotation">{Object.entries(r.rotation).filter(([,v])=>v.percent>0).map(([k,v])=>({current:"Actual",previous:"Anterior",older:"Reserva anterior",next:"Siguiente"}[k]+": "+v.percent.toLocaleString("es-ES",{maximumFractionDigits:2})+"%")).join(" · ")}</small>}
       {r.guarantee&&<><progress max={r.guarantee} value={r.progress}/><small>{r.progress}/{r.guarantee}{!r.available?(r.progress>=r.guarantee?' · Preparada, pendiente de desbloqueo':' · Acumulando, rareza cerrada'):r.progress>=r.guarantee?' · Preparada':''}</small></>}
      </div>)}
      <small>Probabilidades base de las tiradas no garantizadas. Los variocolores sortean primero la rareza base con sus pesos y después la rotación; no garantizan una especie legendaria.</small>
     </details>
     <div className="weekly-footer-actions">
      <Link to="/gachapon/historial?type=weekly" className="weekly-history-link" onClick={e=>{if(busy)e.preventDefault();}} aria-disabled={busy}><FaHistory aria-hidden="true"/> Ver historial</Link>
      <button type="button" onClick={refresh} disabled={busy}>Actualizar medallones</button>
     </div>
    </>}
    {!data&&notice&&<><p role="alert">{notice}</p><button onClick={refresh} type="button">Reintentar</button></>}
    </>}
  </ChroniclesModal>}
 </>;
}
