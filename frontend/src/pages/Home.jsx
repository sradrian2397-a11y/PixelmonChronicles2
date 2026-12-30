import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import {useLocation} from 'react-router-dom';
import { FaCalendarAlt, FaBookOpen, FaBoxOpen, FaScroll, FaDownload, FaSearch, FaChevronLeft, FaChevronRight, FaCopy, FaCheck } from 'react-icons/fa';
import { ENV } from '../utils/env.js';
import '../styles/Home.scss';
import ChroniclesModal from '../components/ChroniclesModal.jsx';
import GachaPanel from '../components/GachaPanel';
import DailyRewards from '../components/DailyRewards.jsx';
import '../styles/HomeDashboard.scss';

const HOME_URL = ENV.REACT_APP_BACKEND_URL + '/api/home';
const RULE_WEEKS = 7;
const MODS_PER_PAGE = 5;
const number = n => Number(n).toLocaleString('es-ES');
function dateLabel(date) {
    return date ? date.split('-').reverse().join('/') : 'Pendiente de anunciar';
}
function LoreText({text}) {
    // React escapes every segment; we never render administrator text as HTML.
    return <>{text.split(/(Arceus|Darkrai|Cresselia)/g).map((part,i) =>
        ['Arceus','Darkrai','Cresselia'].includes(part)
            ? <strong key={i} className={'lore-'+part.toLowerCase()}>{part}</strong>
            : <React.Fragment key={i}>{part}</React.Fragment>
    )}</>;
}

function SeasonOverview({season, intro}) {
    const [loreOpen,setLoreOpen]=useState(false);
    const status = season?.demo?'Demostración · Semana '+season.ruleWeek:{draft:'En preparación',scheduled:'Programada',active:'En curso',finished:'Finalizada'}[season?.status];
    const parts = intro?.text?.split(/\n\s*\n/) || [];
    return <>
        <section className={'home-intro dashboard-panel'+(!intro?' home-status-only':'')}>
            {intro&&<div className="home-lore">
                <h1>{season?.status==='active'?'Tu aventura continúa.':intro.title}</h1>
                {season?.status==='active'&&<h2 className="home-intro-title">{intro.title}</h2>}
                <p><LoreText text={parts[0] || ''}/></p>
                {parts.length>1&&<button type="button" className="home-lore-link" onClick={()=>setLoreOpen(true)}>Leer la historia completa <FaChevronRight aria-hidden="true"/></button>}
            </div>}
            {season&&<div className="home-season-state">
                <div className="home-state-heading"><span className={'home-season-badge '+season.status}>{status}</span>{season.status!=='active'&&<span>{number(season.duration_days)} días</span>}</div>
                <div className="home-season-metrics"><div><span>Semana actual</span><strong>{season.status==='active'?String(season.ruleWeek).padStart(2,'0')+' / 07':'—'}</strong></div><div><span>Día de temporada</span><strong>{season.status==='active'?season.day+' / '+season.duration_days:'—'}</strong></div></div>
                <dl><div><dt>Fecha de inicio</dt><dd>{dateLabel(season.start_date)}</dd></div>
                    {season.status==='active'&&<><div><dt>Próximo cambio</dt><dd>{season.ruleWeek<7&&season.next_week_date?dateLabel(season.next_week_date):'—'}</dd></div></>}
                </dl>
            </div>}
        </section>
        {loreOpen&&intro&&<ChroniclesModal title={intro.title} size="normal" className="chronicles-lore-modal" onClose={()=>setLoreOpen(false)} footer={<button type="button" onClick={()=>setLoreOpen(false)}>Cerrar</button>}><div className="chronicles-lore-text">{parts.map((part,i)=><p key={i}><LoreText text={part}/></p>)}</div></ChroniclesModal>}
        {season&&<section className="dashboard-panel home-progression">
            <div className="dashboard-heading"><h2><FaCalendarAlt aria-hidden="true"/> Progresión de la temporada</h2><span>Límite de nivel</span></div>
            <div className="home-week-grid">{season.weeks.map((w,i)=>{
                const active=season.status==='active'&&season.progression_week===w.week;
                const passed=(season.status==='active'&&season.progression_week>w.week)||season.status==='finished';
                return <div key={w.week} className={'home-week'+(active?' active':passed?' past':'')}>
                    <strong>{w.max_level}</strong>
                    <span>{i===season.weeks.length-1?'Semanas 6 y 7':'Semana '+w.week}</span>
                    <small>{active?'Actual':passed?'Desbloqueada':season.status==='draft'&&w.week===1?'Inicial':'Bloqueada'}</small>
                </div>;
            })}</div>
            <p className="dashboard-muted">La progresión se actualiza cada siete días desde el inicio oficial (Europe/Madrid). Desde la semana 7 se mantiene el límite de la semana 6.</p>
        </section>}
    </>;
}

