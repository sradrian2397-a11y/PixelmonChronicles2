import {CurrencyText} from '../components/CurrencyText.jsx';
import { useState, useEffect } from 'react';
import ChroniclesModal from '../components/ChroniclesModal.jsx';
import axios from 'axios';
import { ENV } from '../utils/env.js';
import '../styles/AdminDailyRewards.scss';
import '../styles/AdminChronicles.scss';
import {FaCoins} from 'react-icons/fa';
const URL=`${ENV.REACT_APP_BACKEND_URL}/api/streak/manage`;
const blank=()=>({pokedolares:0,medallions:0,keys:[0,0,0,0],items:[]});
const KEY_WEEK=[1,2,4,6];
const art='/img/shops/artwork/';
const keys=['poke','super','ultra','master'];
function RewardImages({reward,items}){
 if(!reward)return null;
 return <div className="ac-daily-images">{reward.pokedolares>0&&<div className="ac-daily-tile chronicles-money-pd" title={reward.pokedolares+' PokéDólares'}><FaCoins className="ac-coin"/><span>{reward.pokedolares} PD</span></div>}
 {(reward.items||[]).map(i=><div className="ac-daily-tile" key={i.code} title={items?.[i.code]?.name||i.code}><img src={art+i.code+'.webp'} alt={items?.[i.code]?.name||i.code} loading="lazy" onError={e=>{if(!e.currentTarget.src.endsWith('/img/icono.png'))e.currentTarget.src='/img/icono.png';}}/><span>×{i.quantity}</span></div>)}
 {reward.medallions>0&&<div className="ac-daily-tile" title="Medallón Onírico"><img src={art+'chronicles_medallion_weekly.webp'} alt="Medallón Onírico" loading="lazy"/><span>×{reward.medallions}</span></div>}
 {(reward.keys||[]).map((n,i)=>n>0&&<div className="ac-daily-tile" key={i} title={'Llave '+(i+1)}><img src={art+'chronicles_key_'+keys[i]+'.webp'} alt={'Llave '+(i+1)} loading="lazy"/><span>×{n}</span></div>)}</div>;
}
const personalWeek=day=>Math.min(6,Math.ceil(day/7));

