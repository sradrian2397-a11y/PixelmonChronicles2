import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { FaBoxOpen, FaBookOpen, FaCalendarAlt, FaScroll, FaPlus, FaTrash, FaChevronUp, FaChevronDown, FaChevronLeft, FaChevronRight, FaEye } from 'react-icons/fa';
import { ENV } from '../utils/env.js';
import '../styles/HomeDashboard.scss';

const API=ENV.REACT_APP_BACKEND_URL+'/api/home/admin';
const tabs=[
    {key:'mods',label:'Mods y descargas',Icon:FaBoxOpen},
    {key:'general',label:'Normas generales',Icon:FaBookOpen},
    {key:'weekly',label:'Normas semanales',Icon:FaCalendarAlt},
    {key:'intro',label:'Introducción',Icon:FaScroll}
];
const pageSize=5;
const copy=o=>JSON.parse(JSON.stringify(o));

function ArticleFields({value,onChange,label,maxLength=16000}) {
    return <div className="home-admin-fields">
        <label>{label}<textarea className="dashboard-input" rows={8} maxLength={maxLength} value={value.text} onChange={e=>onChange({...value,text:e.target.value})}/></label>
        <label className="home-check"><input type="checkbox" checked={value.published} onChange={e=>onChange({...value,published:e.target.checked})}/> Publicado</label>
        <p className="dashboard-muted">El texto no publicado se mantiene como borrador y no se envía al jugador.</p>
    </div>;
}

function ModsEditor({value,onChange,disabled}) {
    const [query,setQuery]=useState('');
    const [page,setPage]=useState(1);
    const items=value.items;
    const filtered=items.map((mod,index)=>({mod,index})).filter(({mod})=>mod.name.toLocaleLowerCase('es-ES').includes(query.trim().toLocaleLowerCase('es-ES')));
    const pages=Math.max(1,Math.ceil(filtered.length/pageSize));
    const current=Math.min(page,pages);
    function edit(index,patch){onChange({...value,items:items.map((m,i)=>i===index?{...m,...patch}:m)});}
    function move(index,to){if(to<0||to>=items.length)return;const next=[...items];[next[index],next[to]]=[next[to],next[index]];onChange({...value,items:next});}
    function remove(index){onChange({...value,items:items.filter((_,i)=>i!==index)});}
    function add(){setQuery('');setPage(1);onChange({...value,items:[{name:'',url:'',visible:true},...items]});}
    return <div className="home-admin-fields">
        <div className="home-admin-toolbar">
            <input type="search" className="dashboard-input" aria-label="Buscar mod para editar" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}} placeholder="Buscar mod..."/>
            <button type="button" className="dashboard-primary" onClick={add} disabled={disabled||items.length>=200}><FaPlus/> Añadir mod</button>
        </div>
        <div className="home-admin-mods">
            {filtered.slice((current-1)*pageSize,current*pageSize).map(({mod,index})=><div className="home-admin-mod" key={index}>
                <div className="home-admin-mod-fields">
                    <label>Nombre<input className="dashboard-input" maxLength={120} value={mod.name} onChange={e=>edit(index,{name:e.target.value})}/></label>
                    <label>Enlace (opcional)<input className="dashboard-input" maxLength={2048} value={mod.url} placeholder="https://..." onChange={e=>edit(index,{url:e.target.value})}/></label>
                </div>
                <div className="home-admin-mod-controls">
                    <label className="home-check"><input type="checkbox" checked={mod.visible} onChange={e=>edit(index,{visible:e.target.checked})}/> Visible</label>
                    <div className="home-admin-rowbuttons">
                        <button type="button" disabled={index===0} onClick={()=>move(index,index-1)} aria-label={'Subir '+(mod.name||'mod')}><FaChevronUp/></button>
                        <button type="button" disabled={index===items.length-1} onClick={()=>move(index,index+1)} aria-label={'Bajar '+(mod.name||'mod')}><FaChevronDown/></button>
                        <button type="button" className="home-remove" onClick={()=>remove(index)} aria-label={'Eliminar '+(mod.name||'mod')}><FaTrash/></button>
                    </div>
                </div>
            </div>)}
            {!filtered.length&&<p className="dashboard-muted">No hay mods que coincidan.</p>}
        </div>
        <div className="home-page-controls"><button type="button" disabled={current===1} onClick={()=>setPage(current-1)} aria-label="Página anterior"><FaChevronLeft/></button><span>Página {current} de {pages} · {filtered.length} mods</span><button type="button" disabled={current===pages} onClick={()=>setPage(current+1)} aria-label="Página siguiente"><FaChevronRight/></button></div>
        <div className="home-admin-downloads">
            <label>Enlace del modpack (.zip)<input className="dashboard-input" maxLength={2048} value={value.packUrl} onChange={e=>onChange({...value,packUrl:e.target.value})} placeholder="/download/archivo.zip o https://..."/><span className="dashboard-muted">Enlace HTTPS o archivo .zip dentro de /download/. No se suben archivos.</span></label>
            <label>Código de CurseForge (opcional)<input className="dashboard-input" maxLength={128} value={value.curseforgeCode ?? ''} autoComplete="off" spellCheck={false} onChange={e=>onChange({...value,curseforgeCode:e.target.value})} placeholder="Código de importación"/><span className="dashboard-muted">Publica solo el código de importación que quieras compartir. Déjalo vacío para ocultar esta opción.</span></label>
        </div>
    </div>;
}