function ModsPanel({mods}) {
    const [query,setQuery]=useState('');
    const [page,setPage]=useState(1);
    const [copyStatus,setCopyStatus]=useState(null);
    const codeRef=useRef(null);
    const code=mods?.curseforgeCode || '';
    const packUrl=mods?.packUrl || '';
    async function copyCurseForge(){
        if(!code)return;
        try{
            if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');
            await navigator.clipboard.writeText(code);
            setCopyStatus({code,success:true});
        }catch{
            if(codeRef.current){codeRef.current.focus();codeRef.current.select();}
            setCopyStatus({code,success:false});
        }
    }
    const copied=copyStatus?.code===code&&copyStatus.success;
    const items=mods?.items || [];
    const term=query.trim().toLocaleLowerCase('es-ES');
    const filtered=items.filter(m=>m.name.toLocaleLowerCase('es-ES').includes(term));
    const pages=Math.max(1,Math.ceil(filtered.length/MODS_PER_PAGE));
    const currentPage=Math.min(page,pages);
    const current=filtered.slice((currentPage-1)*MODS_PER_PAGE,currentPage*MODS_PER_PAGE);
    return <section id="mods" className="dashboard-panel home-mods-panel">
        <div className="dashboard-heading"><h2><FaBoxOpen aria-hidden="true"/> Mods y descargas</h2><span>{items.length} {items.length===1?'mod':'mods'}</span></div>
        <label className="home-mod-search"><FaSearch aria-hidden="true"/><input type="search" aria-label="Buscar mod" placeholder="Buscar mod..." value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/></label>
        <div className="home-mod-list">
            {current.map((mod,i)=><div className="home-mod-row" key={mod.name+'-'+((currentPage-1)*MODS_PER_PAGE+i)}>
                {mod.url?<a href={mod.url} target="_blank" rel="noopener noreferrer">{mod.name}</a>:<span>{mod.name}</span>}<small>Mod</small>
            </div>)}
            {!current.length&&<p className="dashboard-muted">{term?'No se encontraron mods.':'No hay mods publicados.'}</p>}
        </div>
        <div className="home-mod-footer">
            <div className="home-page-controls">
                <button type="button" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)} aria-label="Página anterior de mods"><FaChevronLeft/></button>
                <span aria-live="polite">Página {currentPage} de {pages}</span>
                <button type="button" disabled={currentPage>=pages} onClick={()=>setPage(currentPage+1)} aria-label="Página siguiente de mods"><FaChevronRight/></button>
            </div>
            {(packUrl||code)&&<div className={'home-download-options'+(packUrl&&code?' has-both':'')}>
                {packUrl&&(code?<div className="home-download-choice">
                    <strong>Instalación manual</strong>
                    <small>Descarga del archivo</small>
                    <a className="dashboard-primary home-modpack" href={packUrl} {...(packUrl.startsWith('/download/')?{download:true}:{target:'_blank',rel:'noopener noreferrer'})}><FaDownload aria-hidden="true"/> Modpack (.zip)</a>
                </div>:<a className="dashboard-primary home-modpack" href={packUrl} {...(packUrl.startsWith('/download/')?{download:true}:{target:'_blank',rel:'noopener noreferrer'})}><FaDownload aria-hidden="true"/> Modpack (.zip)</a>)}
                {code&&<div className="home-download-choice">
                    <strong>CurseForge</strong>
                    <input className="home-curseforge-code" ref={codeRef} value={code} readOnly aria-label="Código de importación de CurseForge" onFocus={e=>e.target.select()}/>
                    <button className="dashboard-secondary home-copy-code" type="button" onClick={copyCurseForge}>{copied?<FaCheck aria-hidden="true"/>:<FaCopy aria-hidden="true"/>}{copied?'Copiado':'Copiar código'}</button>
                </div>}
            </div>}
            {code&&<div className="home-copy-feedback" aria-live="polite">{copyStatus?.code===code?(copied?'Código copiado al portapapeles.':'No se pudo copiar automáticamente. Selecciona el código y cópialo manualmente.'):null}</div>}
        </div>
    </section>;
}

