import { useState, useEffect } from 'react';
import axios from 'axios';
import ChroniclesModal from '../components/ChroniclesModal.jsx';
import SeasonPokedexTypes from '../components/SeasonPokedexTypes.jsx';
import { ENV } from '../utils/env.js';
import '../styles/AdminSeason.scss';
import '../styles/AdminChronicles.scss';

const ENDPOINT = `${ENV.REACT_APP_BACKEND_URL}/api/season`;
const labels = {draft:'Sin fecha de inicio', scheduled:'Programada', active:'En curso', finished:'Finalizada'};
const format = date => date ? date.split('-').reverse().join('/') : '—';

export default function AdminSeason() {
    const [season, setSeason] = useState(null);
    const [date, setDate] = useState('');
    const [duration, setDuration] = useState('90');
    const [levels, setLevels] = useState([]);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [saving, setSaving] = useState(false);
    const [confirmStart, setConfirmStart] = useState(false);
    const [confirmFinish,setConfirmFinish]=useState(false),[revision,setRevision]=useState(0),[typeRevision,setTypeRevision]=useState(0);

    function apply(data) {
        setSeason(data);
        setDate(data.start_date || '');
        setDuration(String(data.duration_days));
        setLevels(data.weeks.map(w => String(w.max_level)));
    }

    useEffect(() => {
        let active = true;
        axios.get(ENDPOINT, {withCredentials:true})
            .then(r => { if (active) apply(r.data); })
            .catch(e => { if (active) setError(e.response?.data?.message || 'No se pudo cargar la temporada.'); });
        return () => { active = false; };
    }, []);

    async function save(e) {
        e.preventDefault();
        if (saving || !season?.can_edit) return;
        if (date && date <= season.today) { setConfirmStart(true); return; }
        await persist();
    }
    async function persist() {
        if (saving || !season?.can_edit) return;
        setConfirmStart(false);
        setSaving(true); setError(''); setMessage('');
        try {
            const response = await axios.put(ENDPOINT + '/admin/schedule', {
                start_date: date || null, duration_days: Number(duration), max_levels: levels.map(Number)
            }, {withCredentials:true});
            apply(response.data);setRevision(n=>n+1);
            setMessage('Configuración guardada.');
        } catch (e) {
            setError(e.response?.data?.message || 'No se pudo guardar la temporada.');
        } finally { setSaving(false); }
    }

    async function changeDemoWeek(week){
        if(saving||!season?.demo_available||week===season.demo_week)return;
        setSaving(true);setError('');setMessage('');
        try{
            const r=await axios.put(ENDPOINT+'/admin/demo-week',{week},{withCredentials:true});
            setSeason(r.data);
            setRevision(n=>n+1);
            setMessage(week?'Demostración global: semana '+week+'.':'Demostración global desactivada.');
        }catch(e){setError(e.response?.data?.message||'No se pudo cambiar la semana de demostración.');}
        finally{setSaving(false);}
    }

    async function finish(){
        if(saving||!season?.start_date)return;
        setSaving(true);setError('');setMessage('');
        try{const r=await axios.post(ENDPOINT+'/admin/finish',{expected_start_date:season.start_date},{withCredentials:true});
          apply(r.data);setConfirmFinish(false);setRevision(n=>n+1);setMessage('Temporada cerrada. Puedes elegir la semana de demostración si estás en la base de pruebas local.');}
        catch(e){setError(e.response?.data?.message||'No se pudo acabar la temporada.');}
        finally{setSaving(false);}
    }

    return (
        <div className="home-ct admin-season-page d-flex flex-column align-items-center mt-4">
            <section className="home-menu col-12 col-xl-11 col-xxl-10 p-3 p-lg-4 admin-season">
                <header className="season-header">
                    <div><h2>ADMINISTRACIÓN DE TEMPORADA</h2><p>{season?.name || 'Pixelmon Chronicles 2'}</p></div>
                    {season && <div className="season-header-controls"><span className="season-status">{labels[season.status]}</span>{["active","finished"].includes(season.status)&&<button type="button" className="season-finish" disabled={saving} onClick={()=>setConfirmFinish(true)}>Acabar temporada</button>}</div>}
                </header>
                {error && <p className="season-feedback error" role="alert">{error}</p>}
                {message && <p className="season-feedback" role="status">{message}</p>}
                {!season && !error && <p>Cargando temporada...</p>}
                {season && <>
                    <div className="season-stats">
                        <div><span>Inicio</span><strong>{format(season.start_date)}</strong></div>
                        <div><span>Fin</span><strong>{format(season.end_date)}</strong></div>
                        <div><span>Día de temporada</span><strong>{season.day ?? '—'}</strong></div>
                        <div><span>Semana actual</span><strong>{season.week ?? '—'}</strong></div>
                        <div><span>Nivel máximo previsto</span><strong>{season.max_level ?? '—'}</strong></div>
                    </div>
                    {season.demo_available&&<section className="season-form season-demo-panel">
                        <h3>Semana de demostración</h3>
                        <label>Simular temporada<select disabled={saving} value={season.demo_week||0} onChange={e=>changeDemoWeek(Number(e.target.value))}>
                            <option value={0}>Desactivada</option>
                            {Array.from({length:Math.min(7,Math.ceil(season.duration_days/7))},(_,i)=><option key={i+1} value={i+1}>Semana {i+1}</option>)}
                        </select></label>
                        <p className="season-muted">Solo en preparación y en la base de pruebas local. Afecta a todos los entrenadores; no cambia el calendario oficial. Las compras, reclamaciones y tiradas sí se guardan en la base de pruebas. En la semana 7 se mantiene el límite de la semana 6.</p>
                    </section>}
                    <form onSubmit={save} className="season-form">
                        <h3>Calendario</h3>
                        <fieldset disabled={!season.can_edit || saving}>
                            <div className="season-fields">
                                <label>Fecha oficial de inicio<input type="date" min={season.today} max="2099-12-31" value={date} onChange={e=>setDate(e.target.value)}/></label>
                                <label>Duración (días)<input type="number" min="42" max="366" required value={duration} onChange={e=>setDuration(e.target.value)}/></label>
                            </div>
                            <h3>Progresión semanal</h3>
                            <div className="season-levels">
                                {levels.map((level,i) => <label key={i}>Semana {i+1}<input type="number" min="1" max="100" required value={level} onChange={e=>setLevels(old=>old.map((v,j)=>j===i?e.target.value:v))}/></label>)}
                            </div>
                        </fieldset>
                        <p className="season-muted">Zona horaria: Europe/Madrid. Desde la semana 7 se mantienen las reglas de la semana 6.</p>
                        {season.can_edit && <>
                            <p className="season-muted">Deja la fecha vacía mientras estés preparando la serie. Al comenzar, el calendario queda bloqueado.</p>
                            <button type="submit" className="season-save" disabled={saving}>{saving?'Guardando…':'Guardar configuración'}</button>
                        </>}
                    </form>
                    <UltraSpaceSettings key={'ultra-'+revision} onSaved={()=>setTypeRevision(n=>n+1)}/>
                    <SeasonPokedexTypes key={'types-'+revision+'-'+typeRevision}/>
                </>}
                {confirmFinish&&<ChroniclesModal title="Acabar temporada" size="small" busy={saving} onClose={()=>setConfirmFinish(false)}
                    footer={<><button type="button" disabled={saving} onClick={()=>setConfirmFinish(false)}>Cancelar</button><button type="button" className="btn-confirm-delete" disabled={saving} onClick={finish}>{saving?'Cerrando…':'Acabar y volver a demo'}</button></>}>
                    {error&&<p role="alert" className="season-feedback error">{error}</p>}<p>Se quitará la fecha oficial y volverás a preparación. En la base de pruebas local podrás seleccionar una semana de demostración. Podrás configurar otra fecha, sin borrar premios, historial, saldo, llaves, garantías ni progreso del login diario.</p>
                </ChroniclesModal>}
                {confirmStart && <ChroniclesModal title="Comenzar temporada" size="small" onClose={() => setConfirmStart(false)}
                    footer={<>
                        <button type="button" onClick={() => setConfirmStart(false)}>Cancelar</button>
                        <button type="button" className="btn-confirm" onClick={persist}>Confirmar inicio</button>
                    </>}>
                    <p>La temporada comenzará hoy y el calendario quedará bloqueado. ¿Continuar?</p>
                </ChroniclesModal>}
            </section>
        </div>
    );
}

