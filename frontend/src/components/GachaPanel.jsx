import {GameLanguageSwitch} from './GameLanguage.jsx';
import '../styles/GachaMotion.scss';
import React,{useState,useEffect,useRef,useCallback} from 'react';
import axios from 'axios';
import {Link,useNavigate} from 'react-router-dom';
import ChroniclesModal from './ChroniclesModal.jsx';
import WeeklyGacha from './WeeklyGacha.jsx';
import KeyVaultStage,{vaultThemes} from './KeyVaultStage.jsx';
import {ENV} from '../utils/env.js';
import '../styles/GachaPanel.scss';
import '../styles/GachaSecure.scss';
import {FaKey,FaHistory,FaShoppingCart,FaLock,FaGift} from 'react-icons/fa';
import {chamberDescriptions} from '../utils/gachaChamberNames.js';
import '../styles/GachaChamberPreview.scss';

const url=ENV.REACT_APP_BACKEND_URL+'/api/gacha';
const credentials={withCredentials:true};
const emptyKeys={Key1:0,Key2:0,Key3:0,Key4:0,Key5:0,Key6:0};
function newId(){
 if(window.crypto.randomUUID)return window.crypto.randomUUID();
 const bytes=window.crypto.getRandomValues(new Uint8Array(16));
 bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const h=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
 return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
}

const previewRarities={
 Comun:{label:'Común',color:'#b8c5d5'},'Poco Comun':{label:'Poco común',color:'#83dca8'},
 Rara:{label:'Rara',color:'#70baff'},'Muy Rara':{label:'Muy rara',color:'#c1a0ff'},Mitica:{label:'Mítica',color:'#ffcb80'}
};
function ChamberPreview({theme,description,preview,error,balance,allowed,onRetry,onBuy,onRoll}){
 const [broken,setBroken]=useState(false);
 const ready=Boolean(preview&&allowed&&!error);
 return <div className="chamber-preview-content" style={{'--chamber-accent':theme.color,'--chamber-dark':theme.dark}}>
  <div className="chamber-preview-hero">
   <div className="chamber-preview-art">{broken?<FaKey aria-hidden="true"/>:<img src={'/img/shops/artwork/'+theme.file} alt="" onError={()=>setBroken(true)}/>}</div>
   <div className="chamber-preview-intro"><strong>{balance} {Number(balance)===1?'llave disponible':'llaves disponibles'}</strong>
    <p>{description}</p>
    {preview&&<small>{preview.test?'Prueba de administrador · ':''}Semana {preview.week} · {preview.prizeCount} premios disponibles</small>}
   </div>
  </div>
  <section className="chamber-preview-rates" aria-label="Probabilidades por rareza">
   <h4>Probabilidades de esta semana</h4>
   {error?<div className="chamber-preview-error" role="alert">{error} <button type="button" onClick={onRetry}>Reintentar</button></div>:!preview?<p role="status">Consultando el catálogo…</p>:
    <>{preview.rarities.map(r=>{
     const rarity=previewRarities[r.rarity]||{label:r.rarity,color:'var(--chamber-accent)'},percent=r.basisPoints/100;
     return <div className="chamber-preview-rate" key={r.rarity} style={{'--rate-color':rarity.color}}>
      <div className="chamber-preview-rate-label"><strong>{rarity.label}</strong><small>{r.count} {r.count===1?'premio':'premios'}</small><b>{percent.toLocaleString('es-ES',{maximumFractionDigits:2})}%</b></div>
      <div className="chamber-preview-track" aria-hidden="true"><div style={{width:percent+'%'}}/></div>
     </div>;
    })}<p>Por tirada se elige una rareza y después un premio de esa rareza según su peso. El catálogo evoluciona con la temporada.</p></>}
  </section>
  <div className="chamber-preview-actions">
   {Number(balance)<1?<button className="btn-confirm" type="button" onClick={onBuy}><FaShoppingCart/> Comprar llaves</button>:<>
   <button className="btn-confirm" type="button" disabled={!ready} onClick={()=>onRoll(1)}>Abrir ×1 <small>1 llave</small></button>
   <button className="btn-confirm" type="button" disabled={!ready||Number(balance)<10} onClick={()=>onRoll(10)}>Abrir ×10 <small>{Number(balance)<10?<><FaLock/> Necesitas 10 llaves</>:'10 llaves'}</small></button>
   </>}
  </div>
 </div>;
}

