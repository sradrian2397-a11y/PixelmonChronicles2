import {RewardPreview} from './RewardPreview.jsx';
import {CurrencyText,currencyFromAmount} from './CurrencyText.jsx';
import artwork from '../utils/dailyArtwork.json';
import {gameTerms,useGameLanguage} from '../utils/gameLanguage.js';
import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { FaCheck, FaGift, FaLock, FaArrowLeft, FaArrowRight, FaQuestionCircle } from 'react-icons/fa';
import { ENV } from '../utils/env.js';
import ChroniclesModal from './ChroniclesModal.jsx';
import '../styles/DailyRewards.scss';
const URL=`${ENV.REACT_APP_BACKEND_URL}/api/streak`;
const statusLabel={pending:'PENDIENTE',processing:'PROCESANDO',delivered:'ENTREGADO',error:'EN REVISIÓN',legacy:'ANTERIOR · REVISAR'};

export default function DailyRewards() {
    const lang=useGameLanguage();
    const [data,setData]=useState(null);
    const [week,setWeek]=useState(null);
    const [error,setError]=useState('');
    const [busy,setBusy]=useState(null);
    const [selectedDay,setSelectedDay]=useState(null);
    const [claimError,setClaimError]=useState('');
    const requestVersion=useRef(0);
    const claiming=useRef(false);
    useEffect(()=>{
        let active=true;
        const load=async(visit=true)=>{
            if(claiming.current)return;
            const version=++requestVersion.current;
            try {
                const r=visit?await axios.post(URL+'/visit',{}, {withCredentials:true}):await axios.get(URL,{withCredentials:true});
                if(!active||version!==requestVersion.current)return;
                setData(r.data);setError('');
            } catch(e) {if(active&&version===requestVersion.current)setError(e.response?.data?.message || 'No se pudieron consultar las recompensas.');}
        };
        load();
        const onFocus=()=>{if(document.visibilityState==='visible')load();};
        window.addEventListener('focus',onFocus);
        document.addEventListener('visibilitychange',onFocus);
        const timer=setInterval(()=>{if(document.visibilityState==='visible')load(false);},60000);
        return ()=>{active=false;clearInterval(timer);window.removeEventListener('focus',onFocus);document.removeEventListener('visibilitychange',onFocus);};
    },[]);
    async function claim(day,test=false){
        if(claiming.current)return false;
        claiming.current=true;++requestVersion.current;setBusy(day);setError('');
        try {
            const r=await axios.post(URL+'/claim',{dayToClaim:day,...(test?{test:true}:{})},{withCredentials:true});
            setData(r.data);
            window.dispatchEvent(new Event('chronicles:wallet-changed'));
            return true;
        } catch(e){const message=e.response?.data?.message || 'No se pudo reclamar la recompensa.';setError(message);if(!test)setClaimError(message);return false;}
        finally{claiming.current=false;setBusy(null);}
    }
    const season=data?.season;
    const maxWeek=Math.max(1,Math.ceil((season?.duration_days||90)/7));
    const visibleWeek=Math.max(1,Math.min(maxWeek,data?.visibleWeek??Math.ceil(Math.max(1,data?.currentStreak??0)/7)));
    const revealedThrough=data?.revealedThrough??(['active','finished'].includes(season?.status)?Number(data?.currentStreak??0):0);
    // null means follow the player's latest unlocked week, including when a new login advances it.
    const displayWeek=week===null?visibleWeek:Math.max(1,Math.min(week,visibleWeek));
    const days=Array.from({length:7},(_,i)=>(displayWeek-1)*7+i+1).filter(d=>d<=(season?.duration_days||90));
    const available=data?.season?.status==='active';
    const unclaimed=data?.rewardsConfig.filter(r=>available && r.day<=data.currentStreak && !data.claimedRewards.includes(r.day))||[];
    const total=Math.max(1,Number(season?.duration_days)||90);
    const progress=Math.max(0,Math.min(total,Number(data?.currentStreak)||0));
    const selectedReward=selectedDay==null?null:data?.rewardsConfig.find(r=>r.day===selectedDay);
    const selectedClaim=selectedDay==null?null:data?.claims.find(c=>c.day===selectedDay);
    const selectedHidden=selectedDay!=null&&!selectedClaim&&selectedDay>revealedThrough;
    const selectedUnlocked=selectedDay!=null&&available&&!selectedHidden&&!!selectedReward&&!selectedClaim;
    const showDay=day=>{setClaimError('');setSelectedDay(day);};
    return (
      <div className="daily-rewards">
        <div className="streak-header mb-3">
          <h3 className="m-0">Recompensas diarias</h3>
          <p className="m-0">Recompensas por cada día que entres en la web.</p>
        </div>
        {error && <p className="daily-error" role="alert">{error}</p>}
        {!data ? <p>{error?'Recarga la página para reintentar.':'Cargando recompensas…'}</p> : <>
          <div className="daily-summary">
            <span>{season.demo?'Progreso de demo':'Progreso'}: <strong>{data.currentStreak} / {season.duration_days} días</strong></span>
            <span className={unclaimed.length?'home-available-count':''}>{unclaimed.length} sin reclamar</span>
          </div>
          <progress className="daily-progress" max={total} value={progress} aria-label="Progreso de inicio de sesión diario"/>
          {season.status!=='active' && <p className="daily-notice">{season.status==='finished'?'La temporada ha finalizado.':'Las recompensas se desbloquearán al iniciar la temporada.'}</p>}
          {data.canTest&&<div className="daily-notice"><strong>Prueba de entrega (administrador)</strong><p>Día 1: <CurrencyText text={data.testReward||'Sin recompensa'}/>.</p><p>Abona PD y objetos reales una sola vez. No consume el día de inicio de sesión ni amplía la racha.</p>{data.testStatus?<span>{statusLabel[data.testStatus]||data.testStatus}</span>:<button type="button" className="btn-claim" disabled={busy!==null||!data.testReward} onClick={()=>claim(1,true)}>{busy!==null?'PROCESANDO':'PROBAR ENTREGA'}</button>}</div>}
          <div className="daily-nav">
            <button type="button" disabled={displayWeek===1} onClick={()=>setWeek(displayWeek-1)} aria-label="Semana anterior"><FaArrowLeft /></button>
            <strong>Semana {displayWeek} de {maxWeek}</strong>
            <button type="button" disabled={displayWeek>=visibleWeek} onClick={()=>setWeek(displayWeek+1>=visibleWeek?null:displayWeek+1)} aria-label="Semana siguiente"><FaArrowRight /></button>
          </div>
          {unclaimed.length>0 && <button className="daily-pending-link" onClick={()=>{const target=Math.ceil(unclaimed[0].day/7);setWeek(target===visibleWeek?null:target);}}>Ir a la primera recompensa sin reclamar</button>}
          <div className="streak-list">
            {days.map(day=>{
              const reward=data.rewardsConfig.find(r=>r.day===day);
              const claimed=data.claims.find(c=>c.day===day);
              const hidden=!claimed&&day>revealedThrough;
              const unlocked=available && !hidden && !!reward && !claimed;
              return <div key={day} className={`streak-row ${claimed?'completed':unlocked?'today':'locked'}${hidden?' daily-mystery':''}${claimed?' claim-status-'+(Object.prototype.hasOwnProperty.call(statusLabel,claimed.status)?claimed.status:'unknown'):''}`}>
                <div className="day-number">{day}</div><span className="home-day-icon" aria-hidden="true">{claimed?<FaCheck/>:unlocked?<FaGift/>:<FaLock/>}</span>
                <div className="day-info"><h4 className="visually-hidden">Día {day}</h4>
                  <p>{hidden?<span className="daily-mystery-label"><FaQuestionCircle aria-hidden="true"/> Recompensa misteriosa</span>:<CurrencyText text={gameTerms.rewardText(claimed?.reward_text || reward?.reward_text,lang) || 'Sin recompensa configurada'}/>}</p>
                </div>
                <div className="day-action">
                  {claimed ? <button type="button" className="btn-claimed" onClick={()=>showDay(day)}><FaCheck /> {statusLabel[claimed.status] || 'RECLAMADO'}</button>
                    : unlocked ? <button className="btn-claim" disabled={busy!==null} onClick={()=>showDay(day)}><FaGift /> {busy===day?'RECLAMANDO':'RECLAMAR'}</button>
                    : <button type="button" className="btn-locked" onClick={()=>showDay(day)}><FaLock /> BLOQUEADO</button>}
                </div>
              </div>;
            })}
          </div>
        </>}
        {selectedDay!==null&&<ChroniclesModal title={'Recompensa · Día '+selectedDay} size="small" busy={busy!==null} onClose={()=>setSelectedDay(null)}
            footer={<><button type="button" disabled={busy!==null} onClick={()=>setSelectedDay(null)}>Cerrar</button>{selectedUnlocked&&<button type="button" className="btn-confirm" disabled={busy!==null} onClick={async()=>{if(await claim(selectedDay))setSelectedDay(null);}}>{busy===selectedDay?'Reclamando…':'Reclamar recompensa'}</button>}</>}>
          <div className="home-daily-detail">
            {selectedHidden?<p>Recompensa misteriosa</p>:<div className="chronicles-reward-list">{(selectedClaim?.reward_text||selectedReward?.reward_text||'Sin recompensa configurada').split(' · ').map((part,i)=>{
              const match=/^(\d+) × (.+)$/.exec(part),label=match?match[2]:part;
              return <RewardPreview key={selectedDay+'-'+i+'-'+part} image={artwork[label]} currency={currencyFromAmount(part)}><strong>{match?gameTerms.rewardText('1 × '+label,lang).replace(/^1 × /,''):part}</strong>{match&&<small>×{match[1]}</small>}</RewardPreview>;
            })}</div>}
            <p>{selectedClaim?(statusLabel[selectedClaim.status]||'RECLAMADO'):selectedUnlocked?'Recompensa disponible.':'Recompensa bloqueada.'}</p>
            {claimError&&<p role="alert" className="daily-error">{claimError}</p>}
          </div>
        </ChroniclesModal>}
      </div>
    );
}
