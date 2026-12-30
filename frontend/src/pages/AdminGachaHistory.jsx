import '../styles/AdminDashboard.scss';
import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import axios from 'axios';
import {FaHistory,FaArrowLeft,FaCheck,FaUndo,FaSearch,FaLock} from 'react-icons/fa';
import ChroniclesModal from '../components/ChroniclesModal.jsx';
import {ENV} from '../utils/env.js';
import '../styles/AdminChronicles.scss';
const API=ENV.REACT_APP_BACKEND_URL+'/api/gacha/admin';
const options={all:'Todos',1:'Poké Ball',2:'Super Ball',3:'Ultra Ball',4:'Master Ball',5:'Shiny',weekly:'Semanal'};
const rarity={all:'Todas',C:'Común',UC:'Poco común',R:'Raro',UR:'Ultra raro',M:'Mítica',S:'Pseudolegendario',SR:'Legendario / singular',SSR:'Variocolor'};
const status=r=>r.decision==='rejected'?'Rechazado':r.decision==='claimed'?'Reclamado':r.decision==='undecided'?r.locked?'Reservado':'Sin reclamar':r.state==='completed'?'Entregado':r.state==='processing'?'Entregando':r.state==='review'?'En revisión':'Pendiente';
const safe=r=>r.claimRequired&&r.delivered===0&&['rejected','unclaimed','pending'].includes(r.state)&&r.decision!=='claimed';
const apiError=e=>e.response?.data?.message||'No se pudo completar la solicitud.';
export default function AdminGachaHistory(){
 const [search,setSearch]=useState(''),[users,setUsers]=useState([]),[user,setUser]=useState(''),[type,setType]=useState('all'),[rare,setRare]=useState('all'),[cursors,setCursors]=useState([null]),[data,setData]=useState(null),[loading,setLoading]=useState(false),[revision,setRevision]=useState(0),[error,setError]=useState(''),[userError,setUserError]=useState(''),[modal,setModal]=useState(null),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[modalError,setModalError]=useState(''),[feedback,setFeedback]=useState('');
 const [selectedPlayer,setSelectedPlayer]=useState(null);
 const cursor=cursors[cursors.length-1];
 useEffect(()=>{const c=new AbortController();let active=true;const timer=setTimeout(()=>{setUserError('');axios.get(API+'/users',{withCredentials:true,signal:c.signal,params:{q:search}}).then(r=>{if(active)setUsers(r.data);}).catch(e=>{if(active)setUserError(apiError(e));});},250);return()=>{active=false;clearTimeout(timer);c.abort();};},[search]);
 useEffect(()=>{if(!user){setData(null);setLoading(false);return;}let active=true;const c=new AbortController();setLoading(true);setError('');setData(null);
  axios.get(API+'/history',{withCredentials:true,signal:c.signal,params:{userId:user,type,rarity:rare,...(cursor?{before:cursor}:{})}}).then(r=>{if(active)setData(r.data);}).catch(e=>{if(active)setError(apiError(e));}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;c.abort();};
 },[user,type,rare,cursor,revision]);
 function selectUser(v){setSelectedPlayer(users.find(u=>String(u.id)===v)||null);setUser(v);setCursors([null]);setFeedback('');}
 function edit(r,action){
  const player=selectedPlayer||users.find(u=>String(u.id)===user);
  const recipient=player?(player.username+(player.minecraftuser&&player.minecraftuser!==player.username?' · Minecraft: '+player.minecraftuser:'')):'Usuario #'+user;
  setReason('');setModalError('');setModal({r,action,user,recipient});
 }
 async function submit(e){e.preventDefault();if(busy||!modal)return;setBusy(true);setModalError('');
  try{await axios.post(API+'/rewards/decision',{userId:modal.user,lineId:modal.r.id,action:modal.action,reason},{withCredentials:true});setFeedback(modal.action==='restore'?'Premio restaurado para '+modal.recipient+'.':'Premio reclamado para '+modal.recipient+'. Entrega pendiente por el sistema habitual.');setModal(null);setRevision(n=>n+1);}
  catch(e){setModalError(apiError(e));}finally{setBusy(false);}
 }
 return <div className="home-ct d-flex flex-column align-items-center mt-4 admin-chronicles-page chron-panel-scroll-page"><section className="ac-shell">
  <header className="ac-header"><div><Link to="/admin/gacha" className="ac-back"><FaArrowLeft/> Catálogo de gachapón</Link><h2><FaHistory/> Historial de jugadores</h2></div></header>
  <div className="ac-filters"><label><span>Buscar usuario</span><div className="chron-panel-search"><FaSearch aria-hidden="true"/><input placeholder="Usuario o Minecraft" value={search} onChange={e=>setSearch(e.target.value)}/></div></label>
   <label>Jugador<select value={user} onChange={e=>selectUser(e.target.value)}><option value="">Selecciona un jugador</option>{!users.some(u=>String(u.id)===user)&&user&&<option value={user}>{selectedPlayer?.username||('Usuario seleccionado #'+user)}</option>}{users.map(u=><option key={u.id} value={u.id}>{u.username}{u.minecraftuser&&u.minecraftuser!==u.username?' · '+u.minecraftuser:''}</option>)}</select></label>
   <label>Gachapón<select value={type} onChange={e=>{setType(e.target.value);setCursors([null]);}}>{Object.entries(options).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
   <label>Rareza<select value={rare} onChange={e=>{setRare(e.target.value);setCursors([null]);}}>{Object.entries(rarity).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
  </div>
  {(error||userError)&&<p role="alert" className="ac-error">{error||userError}</p>}{feedback&&<p role="status" className="ac-feedback">{feedback}</p>}
  {!user?<div className="ac-empty">Selecciona un jugador para consultar sus tiradas.</div>:loading?<div className="ac-empty">Cargando historial…</div>:data&&<><p className="ac-muted">{data.total} premios · Página {cursors.length}</p>
   <div className="ac-table-scroll"><table className="ac-table"><thead><tr>{['Premio','Rareza','Gachapón','Tirada / fecha','Estado','Acciones'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
    {data.entries.map(r=><tr key={r.id}><td><div className="ac-item"><img src={r.sprite||'/img/icono.png'} alt="" loading="lazy" onError={e=>{if(!e.currentTarget.src.endsWith('/img/icono.png'))e.currentTarget.src='/img/icono.png';}}/><div><strong>{r.name}{r.shiny?' ★':''}</strong><small>{r.level!=null?'Nv. '+r.level:r.units+' unidad(es)'}</small></div></div></td><td><span className={'ac-rarity ac-r-'+r.rarity}>{r.rarity} · {rarity[r.rarity]||r.rarityLabel}</span>{r.guaranteed&&<small>Garantizado</small>}</td><td>{options[r.type]}{r.week&&<small>Semana {r.week}</small>}{r.testWeek&&<small>Prueba S{r.testWeek}</small>}</td><td>#{r.pullNumber??r.id}<small>{new Date(r.createdAt).toLocaleString('es-ES',{timeZone:'Europe/Madrid'})}</small></td><td><strong>{status(r)}</strong><small>{r.locked?<><FaLock/> Nv. {r.unlockLevel}</>:r.delivered+' / '+r.units+' entregados'}</small></td>
     <td><div className="ac-row-actions">{safe(r)?<>{r.decision!=='undecided'&&<button type="button" onClick={()=>edit(r,'restore')}><FaUndo/> Restaurar</button>}<button type="button" disabled={r.locked} onClick={()=>edit(r,'claim')}><FaCheck/> Reclamar</button></>:<span className="ac-muted">Sin cambios</span>}</div></td></tr>)}
    {!data.entries.length&&<tr><td colSpan={6}>No hay premios con estos filtros.</td></tr>}
   </tbody></table></div><div className="ac-paging"><button disabled={cursors.length===1} onClick={()=>setCursors(v=>v.slice(0,-1))}>Anterior</button><span>{cursors.length} / {Math.max(1,Math.ceil(data.total/20))}</span><button disabled={!data.nextCursor} onClick={()=>setCursors(v=>[...v,data.nextCursor])}>Siguiente</button></div></>}
  {modal&&<ChroniclesModal title={modal.action==='restore'?'Restaurar premio':'Reclamar en nombre del jugador'} busy={busy} onClose={()=>setModal(null)} onSubmit={submit}
    footer={<><button type="button" disabled={busy} onClick={()=>setModal(null)}>Cancelar</button><button type="submit" className="btn-confirm" disabled={busy||reason.trim().length<3}>{busy?'Guardando…':'Confirmar'}</button></>}>
    <p><strong>Destinatario: {modal.recipient}</strong></p><p>{modal.r.name} · {modal.r.rarity} — {modal.action==='restore'?'Volverá a la bandeja del jugador.':'Se marcará como reclamado para el jugador propietario del premio y se solicitará su entrega por el sistema habitual. No se transferirá a tu cuenta de administrador.'}</p><label>Motivo<textarea required minLength={3} maxLength={250} value={reason} onChange={e=>setReason(e.target.value)}/></label>{modalError&&<p role="alert" className="ac-error">{modalError}</p>}
  </ChroniclesModal>}
 </section></div>;
}
