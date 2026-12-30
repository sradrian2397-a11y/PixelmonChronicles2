import {RewardPreview} from '../components/RewardPreview.jsx';
import {GameLanguageSwitch,GameName} from '../components/GameLanguage.jsx';
import '../styles/AdminDashboard.scss';
import React,{useEffect,useState} from 'react';
import {Link,useLocation} from 'react-router-dom';
import axios from 'axios';
import {FaArrowLeft,FaChevronLeft,FaChevronRight,FaHistory,FaStar,FaSyncAlt,FaGift,FaLock,FaCheck,FaTimes} from 'react-icons/fa';
import {ENV} from '../utils/env.js';
import ChroniclesModal from '../components/ChroniclesModal.jsx';
import '../styles/GachaHistory.scss';
import '../styles/GachaBatch.scss';
import '../styles/ChroniclesRewardsCart.scss';
import {chamberNames} from '../utils/gachaChamberNames.js';

const TYPES={all:'Todos',...chamberNames,weekly:'Gachapón Semanal'};
const RARITY={C:'Común',UC:'Poco común',R:'Raro',UR:'Ultra raro',M:'Mítica',S:'Pseudolegendario',SR:'Legendario / singular',SSR:'Variocolor'};
const LEGACY={C:'Común',UC:'Poco común',R:'Rara',UR:'Muy rara',M:'Mítica',SSR:'Shiny'};
const STATES={unclaimed:'Sin reclamar',rejected:'Rechazado',pending:'Pendiente',processing:'Entregando',completed:'Entregado',review:'En revisión'};
const dateFormat=new Intl.DateTimeFormat('es-ES',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Madrid'});
const dateText=value=>{const d=new Date(value);return Number.isNaN(d.getTime())?'Fecha no disponible':dateFormat.format(d);};
function spriteFallback(e){
 const img=e.currentTarget;
 if(img.src.endsWith('.webp')&&img.src.includes('/img/pokedex/'))img.src=img.src.replace(/\.webp$/,'.png');
 else if(!img.src.endsWith('/img/icono.png'))img.src='/img/icono.png';
 else img.style.visibility='hidden';
}
function RarityBadge({code,weekly,label,count}){
 return <span className={'gh-rarity gh-'+(RARITY[code]?code:'other')}>{label||(weekly?RARITY[code]:LEGACY[code])||'Sin clasificar'}{count!=null?' ×'+count:''}</span>;
}
function PrizeName({r}){
 return <><strong><GameName row={r} kind={r.type==='weekly'?'pokemon':'item'}/>{r.shiny&&<FaStar className="gh-shiny" title="Variocolor"/>}</strong>{r.level!=null&&<small>Nv. {r.level}</small>}{r.type!=='weekly'&&r.units>1&&<small>×{r.units}</small>}</>;
}
function PrizeState({r}){
 const decided=r.decision==='claimed',rejected=r.decision==='rejected',waiting=r.decision==='undecided';
 const state=decided?'claimed':rejected?'rejected':waiting?(r.locked?'locked':'unclaimed'):r.state;
 const label=decided?'Reclamado':rejected?'Rechazado':waiting?(r.locked?'Reservado':'Sin reclamar'):STATES[r.state]||'Pendiente';
 return <><span className={'gh-state gh-state-'+state}>{label}</span>
  {waiting&&r.locked?<small>Nivel {r.unlockLevel}{r.unlockWeek?' · Semana '+r.unlockWeek:''}</small>:!waiting&&!rejected&&<small>{decided?STATES[r.state]+' · ':''}{r.delivered} / {r.units}</small>}</>;
}
function PrizeRow({r}){
 const weekly=r.type==='weekly';
 return <tr>
  <td><div className="gh-row-prize"><img src={r.sprite||'/img/icono.png'} alt="" loading="lazy" decoding="async" onError={spriteFallback}/><div><PrizeName r={r}/></div></div></td>
  <td><RarityBadge code={r.rarity} weekly={weekly} label={RARITY[r.rarity]?null:r.rarityLabel}/>{r.guaranteed&&<small className="gh-guarantee">{r.bonus?'Garantía adicional':'Asegurado'}</small>}</td>
  <td>{TYPES[r.type]||'Gachapón'}{weekly&&<small>Semana {r.week}</small>}{r.testWeek&&<small>Prueba S{r.testWeek}</small>}</td>
  <td>{r.pullNumber!=null?'#'+r.pullNumber:'Individual'}{(weekly||r.pulls>1)&&<small>{r.pull}/{r.pulls} del lote</small>}</td>
  <td><time dateTime={r.createdAt}>{dateText(r.createdAt)}</time><small>#{r.batchId.slice(0,8)}</small></td>
  <td><PrizeState r={r}/></td>
 </tr>;
}
function RewardCard({r,checked,onCheck,onDecision}){
 const weekly=r.type==='weekly';
 return <article className={'gh-v10-tile gh-'+(RARITY[r.rarity]?r.rarity:'other')+(checked?' gh-v10-selected':'')}>
   <div className="gh-v10-top"><RarityBadge code={r.rarity} weekly={weekly} label={RARITY[r.rarity]?null:r.rarityLabel}/><input type="checkbox" aria-label={'Seleccionar '+r.name} checked={checked} onChange={e=>onCheck(r.id,e.target.checked)}/></div>
   <div className="gh-v10-art"><img className={weekly?'gh-v10-pixel':''} src={r.sprite||'/img/icono.png'} alt="" loading="lazy" decoding="async" onError={spriteFallback}/></div>
   <div className="gh-v10-name"><PrizeName r={r}/></div>
   <div className="gh-v10-meta"><span>{TYPES[r.type]||'Gachapón'}{r.pullNumber!=null?' · #'+r.pullNumber:''}</span>{r.guaranteed&&<span className="gh-guarantee">{r.bonus?'Garantía adicional':'Garantizado'}</span>}</div>
   <div className={'gh-v10-status'+(r.locked?' gh-v10-locked':'')}>{r.locked?<><FaLock aria-hidden="true"/><div><strong>Reservado · Nv. {r.unlockLevel}</strong><small>{r.unlockWeek?'Semana '+r.unlockWeek:'Pendiente de nivel semanal'}</small></div></>:<><FaCheck aria-hidden="true"/> Disponible</>}</div>
   <div className={'gh-v10-actions'+(r.claimOnly?' gh-v10-only-claim':'')}><button type="button" className="gh-button gh-claim" disabled={r.locked} onClick={()=>onDecision('claim',[r.id])}>{r.claimOnly?'Recoger':'Reclamar'}</button>{!r.claimOnly&&<button type="button" className="gh-button gh-reject" aria-label={'Rechazar '+r.name} title="Rechazar premio" onClick={()=>onDecision('reject',[r.id])}>Rechazar</button>}</div>
 </article>;
}
export default function GachaHistory({rewardsOnly=false}){
 const location=useLocation();
 const initialType=new URLSearchParams(location.search).get('type');
 const [type,setType]=useState(Object.hasOwn(TYPES,initialType)?initialType:'all'),[rarity,setRarity]=useState('all');
 const [cursors,setCursors]=useState([null]),[data,setData]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[refresh,setRefresh]=useState(0);
 const [selection,setSelection]=useState([]),[decision,setDecision]=useState(null),[saving,setSaving]=useState(false),[decisionError,setDecisionError]=useState(''),[feedback,setFeedback]=useState('');
 const cursor=cursors[cursors.length-1];
 function check(id,value){setSelection(v=>value?[...new Set([...v,id])]:v.filter(x=>x!==id));}
 function confirm(action,ids){setDecisionError('');setDecision({action,ids});}
 async function submitDecision(){
  if(!decision||saving)return;
  setSaving(true);setDecisionError('');
  try{
   const {data:result}=await axios.post(ENV.REACT_APP_BACKEND_URL+'/api/gacha/rewards/decision',{action:decision.action,lineIds:decision.ids},{withCredentials:true});
   setFeedback(result.count+' '+(result.count===1?'premio':'premios')+(decision.action==='claim'?' reclamado(s).':' rechazado(s).'));
   setDecision(null);setSelection([]);setCursors([null]);setRefresh(v=>v+1);
  }catch(e){setDecisionError(e.response?.data?.message||'No se pudo confirmar. Reintenta la misma decisión o actualiza el historial.');}
  finally{setSaving(false);}
 }
 useEffect(()=>{
  let active=true;const controller=new AbortController();
  setLoading(true);setError('');setData(null);setSelection([]);
  axios.get(ENV.REACT_APP_BACKEND_URL+'/api/gacha/history/page',{withCredentials:true,signal:controller.signal,params:{type,rarity,...(rewardsOnly?{claimable:'1'}:{}),...(cursor?{before:cursor}:{})}})
   .then(({data})=>{if(active)setData(data);})
   .catch(e=>{if(active)setError(e.response?.data?.message||'No se pudo cargar el historial.');})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;controller.abort();};
 },[type,rarity,cursor,refresh,rewardsOnly]);
 function changeType(value){setType(value);setRarity('all');setCursors([null]);}
 function changeRarity(value){setRarity(value);setCursors([null]);}
 const selectedAvailable=(data?.entries||[]).filter(r=>selection.includes(r.id)&&!r.locked).map(r=>r.id);
 const selectedRejectable=(data?.entries||[]).filter(r=>selection.includes(r.id)&&!r.claimOnly).map(r=>r.id);
 const choices=type==='weekly'?['C','UC','R','UR','S','SR','SSR']:type==='5'?['SSR']:type==='all'?Object.keys(RARITY):['C','UC','R','UR','M'];
 return <div className="gh-page chron-panel-history-scroll">
  <section className={"gh-shell"+(rewardsOnly?" gh-rewards-shell gh-v10-shell":"")}>
   <header className="gh-header">
    <div><Link className="gh-back" to="/"><FaArrowLeft aria-hidden="true"/> Volver al inicio</Link><h1>{rewardsOnly?<FaGift aria-hidden="true"/>:<FaHistory aria-hidden="true"/>} {rewardsOnly?"Mis recompensas":"Historial de gachapones"}</h1></div>
    <div className="gh-header-actions"><GameLanguageSwitch/><Link className="gh-button" to={rewardsOnly?'/gachapon/historial':'/gachapon/recompensas'}>{rewardsOnly?'Ver historial':'Reclamar recompensas'}</Link><button className="gh-button" type="button" onClick={()=>setRefresh(v=>v+1)} disabled={loading}><FaSyncAlt aria-hidden="true"/> Actualizar</button></div>
   </header>
   {rewardsOnly&&<div className="gh-inbox-summary"><div className="gh-summary-icon"><FaGift/></div><div><strong>{data?data.total:'—'}</strong><span>Premios pendientes{type!=='all'||rarity!=='all'?' con estos filtros':''}</span></div><p>Los Pokémon reservados se desbloquean al alcanzar su nivel semanal. Solo los Pokémon pueden rechazarse. Los objetos se conservan hasta recogerlos.</p></div>}
   {feedback&&<p className="gh-muted" role="status">{feedback}</p>}
   <div className="gh-filters">
    <label>Gachapón<select value={type} onChange={e=>changeType(e.target.value)}>{['all','1','2','3','4','5','weekly'].map(id=>[id,TYPES[id]]).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    <label>Rareza obtenida<select value={rarity} onChange={e=>changeRarity(e.target.value)}><option value="all">Todas</option>{choices.map(code=><option key={code} value={code}>{code} · {type==='all'&&code==='UR'?'Muy rara / Ultra raro':type==='all'&&code==='SSR'?'Shiny / Variocolor':type==='weekly'||type==='all'?RARITY[code]:LEGACY[code]}</option>)}</select></label>
    {(type!=='all'||rarity!=='all')&&<button className="gh-button" type="button" onClick={()=>{setType('all');setRarity('all');setCursors([null]);}}>Restablecer filtros</button>}
   </div>
   {rarity!=='all'&&<p className="gh-muted">Mostrando únicamente los premios de la rareza seleccionada.</p>}
   {rewardsOnly&&data?.entries?.length>0&&<div className="gh-selection"><label><input type="checkbox" checked={selection.length===data.entries.length} onChange={e=>setSelection(e.target.checked?data.entries.map(r=>r.id):[])}/> Seleccionar página</label><span>{selection.length} seleccionado(s){selection.length>selectedAvailable.length?' · '+selectedAvailable.length+' disponibles':''}</span><div className="gh-bulk-actions"><button type="button" className="gh-button gh-claim" disabled={!selectedAvailable.length} onClick={()=>confirm('claim',selectedAvailable)}><FaCheck/> Reclamar {selectedAvailable.length||'selección'}</button><button type="button" className="gh-button gh-reject" disabled={!selectedRejectable.length} onClick={()=>confirm('reject',selectedRejectable)}><FaTimes/> Rechazar selección</button></div></div>}
   {loading?<div className="gh-empty" role="status">Cargando {rewardsOnly?'recompensas':'historial'}…</div>:error?<div className="gh-empty" role="alert">{error} <button type="button" className="gh-button" onClick={()=>setRefresh(v=>v+1)}>Reintentar</button></div>:data?.entries?.length?
   rewardsOnly?<div className="gh-reward-grid gh-v10-grid">{data.entries.map(r=><RewardCard key={r.id} r={r} checked={selection.includes(r.id)} onCheck={check} onDecision={confirm}/>)}</div>:
   <div className="gh-table-wrap"><table className="gh-table"><thead><tr>{['Premio','Rareza','Gachapón','Tirada','Fecha','Estado'].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{data.entries.map(r=><PrizeRow key={r.id} r={r}/>)}</tbody></table></div>:
   <div className="gh-empty"><div className="gh-empty-icon">{rewardsOnly?<FaGift aria-hidden="true"/>:<FaHistory aria-hidden="true"/>}</div><h2>{rewardsOnly?'No tienes recompensas pendientes de decidir':type!=='all'||rarity!=='all'?'No hay tiradas con estos filtros':'Todavía no tienes tiradas registradas'}</h2><Link className="gh-button" to="/">Ir al gachapón</Link></div>}
   <nav className="gh-paging" aria-label="Paginación del historial"><button type="button" className="gh-button" disabled={loading||cursors.length===1} onClick={()=>setCursors(v=>v.slice(0,-1))}><FaChevronLeft aria-hidden="true"/> Anterior</button><span>Página {cursors.length}{data?' de '+Math.max(1,Math.ceil(data.total/20)):''}</span><button type="button" className="gh-button" disabled={loading||!data?.nextCursor} onClick={()=>setCursors(v=>[...v,data.nextCursor])}>Siguiente <FaChevronRight aria-hidden="true"/></button></nav>
   {decision&&<ChroniclesModal title={decision.action==='claim'?'Reclamar premios':'Rechazar premios'} busy={saving} onClose={()=>setDecision(null)} footer={<><button type="button" disabled={saving} onClick={()=>setDecision(null)}>Cancelar</button><button type="button" className={decision.action==='reject'?'btn-confirm-delete':'btn-confirm'} disabled={saving} onClick={submitDecision}>{saving?'Procesando…':'Confirmar'}</button></>}>
     <p>{decision.action==='claim'?'Se solicitará la entrega de':'Vas a rechazar'} {decision.ids.length} {decision.ids.length===1?'premio':'premios'}. {decision.action==='reject'?'No podrás deshacerlo desde tu cuenta. No se devolverán llaves ni medallones y las tiradas contarán igualmente.':'Los premios se enviarán a Minecraft cuando estés conectado y haya espacio disponible.'}</p><div className="chronicles-reward-list">{(data?.entries||[]).filter(r=>decision.ids.includes(r.id)).map(r=><RewardPreview key={r.id} image={r.sprite}><PrizeName r={r}/></RewardPreview>)}</div>{decisionError&&<p role="alert">{decisionError}</p>}
   </ChroniclesModal>}
  </section>
 </div>;
}