export default function AdminHomeContent() {
    const [saved,setSaved]=useState(null);
    const [draft,setDraft]=useState(null);
    const [section,setSection]=useState('mods');
    const [week,setWeek]=useState(1);
    const [busy,setBusy]=useState(false);
    const [loading,setLoading]=useState(true);
    const [error,setError]=useState('');
    const [notice,setNotice]=useState('');
    const [reload,setReload]=useState(0);
    useEffect(()=>{
        const controller=new AbortController();
        setLoading(true);setError('');setNotice('');
        axios.get(API,{withCredentials:true,signal:controller.signal}).then(({data})=>{
            if(controller.signal.aborted)return;
            setSaved(data.sections);
            setDraft(Object.fromEntries(tabs.map(t=>[t.key,copy(data.sections[t.key].content)])));
        }).catch(e=>{if(!controller.signal.aborted)setError(e.response?.data?.message||'No se pudo consultar el contenido.');})
        .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
        return ()=>controller.abort();
    },[reload]);
    const dirty=useMemo(()=>Object.fromEntries(tabs.map(t=>[t.key,Boolean(saved&&draft&&JSON.stringify(saved[t.key].content)!==JSON.stringify(draft[t.key]))])),[saved,draft]);
    const anyDirty=Object.values(dirty).some(Boolean);
    useEffect(()=>{
        if(!anyDirty)return;
        const warn=e=>{e.preventDefault();e.returnValue='';};
        window.addEventListener('beforeunload',warn);
        return ()=>window.removeEventListener('beforeunload',warn);
    },[anyDirty]);
    function change(next){setDraft(prev=>({...prev,[section]:next}));setNotice('');}
    function reloadAll(){if(busy)return;if(anyDirty&&!window.confirm('Se perderán los cambios sin guardar. ¿Recargar?'))return;setReload(r=>r+1);}
    async function save(){
        if(busy||!dirty[section])return;
        const target=section;
        setBusy(true);setError('');setNotice('');
        try{
            const {data}=await axios.put(API+'/'+target,{revision:saved[target].revision,content:draft[target]},{withCredentials:true});
            const entry={revision:data.revision,content:data.content};
            setSaved(prev=>({...prev,[target]:entry}));
            setDraft(prev=>({...prev,[target]:copy(data.content)}));
            setNotice('Cambios guardados correctamente.');
        }catch(e){setError(e.response?.data?.message||'No se pudo guardar el apartado. No se han descartado tus cambios.');}
        finally{setBusy(false);}
    }
    const selected=tabs.find(t=>t.key===section);
    const value=draft?.[section];
    return <div className="home-content-admin">
        <div className="dashboard-shell">
            <div className="home-admin-header">
                <div><p className="dashboard-muted">Administración / Contenido</p><h1>Gestionar contenido del inicio</h1><p className="dashboard-muted">Edita lo que aparece en el inicio sin modificar el código.</p></div>
                <div><Link className="dashboard-secondary" to="/" onClick={e=>{if(anyDirty&&!window.confirm('Hay cambios sin guardar. ¿Salir del editor?'))e.preventDefault();}}><FaEye/> Ver inicio</Link><button type="button" className="dashboard-secondary" disabled={busy||loading} onClick={reloadAll}>Recargar</button></div>
            </div>
            {error&&<p className="dashboard-alert" role="alert">{error}</p>}
            {loading?<p role="status" className="dashboard-muted">Cargando contenido…</p>:!draft?<p className="dashboard-muted">Comprueba la instalación del contenido y vuelve a recargar.</p>:
            <div className="home-admin-grid">
                <nav className="dashboard-panel home-admin-tabs" aria-label="Apartados de contenido">
                    {tabs.map(({key,label,Icon})=><button type="button" className={section===key?'active':''} aria-current={section===key?'page':undefined} disabled={busy} key={key} onClick={()=>{setSection(key);setError('');setNotice('');}}><Icon aria-hidden="true"/>{label}{dirty[key]&&<span className="home-dirty" aria-label="Cambios pendientes">•</span>}</button>)}
                </nav>
                <section className="dashboard-panel">
                    <div className="dashboard-heading"><h2><selected.Icon aria-hidden="true"/> {selected.label}</h2><span>{dirty[section]?'Cambios sin guardar':'Sin cambios'}</span></div>
                    <fieldset disabled={busy}>
                        {section==='mods'&&<ModsEditor value={value} onChange={change} disabled={busy}/>}
                        {section==='general'&&<ArticleFields label="Normas generales" value={value} onChange={change}/>}
                        {section==='intro'&&<div className="home-admin-fields"><label>Título<input className="dashboard-input" maxLength={120} value={value.title} onChange={e=>change({...value,title:e.target.value})}/></label><ArticleFields label="Historia" value={value} onChange={change}/></div>}
                        {section==='weekly'&&<div className="home-admin-fields">
                            <label>Semana<select className="dashboard-input" value={week} onChange={e=>setWeek(Number(e.target.value))}>{value.weeks.map(w=><option value={w.week} key={w.week}>Semana {w.week}</option>)}</select></label>
                            <ArticleFields label={'Normas de la semana '+week} value={value.weeks[week-1]} maxLength={12000} onChange={next=>change({weeks:value.weeks.map(w=>w.week===week?next:w)})}/>
                            <p className="dashboard-muted">Las siete semanas publicadas se pueden consultar desde el inicio, incluso antes de su comienzo. No incluyas desbloqueos secretos. A partir de la semana 7 se conserva su contenido. Los niveles se gestionan desde Temporada.</p>
                        </div>}
                    </fieldset>
                    <div className="home-admin-save"><span className="dashboard-muted" aria-live="polite">{notice|| (dirty[section]?'Cambios pendientes de guardar.':'Sin cambios pendientes.')}</span><button type="button" className="dashboard-primary" onClick={save} disabled={busy||!dirty[section]}>{busy?'Guardando…':'Guardar cambios'}</button></div>
                </section>
            </div>}
        </div>
    </div>;
}