function RulesPanel({season, rules, weekly}) {
    const [selection,setSelection]=useState(null);
    const current=season?.ruleWeek || 1;
    const week=selection ?? current;
    // The administrative calendar remains authoritative, and its last level applies to week 7.
    const cap=season?.weeks.find(w=>w.week===Math.min(week,season.weeks.length))?.max_level;
    const chosen=weekly?.find(w=>w.week===week);
    return <>
        <section id="normas" className="dashboard-panel home-rules-panel">
            <div className="dashboard-heading"><h2><FaBookOpen aria-hidden="true"/> Normas generales</h2></div>
            <p className="home-rule-text">{rules||'Las normas generales están pendientes de publicación.'}</p>
        </section>
        <section className="dashboard-panel home-rules-panel">
            <div className="dashboard-heading"><h2><FaScroll aria-hidden="true"/> Normas semanales</h2></div>
            <select className="dashboard-input" aria-label="Seleccionar semana de las normas" value={week} onChange={e=>setSelection(Number(e.target.value))}>
                {Array.from({length:RULE_WEEKS},(_,i)=>i+1).map(w=><option key={w} value={w}>Semana {w}{season?.status==='active'&&w===current?' · Actual':''}</option>)}
            </select>
            <div className="home-rule-week">
                <strong>Semana {week}{season?.status==='active'&&week===current?' · Actual':''}</strong>
                {cap!=null&&<div><span>Límite de nivel</span><b>{cap}</b></div>}
            </div>
            <p className="home-rule-text">{chosen?.published?chosen.text:'Las normas adicionales de la semana '+week+' están pendientes de publicación.'}</p>
        </section>
    </>;
}

export default function Home() {
    const [data,setData]=useState(null);
    const [error,setError]=useState('');
    const [retry,setRetry]=useState(0);
    useEffect(()=>{
        let active=true,controller;
        const load=()=>{
            controller?.abort();
            controller=new AbortController();
            const signal=controller.signal;
            axios.get(HOME_URL,{withCredentials:true,signal}).then(({data})=>{
                if(active&&!signal.aborted){setData(data);setError('');}
            }).catch(e=>{
                if(active&&!signal.aborted)setError(e.response?.data?.message || 'No se pudo cargar el contenido del inicio.');
            });
        };
        load();
        const focus=()=>{if(!document.hidden)load();};
        window.addEventListener('focus',focus);
        document.addEventListener('visibilitychange',focus);
        const timer=setInterval(focus,60000);
        return ()=>{active=false;controller?.abort();clearInterval(timer);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);};
    },[retry]);
    const {hash}=useLocation();
    const homeReady=Boolean(data);
    useEffect(()=>{
        if(!homeReady||!['#mods','#normas'].includes(hash))return;
        const frame=requestAnimationFrame(()=>document.getElementById(hash.slice(1))?.scrollIntoView({block:'start'}));
        return()=>cancelAnimationFrame(frame);
    },[homeReady,hash]);
    return <div className="home-ct home-page home-dashboard d-flex flex-column align-items-center mt-4">
        <div className="home-menu dashboard-shell">
            {error&&<div className="dashboard-alert" role="alert">{error} <button type="button" onClick={()=>setRetry(r=>r+1)}>Reintentar</button></div>}
            {!data&&!error&&<p className="dashboard-muted" role="status">Cargando la temporada…</p>}
            {data&&<SeasonOverview season={data.season} intro={data.content.intro}/>}
            <div className="home-primary-grid">
                <section className="menu-row dashboard-panel streak-container"><DailyRewards/></section>
                <section className="menu-row dashboard-panel right"><GachaPanel/></section>
            </div>
            {data&&<div className="home-guide-grid">
                <ModsPanel mods={data.content.mods}/>
                <RulesPanel season={data.season} rules={data.content.general} weekly={data.content.weekly}/>
            </div>}
        </div>
    </div>;
}