export default function AdminStreak(){
    const [data,setData]=useState(null);
    const [week,setWeek]=useState(1);
    const [editing,setEditing]=useState(null);
    const [form,setForm]=useState(blank);
    const [busy,setBusy]=useState(false);
    const [error,setError]=useState('');
    const [message,setMessage]=useState('');
    useEffect(()=>{
        let active=true;
        axios.get(URL,{withCredentials:true}).then(r=>{if(active)setData(r.data);})
            .catch(e=>{if(active)setError(e.response?.data?.message || 'No se pudo consultar el catálogo.');});
        return ()=>{active=false;};
    },[]);
    function close(){
        if(busy)return;
        setEditing(null);setError('');
    }
    function open(day){
        const row=data.rewards.find(r=>r.day===day);
        setEditing(day);setForm(row ? {pokedolares:row.reward_data.pokedolares,medallions:row.reward_data.medallions??0,keys:[...row.reward_data.keys],items:row.reward_data.items.map(i=>({...i}))} : blank());
        setError('');setMessage('');
    }
    function updateItem(i,field,value){setForm(old=>({...old,items:old.items.map((row,j)=>j===i?{...row,[field]:value}:row)}));}
    async function save(e){
        e.preventDefault();if(busy||!editing)return;
        setBusy(true);setError('');setMessage('');
        try{
            const r=await axios.post(URL,{day:editing,reward_data:{pokedolares:Number(form.pokedolares),medallions:Number(form.medallions),keys:form.keys.map(Number),items:form.items.map(i=>({code:i.code,quantity:Number(i.quantity)}))}},{withCredentials:true});
            setData(r.data);setEditing(null);setMessage('Recompensa guardada.');
        }catch(e){setError(e.response?.data?.message || 'No se pudo guardar la recompensa.');}
        finally{setBusy(false);}
    }
    const duration=data?.season.duration_days||90;
    const maxWeek=Math.max(1,Math.ceil(duration/7));
    const days=Array.from({length:7},(_,i)=>(week-1)*7+i+1).filter(d=>d<=duration);
    const options=data && editing?Object.entries(data.items).filter(([,item])=>item.week<=personalWeek(editing)):[];
    return <div className="home-ct d-flex flex-column align-items-center mt-4 admin-daily-page">
      <section className="home-menu col-12 col-xl-11 col-xxl-10 p-3 p-lg-4 admin-daily">
        <h2>ADMINISTRACIÓN DE LOGIN DIARIO</h2>
        {error&&editing===null&&<p className="daily-admin-error" role="alert">{error}</p>}
        {message&&<p className="daily-admin-feedback" role="status">{message}</p>}
        {!data&&!error&&<p>Cargando recompensas…</p>}
        {data&&<>
          <div className="daily-admin-summary"><strong>{data.season.name}</strong><span>{data.rewards.filter(r=>r.day<=duration).length} / {duration} días configurados</span></div>
          {!data.season.can_edit&&<p className="daily-admin-feedback">El catálogo está bloqueado porque la temporada ya comenzó.</p>}
          <div className="daily-admin-nav">
            <button type="button" disabled={week<=1||busy} onClick={()=>{setWeek(week-1);setEditing(null);}}>Anterior</button>
            <label>Semana <select value={week} onChange={e=>{setWeek(Number(e.target.value));setEditing(null);}} disabled={busy}>{Array.from({length:maxWeek},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select> de {maxWeek}</label>
            <button type="button" disabled={week>=maxWeek||busy} onClick={()=>{setWeek(week+1);setEditing(null);}}>Siguiente</button>
          </div>
          <div className="daily-admin-table" role="region" aria-label="Recompensas de la semana">
            <table><colgroup><col className="daily-col-day"/><col/><col className="daily-col-images"/><col className="daily-col-actions"/></colgroup><thead><tr><th scope="col">Día</th><th scope="col">Recompensa</th><th scope="col">Objetos</th><th scope="col">Acciones</th></tr></thead><tbody>
              {days.map(day=>{
                const r=data.rewards.find(x=>x.day===day);
                return <tr key={day}><td>{day}</td><td><CurrencyText text={r?.reward_text||'Sin configurar'}/></td><td><RewardImages reward={r?.reward_data} items={data.items}/></td><td><button type="button" disabled={!data.season.can_edit||busy} onClick={()=>open(day)}>{r?'Editar':'Configurar'}</button></td></tr>;
              })}
            </tbody></table>
          </div>
          {editing!==null && <ChroniclesModal title={`Recompensa del día ${editing}`} onClose={close}
            busy={busy} onSubmit={save} className="chronicles-daily-modal"
            footer={<>
              <button type="button" disabled={busy} onClick={close}>Cancelar</button>
              <button type="submit" disabled={busy}>{busy?'Guardando…':'Guardar recompensa'}</button>
            </>}>
            {error&&<p className="daily-admin-error" role="alert">{error}</p>}
            <label>Pokédólares<input type="number" min="0" max="10000000" required value={form.pokedolares} onChange={e=>setForm(old=>({...old,pokedolares:e.target.value}))}/></label>
            <h4>Objetos</h4>
            <label>Medallones oníricos<input type="number" min="0" max="100" required value={form.medallions} onChange={e=>setForm(old=>({...old,medallions:e.target.value}))}/></label>
            {form.items.map((item,i)=><div className="daily-admin-item" key={i}>
              <label>Objeto<select required value={item.code} onChange={e=>updateItem(i,'code',e.target.value)}>
                <option value="">Selecciona un objeto</option>
                {options.map(([code,v])=><option key={code} value={code} disabled={form.items.some((x,j)=>j!==i&&x.code===code)}>{v.name}</option>)}
              </select></label>
              <label>Cantidad<input type="number" required min="1" max="64" value={item.quantity} onChange={e=>updateItem(i,'quantity',e.target.value)}/></label>
              <button type="button" onClick={()=>setForm(old=>({...old,items:old.items.filter((_,j)=>j!==i)}))}>Quitar</button>
            </div>)}
            <button type="button" disabled={form.items.length>=12} onClick={()=>setForm(old=>({...old,items:[...old.items,{code:'',quantity:1}]}))}>+ Añadir objeto</button>
            <h4>Llaves</h4>
            <div className="daily-admin-keys">{form.keys.map((n,i)=><label key={i}>Llave {i+1}<input type="number" min="0" max="100" required disabled={personalWeek(editing)<KEY_WEEK[i]} value={n} onChange={e=>setForm(old=>({...old,keys:old.keys.map((v,j)=>j===i?e.target.value:v)}))}/></label>)}</div>
          </ChroniclesModal>}
        </>}
      </section>
    </div>;
}
