import {useEffect,useState} from 'react';
import axios from 'axios';
import {ENV} from '../utils/env.js';
import '../styles/SeasonPokedexTypes.scss';
const API=ENV.REACT_APP_BACKEND_URL.replace(/\/$/,'')+'/api/season/admin/pokedex-types';
const TYPES={NORMAL:'Normal',FIRE:'Fuego',WATER:'Agua',ELECTRIC:'Eléctrico',GRASS:'Planta',ICE:'Hielo',FIGHTING:'Lucha',POISON:'Veneno',GROUND:'Tierra',FLYING:'Volador',PSYCHIC:'Psíquico',BUG:'Bicho',ROCK:'Roca',GHOST:'Fantasma',DRAGON:'Dragón',DARK:'Siniestro',STEEL:'Acero',FAIRY:'Hada'};
export default function SeasonPokedexTypes(){
 const [search,setSearch]=useState(''),[page,setPage]=useState(0);
 const [data,setData]=useState(null),[weeks,setWeeks]=useState({}),[error,setError]=useState(''),[message,setMessage]=useState(''),[saving,setSaving]=useState(false);
 const apply=d=>{setData(d);setWeeks(d.weeks);setPage(0);};
 const matches=(data?.pokemon||[]).filter(p=>!search||String(p.id)===search||p.name.toLowerCase().includes(search.toLowerCase()));
 useEffect(()=>{let active=true;axios.get(API,{withCredentials:true}).then(r=>{if(active)apply(r.data);}).catch(e=>{if(active)setError(e.response?.data?.message||'No se pudo cargar la configuración privada.');});return()=>{active=false;};},[]);
 async function save(e){e.preventDefault();if(!data?.can_edit||saving)return;setSaving(true);setError('');setMessage('');
  try{const r=await axios.put(API,weeks,{withCredentials:true});apply(r.data);setMessage('Desbloqueo de Pokédex guardado.');}
  catch(e){setError(e.response?.data?.message||'No se ha podido guardar.');}finally{setSaving(false);}
 }
 return <form className="season-form season-pokedex-private" onSubmit={save}>
  <h3>Desbloqueo secreto de la Pokédex</h3>
  <p className="season-muted">Solo administradores. Los tipos se acumulan desde su semana de desbloqueo. Configura y guarda antes de iniciar la temporada.</p>
  {error&&<p role="alert" className="season-feedback error">{error}</p>}
  {message&&<p role="status" className="season-feedback">{message}</p>}
  {data?<><fieldset disabled={saving||!data.can_edit}><div className="season-pokedex-grid">{Object.entries(TYPES).map(([code,label])=><label key={code}>{label}<select value={weeks[code]??0} onChange={e=>{setWeeks(old=>({...old,[code]:Number(e.target.value)}));setMessage('');}}><option value={0}>No desbloqueado</option>{[1,2,3,4,5,6].map(w=><option key={w} value={w}>Semana {w}</option>)}</select></label>)}</div></fieldset>
  <div className="season-pokedex-summary">{[1,2,3,4,5,6].map(w=><span key={w}>Semana {w}: {Object.values(weeks).filter(n=>n===w).length} tipos nuevos</span>)}</div>
  <details className="season-pokedex-preview"><summary>Semanas de los Pokémon (configuración guardada)</summary>
  <label>Buscar especie o número<input type="search" value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}}/></label>
  <div className="season-pokedex-table"><table><thead><tr><th>Pokémon</th><th>Desbloqueo</th></tr></thead><tbody>{matches.slice(page*25,(page+1)*25).map(p=><tr key={p.id}><td>#{p.id} {p.name}</td><td>{p.week?'Semana '+p.week:'No desbloqueado'}</td></tr>)}</tbody></table></div>
  <div className="season-pokedex-summary"><button type="button" disabled={page===0} onClick={()=>setPage(v=>v-1)}>Anterior</button><span>{matches.length} especies · Página {page+1} de {Math.max(1,Math.ceil(matches.length/25))}</span><button type="button" disabled={(page+1)*25>=matches.length} onClick={()=>setPage(v=>v+1)}>Siguiente</button></div>
  </details>
  {data.can_edit&&<button type="submit" className="season-save" disabled={saving}>{saving?'Guardando…':'Guardar tipos secretos'}</button>}</>:!error&&<p>Cargando configuración privada…</p>}
 </form>;
}