function UltraSpaceSettings({onSaved}){
 const [data,setData]=useState(null),[week,setWeek]=useState(0),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const api=ENDPOINT+'/admin/ultraspace';
 useEffect(()=>{let active=true;axios.get(api,{withCredentials:true}).then(r=>{if(active){setData(r.data);setWeek(r.data.week);}}).catch(e=>{if(active)setError(e.response?.data?.message||'No se pudo cargar el Ultraespacio.');});return()=>{active=false;};},[api]);
 async function save(e){e.preventDefault();if(busy||!data?.can_edit)return;setBusy(true);setError('');setMessage('');
  try{const r=await axios.put(api,{week},{withCredentials:true});setData(r.data);setMessage('Acceso guardado.');onSaved();}
  catch(e){setError(e.response?.data?.message||'No se pudo guardar.');}finally{setBusy(false);}
 }
 return <form className="season-form season-ultra-private" onSubmit={save}><h3>Ultraespacio</h3><p className="season-muted">Configuración privada. Los Ultraentes permanecen ocultos hasta que se abra esta dimensión.</p>
 {error&&<p role="alert" className="season-feedback error">{error}</p>}{message&&<p role="status" className="season-feedback">{message}</p>}
 {data&&<div className="season-ultra-control"><label>Semana de acceso<select disabled={!data.can_edit||busy} value={week} onChange={e=>setWeek(Number(e.target.value))}><option value={0}>Cerrado</option>{[1,2,3,4,5,6].map(w=><option key={w} value={w}>Semana {w}</option>)}</select></label>{data.can_edit&&<button className="season-save" type="submit" disabled={busy}>{busy?'Guardando…':'Guardar Ultraespacio'}</button>}</div>}
 </form>;
}
