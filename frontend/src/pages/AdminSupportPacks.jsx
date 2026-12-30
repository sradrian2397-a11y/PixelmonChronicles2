import {useEffect,useRef,useState} from 'react';
import axios from 'axios';
import {Link} from 'react-router-dom';
import {FaPlus,FaTrash,FaSearch,FaEye,FaArrowUp,FaArrowDown} from 'react-icons/fa';
import {ENV} from '../utils/env.js';
import {SupportCatalog,ItemImage} from '../components/SupportPacks.jsx';
import '../styles/HomeDashboard.scss';
import '../styles/SupportPacksAdmin.scss';
const API=ENV.REACT_APP_BACKEND_URL+'/api/home/admin/support-packs';
const clone=o=>JSON.parse(JSON.stringify(o));

function TextField({label,value,onChange,max=120,multiline=false}){
 const props={className:'dashboard-input',value,maxLength:max,onChange:e=>onChange(e.target.value)};
 return <label>{label}{multiline?<textarea {...props} rows={3}/>:<input {...props}/>}</label>;
}
function IntField({label,value,onChange,min=0,max=999}){
 return <label>{label}<input className="dashboard-input" type="number" step="1" min={min} max={max} value={value??''} onChange={e=>onChange(e.target.value===''?null:e.target.valueAsNumber)}/></label>;
}
function PriceField({value,onChange}){
 // Keep the typed separator (comma or point) while the field is focused.
 // Only canonical integer cents travel to the server.
 const [raw,setRaw]=useState(value==null?'':String(value/100));
 const focused=useRef(false);
 useEffect(()=>{if(!focused.current)setRaw(value==null?'':String(value/100));},[value]);
 return <label>Precio (€)<input className="dashboard-input" type="text" inputMode="decimal" maxLength={8} value={raw}
  onFocus={()=>{focused.current=true;}} onBlur={()=>{focused.current=false;if(value!=null)setRaw(String(value/100));}}
  onChange={e=>{const v=e.target.value;setRaw(v);if(!/^\d{1,4}(?:[.,]\d{0,2})?$/.test(v)){onChange(null);return;}const [integer,fraction='']=v.split(/[.,]/);onChange(Number(integer)*100+Number(fraction.padEnd(2,'0')));}}/></label>;
}

