import '../styles/AdminDashboard.scss';
import {CurrencyText} from './CurrencyText.jsx';
import {useCallback,useEffect,useRef,useState} from 'react';
import {FaChevronDown,FaChevronUp,FaSyncAlt,FaShoppingBag,FaBoxOpen} from 'react-icons/fa';
import {api,errorText,format} from '../utils/shopClient.js';
import '../styles/GroupedShopOrders.scss';
import '../styles/GachaBatch.scss';

const labels={pending:'Pendiente',processing:'Entregando',partial:'Entrega parcial',completed:'Entregado',review:'Revisión necesaria'};
const typeLabels={item:'Minecraft',manual:'Servicio manual',key:'Llaves'};
function summarize(lines){
 const units=lines.reduce((n,l)=>n+Number(l.units),0);
 const delivered=lines.reduce((n,l)=>n+Number(l.delivered),0);
 const state=lines.some(l=>l.state==='review')?'review':
    lines.every(l=>l.state==='completed')?'completed':
    lines.some(l=>l.state==='processing')?'processing':
    delivered>0?'partial':'pending';
 return {units,delivered,state};
}
function State({state,label}){return <span className={'order-state order-state--'+state}>{label||labels[state]||state}</span>;}
function OrderImage({image}){const [broken,setBroken]=useState(false);useEffect(()=>setBroken(false),[image]);return <span className="order-product-image">{image&&!broken?<img loading="lazy" src={image} alt="" onError={()=>setBroken(true)}/>:<FaBoxOpen aria-hidden="true"/>}</span>;}
function Money({pd,pc}){
 const parts=[Number(pd)>0?format(pd)+' PD':null,Number(pc)>0?format(pc)+' PC':null].filter(Boolean);
 return <span className="order-money"><CurrencyText text={parts.length?parts.join(' · '):'0 PD'}/></span>;
}
export default function GroupedShopOrders({refresh=0}){
 const [page,setPage]=useState(1),[data,setData]=useState(null),[error,setError]=useState(''),[expanded,setExpanded]=useState({});
 const requestVersion=useRef(0);
 const invalidateRequests=useCallback(()=>{requestVersion.current++;},[]);
 const load=useCallback(async()=>{
  const version=++requestVersion.current;
  try{
   const r=await api.get('/orders',{params:{grouped:1,page}});
   if(version!==requestVersion.current)return;
   setData(r.data);setError('');
   if(r.data.page!==page)setPage(r.data.page);
  }catch(e){if(version===requestVersion.current)setError(errorText(e,'No se pudo consultar el historial.'));}
 },[page]);
 useEffect(()=>{setPage(1);},[refresh]);
 useEffect(()=>{load();const t=setInterval(load,10000);return()=>{clearInterval(t);invalidateRequests();};},[load,refresh,invalidateRequests]);
 function changePage(next){setExpanded({});setPage(next);}
 const totalPages=Math.max(1,Math.ceil((data?.total||0)/(data?.pageSize||10)));
 return <section className="grouped-shop-orders">
  <header className="order-history-heading">
   <div><h2>Historial de compras</h2>{data&&<small>{data.total} {data.total===1?'pedido':'pedidos'}</small>}</div>
   <button className="shop-button" type="button" onClick={load}><FaSyncAlt aria-hidden="true"/> Actualizar</button>
  </header>
  {error&&<p className="shop-error" role="alert">{error}</p>}
  {!data&&!error&&<p role="status">Cargando historial…</p>}
  {data&&data.orders.length===0&&<p className="shop-empty">No hay compras registradas.</p>}
  <div className="order-list chron-panel-order-list" key={page} tabIndex={0} role="region" aria-label="Listado de compras">
  {data?.orders.map(order=>{
   const summary=summarize(order.lines),open=Boolean(expanded[order.id]);
   const progress=summary.units>0?Math.min(100,Math.round(summary.delivered/summary.units*100)):0;
   return <article className="order-card" key={order.id}>
    <div className="order-card-main">
     <div className="order-identity">
      <div className="order-icon"><FaShoppingBag aria-hidden="true"/></div>
      <div><strong>Pedido #{order.id.slice(0,8)}</strong><small>{new Date(order.created_at).toLocaleString('es-ES')}</small></div>
     </div>
     <div className="order-progress-block">
      <div className="order-progress-caption"><span>{summary.delivered} / {summary.units} entregados</span><State state={summary.state}/></div>
      <div className="order-progress" role="progressbar" aria-label="Entrega del pedido" aria-valuenow={summary.delivered} aria-valuemin={0} aria-valuemax={summary.units}><i style={{width:progress+'%'}}/></div>
     </div>
     <div className="order-total"><small>Total</small><Money pd={order.pd} pc={order.pc}/></div>
     <button className="shop-button order-detail-button" type="button" aria-expanded={open} aria-controls={'details-'+order.id} onClick={()=>setExpanded(old=>({...old,[order.id]:!open}))}>{open?'Ocultar':'Ver detalles'} {open?<FaChevronUp aria-hidden="true"/>:<FaChevronDown aria-hidden="true"/>}</button>
    </div>
    {open&&<div className="order-detail" id={'details-'+order.id}>
     <div className="shop-table-wrap"><table className="shop-table"><thead><tr><th>Producto</th><th>Entrega</th><th>Subtotal</th><th>Estado</th></tr></thead>
     <tbody>{order.lines.map(line=><tr key={line.line_id}>
      <td><div className="order-product-cell"><OrderImage image={line.image}/><div><strong>{line.name}</strong><small className="shop-table-sub">{typeLabels[line.delivery]} · {line.units} {line.units===1?'unidad':'unidades'}</small></div></div></td>
      <td>{line.delivered} / {line.units}</td><td>{Number(line.subtotal)===0?'Gratis':<CurrencyText text={format(line.subtotal)+' '+line.currency}/>}</td>
      <td><State state={line.state} label={line.delivery==='manual'&&line.state==='processing'?'Reservado por admin':undefined}/></td>
     </tr>)}</tbody></table></div>
    </div>}
   </article>;
  })}
  </div>
  {data&&totalPages>1&&<div className="shop-pagination"><span>Página {data.page} de {totalPages}</span><div><button type="button" disabled={page<=1} onClick={()=>changePage(page-1)}>Anterior</button><button type="button" disabled={page>=totalPages} onClick={()=>changePage(page+1)}>Siguiente</button></div></div>}
 </section>;
}