export default function GachaPanel(){
 const [keys,setKeys]=useState(emptyKeys),[owner,setOwner]=useState(null),[pending,setPending]=useState(null),[busy,setBusy]=useState(false),[result,setResult]=useState(null),[notice,setNotice]=useState(''),[balanceKnown,setBalanceKnown]=useState(true);
 const [selected,setSelected]=useState(null);
 const [preview,setPreview]=useState(null),[previewError,setPreviewError]=useState(''),[previewRevision,setPreviewRevision]=useState(0);
 const [defaultInteractive,setDefaultInteractive]=useState(true),[testWeek,setTestWeek]=useState(0);
 const [openingMode,setOpeningMode]=useState(()=>{try{const v=localStorage.getItem('chronicles.gacha.opening');return ['manual','auto'].includes(v)?v:null;}catch{return null;}});
 const interactive=openingMode===null?defaultInteractive:openingMode==='manual';
 function changeOpening(value){setOpeningMode(value);try{localStorage.setItem('chronicles.gacha.opening',value);}catch{}}
 const [motion,setMotion]=useState(()=>{try{return localStorage.getItem('chronicles.keys.motion')!=='off'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches;}catch{return false;}});
 const lock=useRef(false),mounted=useRef(false),requestVersion=useRef(0);
 const navigate=useNavigate();
 const loadKeys=useCallback(async()=>{
  const version=++requestVersion.current;
  const res=await axios.get(url+'/keys',credentials);
  if(mounted.current&&version===requestVersion.current){setKeys(res.data);setBalanceKnown(true);}
  return res.data;
 },[]);
 useEffect(()=>{
  mounted.current=true;let active=true;
  axios.get(url+'/settings',credentials).then(r=>{if(active)setDefaultInteractive(r.data.interactiveAnimation!==false);}).catch(()=>{});
  const version=++requestVersion.current;
  axios.get(url+'/keys',credentials).then(r=>{
   if(!active)return;
   if(version===requestVersion.current)setKeys(r.data);
   setOwner(r.data.owner);
   try{const p=JSON.parse(sessionStorage.getItem('chronicles.gacha.pending.'+r.data.owner)||'null');if(p?.requestId&&[1,2,3,4,5].includes(p.keyType))setPending(p);}catch{}
  }).catch(()=>{if(active)setNotice('No se pudo cargar el gachapón. Recarga la página.');});
  const focus=()=>{if(!document.hidden&&!lock.current)loadKeys().catch(()=>{});};
  const timer=setInterval(focus,30000);
  window.addEventListener('focus',focus);
  return()=>{active=false;mounted.current=false;clearInterval(timer);window.removeEventListener('focus',focus);};
 },[loadKeys]);
 const effectiveTestWeek=keys.canTest?testWeek:0;
 useEffect(()=>{
  if(selected==null)return;
  const controller=new AbortController();let active=true;
  setPreview(null);setPreviewError('');
  axios.get(url+'/chambers/'+selected+'/preview',{...credentials,signal:controller.signal,params:effectiveTestWeek?{testWeek:effectiveTestWeek}:{}})
   .then(({data})=>{if(active)setPreview(data);})
   .catch(e=>{if(active)setPreviewError(e.response?.data?.message||'No se pudieron consultar las probabilidades.');});
  return()=>{active=false;controller.abort();};
 },[selected,effectiveTestWeek,keys.progressionWeek,previewRevision]);
 function changeMotion(value){setMotion(value);try{localStorage.setItem('chronicles.keys.motion',value?'on':'off');}catch{}}
 const chamberOpen=k=>k===5?keys.seasonActive:Boolean(keys.chambers?.[k]?.published&&(keys.canTest&&testWeek?testWeek:keys.seasonActive?keys.progressionWeek:0)>=keys.chambers[k].week);
 function buyKeys(){setResult(null);setSelected(null);navigate('/tiendas/server');}
 function selectChamber(k){
  if(pending||k===5){roll(k);return;}
  setPreview(null);setPreviewError('');setSelected(k);
 }
 async function collect(rewards){
  await axios.post(url+'/rewards/decision',{action:'claim',lineIds:rewards.map(r=>String(r.lineId))},credentials);
 }
 async function roll(keyType,count=1){
  if(lock.current||!owner||(pending&&pending.keyType!==keyType))return;
  if(!pending&&!chamberOpen(keyType))return;
  if(!pending&&Number(keys['Key'+keyType])<=0){buyKeys();return;}
  if(!pending&&(!balanceKnown||Number(keys['Key'+keyType])<count))return;
  setSelected(null);
  let request;
  const storage='chronicles.gacha.pending.'+owner;
  try{request=pending||{keyType,count,requestId:newId(),...(keys.canTest&&testWeek&&keyType!==5?{testWeek}:{})};sessionStorage.setItem(storage,JSON.stringify(request));}
  catch{setNotice('No se pudo guardar una solicitud segura. No se ha iniciado la tirada.');return;}
  lock.current=true;setBusy(true);setPending(request);setNotice('');setResult(null);
  // Prevent a balance request started before the debit from overwriting the result.
  ++requestVersion.current;
  try{
   const setting=interactive;
   const r=await axios.post(url+'/roll',request,credentials);
   if(!mounted.current)return;
   try{sessionStorage.removeItem(storage);}catch{}
   setPending(null);setBalanceKnown(false);setResult({...r.data,keyType:request.keyType,interactive:setting});
   loadKeys().catch(()=>{});
  }catch(e){
   if(!mounted.current)return;
   const status=e.response?.status,uncertain=!status||status>=500||status===429||status===401||e.response?.data?.retryable;
   if(!uncertain){try{sessionStorage.removeItem(storage);}catch{}setPending(null);}
   setNotice((e.response?.data?.message||'No se pudo confirmar la tirada.')+(uncertain?' Recupera la misma solicitud para evitar gastar otra llave.':''));
   if(status!==429)loadKeys().catch(()=>{});
  }finally{lock.current=false;if(mounted.current)setBusy(false);}
 }
 return <div className="gacha-widget">
  <div className="gacha-header mb-4"><h3 className="gacha-title">Gachapones</h3><p className="gacha-subtitle">Elige una cámara</p></div><div className="game-language-reward-control"><GameLanguageSwitch/></div>
  {keys.canTest&&<div className="gacha-motion-option"><label>Prueba de administrador · <select disabled={busy||Boolean(pending)} value={testWeek} onChange={e=>setTestWeek(Number(e.target.value))}><option value={0}>Desactivada</option>{[1,2,3,4,5,6].map(w=><option key={w} value={w}>Semana {w}</option>)}</select></label><p>Consume llaves reales y entrega premios reales a tu cuenta. No cambia la temporada.</p></div>}
  <div className="gacha-buttons">
   {[1,2,3,4,'weekly',...(Number(keys.Key5)>0||pending?.keyType===5?[5]:[])].map(k=>k==='weekly'
    ?<WeeklyGacha key="weekly" owner={owner} interactive={interactive} motion={motion} keysCount={keys.Key6} progress={keys.weeklyProgress} guarantee={keys.weeklyGuarantee} onChanged={loadKeys} disabled={busy||Boolean(pending)||!owner}/>
    :<button key={k} className={'gacha-btn key-'+k} onClick={()=>selectChamber(k)} disabled={busy||!owner||(!balanceKnown&&!pending)||Boolean(pending&&pending.keyType!==k)||(!pending&&!chamberOpen(k))}>
     <div className="btn-icon"><img src={'/img/shops/artwork/'+vaultThemes[k].file} alt="" onError={e=>{e.currentTarget.style.display='none';}}/><FaKey className="gacha-key-fallback"/></div>
     <div className="btn-text"><span>{k===5?vaultThemes[k].name:vaultThemes[k].name.split(' - ')[0]}</span>{k!==5&&<span className="chamber-subtitle">{vaultThemes[k].name.split(' - ')[1]}</span>}{pending?.keyType===k?<small>Recuperar tirada</small>:!chamberOpen(k)?<small>{keys.chambers?.[k]?.published?'Bloqueado · S'+keys.chambers[k].week:'No disponible'}</small>:Number(keys['Key'+k])>0?<small>{keys['Key'+k]} llaves</small>:<small style={{color:'#f56565'}}>Comprar llave</small>}</div>
    </button>)}
  </div>
  {pending&&!busy&&<button type="button" className="gacha-retry" onClick={()=>roll(pending.keyType)}>Recuperar tirada pendiente</button>}
  {!balanceKnown&&!result&&!busy&&<button type="button" className="gacha-retry" onClick={()=>loadKeys().catch(()=>setNotice('No se pudieron consultar tus llaves.'))}>Actualizar llaves</button>}
  <div className="gacha-preferences"><div className="gacha-opening-mode" role="group" aria-label="Modo de apertura"><span>Apertura:</span><button type="button" aria-pressed={interactive} onClick={()=>changeOpening('manual')}>Manual</button><button type="button" aria-pressed={!interactive} onClick={()=>changeOpening('auto')}>Automática</button></div><label className="gacha-motion-label"><input type="checkbox" checked={motion} onChange={e=>changeMotion(e.target.checked)}/> Animaciones</label></div>
  <div className="home-gacha-actions"><Link className="gacha-history-link" to="/gachapon/historial" onClick={e=>{if(lock.current)e.preventDefault();}} aria-disabled={busy}><FaHistory aria-hidden="true"/> Historial de gachapones</Link>
  <Link className="gacha-history-link home-rewards-link" to="/gachapon/recompensas" onClick={e=>{if(lock.current)e.preventDefault();}} aria-disabled={busy}><FaGift aria-hidden="true"/> Mis recompensas</Link></div>
  {selected!=null&&!busy&&<ChroniclesModal title={vaultThemes[selected].name} size="normal" className="gacha-chamber-preview" onClose={()=>setSelected(null)}>
   <ChamberPreview key={selected} theme={vaultThemes[selected]} description={chamberDescriptions[selected]} preview={preview?.keyType===selected?preview:null} error={previewError} balance={keys['Key'+selected]} allowed={chamberOpen(selected)&&balanceKnown} onRetry={()=>setPreviewRevision(v=>v+1)} onBuy={buyKeys} onRoll={count=>roll(selected,count)}/>
  </ChroniclesModal>}
  {busy&&<ChroniclesModal title="Preparando el gachapón" size="small" busy={true} onClose={()=>{}}><p role="status">Confirmando la tirada…</p></ChroniclesModal>}
  {result&&!busy&&<ChroniclesModal title={vaultThemes[result.keyType]?.name||'Gachapón'} size="wide" className="key-vault-fullscreen" onClose={()=>setResult(null)}>
   <KeyVaultStage key={result.id} result={result} animate={motion} interactive={result.interactive} balanceKnown={balanceKnown} balance={keys['Key'+result.keyType]} onRefresh={()=>loadKeys().catch(()=>{})} onRoll={count=>roll(result.keyType,count)} onClaim={collect} onBuy={buyKeys} onClose={()=>setResult(null)}/>
  </ChroniclesModal>}
  {notice&&<ChroniclesModal title="Gachapón" size="small" onClose={()=>setNotice('')} footer={<button className="btn-confirm" type="button" onClick={()=>setNotice('')}>Aceptar</button>}><p role="alert">{notice}</p></ChroniclesModal>}
 </div>;
}