function move(arr,i,delta){const j=i+delta;if(j<0||j>=arr.length)return arr;const copy=[...arr];[copy[i],copy[j]]=[copy[j],copy[i]];return copy;}
function RowActions({index,total,onMove,onRemove}){
 return <div className="pack-row-actions"><button type="button" className="dashboard-secondary" title="Subir" aria-label="Subir" disabled={index===0} onClick={()=>onMove(-1)}><FaArrowUp/></button><button type="button" className="dashboard-secondary" title="Bajar" aria-label="Bajar" disabled={index===total-1} onClick={()=>onMove(1)}><FaArrowDown/></button><button type="button" className="dashboard-secondary pack-delete" title="Eliminar" aria-label="Eliminar" onClick={onRemove}><FaTrash/></button></div>;
}
function ItemEditor({items,onChange}){
 const [query,setQuery]=useState(''),[matches,setMatches]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{
  const c=new AbortController();setError('');setMatches([]);setBusy(false);
  if(query.trim().length<2)return()=>c.abort();
  setBusy(true);
  const timer=setTimeout(()=>axios.get(API+'/items',{params:{q:query.trim()},withCredentials:true,signal:c.signal}).then(({data})=>{if(!c.signal.aborted)setMatches(data);}).catch(()=>{if(!c.signal.aborted)setError('No se pudo buscar; puedes añadir el objeto manualmente.');}).finally(()=>{if(!c.signal.aborted)setBusy(false);}),250);
  return()=>{clearTimeout(timer);c.abort();};
 },[query]);
 const patch=(i,p)=>onChange(items.map((item,j)=>i===j?{...item,...p}:item));
 const add=item=>{if(items.length<80)onChange([...items,{name:item.name,quantity:1,image:item.image}]);};
 return <div className="pack-item-editor">
  <div className="pack-section-heading"><h3>Objetos incluidos</h3><button type="button" className="dashboard-secondary" disabled={items.length>=80} onClick={()=>add({name:'',image:''})}><FaPlus/> Añadir manualmente</button></div>
  <label><FaSearch/> Buscar en el catálogo de tiendas<input className="dashboard-input" value={query} maxLength={80} onChange={e=>setQuery(e.target.value)} placeholder="Ej.: piedra, pan, cristal"/></label>
  {busy&&<p role="status">Buscando…</p>}{error&&<p role="alert">{error}</p>}
  {matches.length>0&&<div className="pack-search-results">{matches.map((m,i)=><button type="button" key={i} className="dashboard-secondary" disabled={items.length>=80} onClick={()=>add(m)}><ItemImage image={m.image}/><span>{m.name}</span><FaPlus/></button>)}</div>}
  {!busy&&query.trim().length>=2&&!matches.length&&!error&&<p className="dashboard-muted">No hay coincidencias.</p>}
  {items.map((item,i)=><div className="pack-item-row" key={i}><ItemImage image={item.image}/><TextField label="Nombre" value={item.name} max={100} onChange={name=>patch(i,{name})}/><IntField label="Cantidad" value={item.quantity} min={1} max={4096} onChange={quantity=>patch(i,{quantity})}/><TextField label="Ruta de la imagen (opcional)" value={item.image} max={250} onChange={image=>patch(i,{image})}/><RowActions index={i} total={items.length} onMove={d=>onChange(move(items,i,d))} onRemove={()=>onChange(items.filter((_,j)=>j!==i))}/></div>)}
  <p className="dashboard-muted">{items.length}/80 objetos. Las imágenes deben estar dentro de /img/ en la web. No se realizan entregas.</p>
 </div>;
}
export default function AdminSupportPacks(){
 const [saved,setSaved]=useState(null),[draft,setDraft]=useState(null),[tab,setTab]=useState('general'),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[reload,setReload]=useState(0),[preview,setPreview]=useState(false);
 useEffect(()=>{
  const c=new AbortController();setLoading(true);setError('');setNotice('');
  axios.get(API,{withCredentials:true,signal:c.signal}).then(({data})=>{if(!c.signal.aborted){setSaved(data);setDraft(clone(data.content));}}).catch(e=>{if(!c.signal.aborted)setError(e.response?.data?.message||'No se pudo cargar el catálogo.');}).finally(()=>{if(!c.signal.aborted)setLoading(false);});
  return()=>c.abort();
 },[reload]);
 const dirty=!!draft&&!!saved&&JSON.stringify(draft)!==JSON.stringify(saved.content);
 useEffect(()=>{
  if(!dirty)return;
  const warn=e=>{e.preventDefault();e.returnValue='';};
  window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
 },[dirty]);
 const i=Number(tab),seasonal=tab!=='general'&&tab!=='supplies';
 const pack=seasonal?draft?.seasonal[i]:draft?.supplies;
 const change=p=>{setDraft(d=>({...d,...p}));setNotice('');};
 const edit=p=>{if(seasonal)change({seasonal:draft.seasonal.map((a,j)=>j===i?{...a,...p}:a)});else change({supplies:{...pack,...p}});};
 async function save(){
  if(!dirty||busy||loading)return;
  setBusy(true);setError('');setNotice('');
  try{
   const {data}=await axios.put(API,{revision:saved.revision,content:draft},{withCredentials:true});
   setSaved(data);setDraft(clone(data.content));setNotice('Cambios guardados. La tienda mostrará el nuevo catálogo al volver a abrirla.');
  }catch(e){setError(e.response?.data?.message||'No se pudo guardar. Tus cambios siguen en el editor.');}
  finally{setBusy(false);}
 }
 function refresh(){if(!dirty||window.confirm('¿Descartar cambios sin guardar?'))setReload(n=>n+1);}
 return <div className="home-content-admin support-admin"><div className="dashboard-shell">
  <header className="home-admin-header"><div><h1>Gestionar packs de apoyo</h1><p className="dashboard-muted">Catálogo informativo. Cambiar precios o artículos no crea pagos ni entregas.</p></div><div><Link className="dashboard-secondary" to="/tiendas/apoyo" onClick={e=>{if(dirty&&!window.confirm('¿Salir sin guardar?'))e.preventDefault();}}>Ver tienda</Link><button type="button" className="dashboard-secondary" disabled={busy||loading} onClick={refresh}>Recargar</button></div></header>
  {error&&<p role="alert" className="dashboard-alert">{error}</p>}{notice&&<p role="status" className="dashboard-muted">{notice}</p>}
  {loading?<p role="status">Cargando catálogo…</p>:draft&&<>
   <nav className="pack-editor-tabs" aria-label="Apartados de los packs">{[{k:'general',name:'General'},...draft.seasonal.map((p,j)=>({k:String(j),name:p.name||'Pack '+(j+1)})),{k:'supplies',name:draft.supplies.name||'Suministros'}].map(t=><button type="button" key={t.k} className={'dashboard-secondary '+(tab===t.k?'pack-active':'')} aria-pressed={tab===t.k} disabled={busy} onClick={()=>setTab(t.k)}>{t.name}</button>)}</nav>
   <section className="dashboard-panel pack-fields" aria-label="Editar apartado"><fieldset disabled={busy}>
    {tab==='general'?<div className="pack-field-grid"><TextField label="Título del catálogo" value={draft.title} onChange={title=>change({title})}/><TextField label="Introducción" value={draft.description} max={1500} multiline onChange={description=>change({description})}/><TextField label="Nota final" value={draft.notes} max={1500} multiline onChange={notes=>change({notes})}/></div>:<>
     <div className="pack-field-grid">
      <TextField label="Nombre" value={pack.name} max={80} onChange={name=>edit({name})}/>
      <TextField label="Distintivo o subtítulo" value={pack.badge} onChange={badge=>edit({badge})}/>
      <PriceField key={tab} value={pack.priceCents} onChange={priceCents=>edit({priceCents})}/>
      {seasonal?<><label>Color<select className="dashboard-input" value={pack.tone} onChange={e=>edit({tone:e.target.value})}><option value="bronze">Bronce</option><option value="blue">Azul</option><option value="gold">Dorado</option></select></label><TextField label="Nombre del almacenamiento" value={pack.storageLabel} max={80} onChange={storageLabel=>edit({storageLabel})}/><IntField label="Espacios del cofre (0 si no aplica)" value={pack.slots} onChange={slots=>edit({slots})}/></>:<><IntField label="Límite semanal propuesto (0 = sin límite)" value={pack.weeklyLimit} max={100} onChange={weeklyLimit=>edit({weeklyLimit})}/><TextField label="Descripción" value={pack.description} max={1500} multiline onChange={description=>edit({description})}/><TextField label="Nota de suministros" value={pack.notes} max={1000} multiline onChange={notes=>edit({notes})}/></>}
     </div>
     {seasonal&&<div className="pack-benefits"><div className="pack-section-heading"><h3>Ventajas</h3><button type="button" className="dashboard-secondary" disabled={pack.features.length>=30} onClick={()=>edit({features:[...pack.features,'']})}><FaPlus/> Añadir ventaja</button></div>{pack.features.map((v,j)=><div className="pack-benefit-row" key={j}><TextField label={'Ventaja '+(j+1)} max={180} value={v} onChange={text=>edit({features:pack.features.map((x,k)=>k===j?text:x)})}/><RowActions index={j} total={pack.features.length} onMove={d=>edit({features:move(pack.features,j,d)})} onRemove={()=>edit({features:pack.features.filter((_,k)=>k!==j)})}/></div>)}</div>}
     <ItemEditor key={tab} items={pack.items} onChange={items=>edit({items})}/>
    </>}
   </fieldset></section>
   <div className="pack-save-bar dashboard-panel"><span>{dirty?'Cambios sin guardar':'Sin cambios pendientes'}</span><div><button type="button" className="dashboard-secondary" onClick={()=>setPreview(v=>!v)}><FaEye/> {preview?'Ocultar vista previa':'Vista previa'}</button><button type="button" className="dashboard-primary" disabled={busy||!dirty} onClick={save}>{busy?'Guardando…':'Guardar todos los cambios'}</button></div></div>
   {preview&&<div className="shop-catalog pack-preview"><SupportCatalog catalog={draft}/></div>}
  </>}
 </div></div>;
}
