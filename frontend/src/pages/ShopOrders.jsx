import {GameName} from '../components/GameLanguage.jsx';
import '../styles/AdminDashboard.scss';
import {PanelPagination,usePanelPagination} from '../components/PanelPagination.jsx';
import GroupedShopOrders from '../components/GroupedShopOrders.jsx';
import {useEffect,useState,useCallback} from 'react';
import {api,errorText} from '../utils/shopClient.js';
import {RewardPreview} from '../components/RewardPreview.jsx';
import ChroniclesModal from '../components/ChroniclesModal.jsx';
const states={pending:'Pendiente',processing:'Entregando',completed:'Entregado',review:'Revisión necesaria'};
export default function ShopOrders({admin=false,refresh=0}){
 return admin?<AdminShopOrders refresh={refresh}/>:<GroupedShopOrders refresh={refresh}/>;
}
function AdminShopOrders({refresh=0}){
 const admin=true;
 const [rows,setRows]=useState([]),[error,setError]=useState(''),[selected,setSelected]=useState(null),[busy,setBusy]=useState(false),[confirmed,setConfirmed]=useState(false);
 const load=useCallback(async()=>{try{const r=await api.get(admin?'/admin/orders':'/orders');setRows(r.data);setError('');}catch(e){setError(errorText(e,'No se pudo consultar el historial.'));}},[admin]);
 useEffect(()=>{load();const t=setInterval(load,10000);return()=>clearInterval(t);},[load,refresh]);
 async function reserve(r){if(busy)return;setBusy(true);try{await api.post('/admin/orders/'+r.line_id+'/reserve',{});await load();}catch(e){setError(errorText(e));}finally{setBusy(false);}}
 async function complete(e){e.preventDefault();if(!confirmed||busy)return;setBusy(true);try{await api.post('/admin/orders/'+selected.line_id+'/complete',{confirmed:true});setSelected(null);await load();}catch(e){setError(errorText(e));}finally{setBusy(false);}}
 const paging=usePanelPagination(rows,20,refresh);
 return <section className="chron-panel-order-panel"><div className="shop-results-bar"><h2>{admin?'Entregas pendientes':'Historial de compras'}</h2><button className="shop-button" type="button" onClick={load}>Actualizar</button></div>
 {error&&<p className="shop-error" role="alert">{error}</p>}
 <div className="shop-table-wrap chron-panel-order-list" ref={paging.ref} role="region" aria-label="Entregas pendientes" tabIndex={0}><table className="shop-table"><thead><tr><th>Compra</th>{admin&&<th>Jugador</th>}<th>Producto</th><th>Entrega</th><th>Estado</th>{admin&&<th>Acciones</th>}</tr></thead><tbody>{paging.visible.map(r=><tr key={r.line_id}><td><small>{new Date(r.created_at).toLocaleString('es-ES')}</small><small className="shop-table-sub">{r.id.slice(0,8)}</small></td>{admin&&<td>{r.minecraft_name}<small className="shop-table-sub">{r.delivery_verified===false?'Pendiente de verificar':r.online?'Conectado':'Desconectado'}</small></td>}<td><GameName row={r}/><small className="shop-table-sub">{r.delivery==='manual'?'Servicio manual':r.delivery==='key'?'Llaves':'Minecraft'}</small></td><td>{r.delivered} / {r.units}</td><td><span className={'shop-tag '+(r.state==='completed'?'shop-tag-available':'')}>{r.delivery==='manual'&&r.state==='processing'?'Reservado por admin':states[r.state]}</span></td>{admin&&<td>{r.delivery==='manual'&&r.state==='pending'?<button className="shop-button" type="button" disabled={!r.online||busy} onClick={()=>reserve(r)}>Reservar servicio</button>:r.delivery==='manual'&&r.state==='processing'?<button className="shop-button" type="button" disabled={!r.online||!r.reservedByMe||busy} onClick={()=>{setSelected(r);setConfirmed(false);}}>Confirmar entrega</button>:r.state==='review'?'No repetir sin revisar':'Automática'}</td>}</tr>)}</tbody></table>{!rows.length&&<p className="shop-empty">No hay {admin?'entregas pendientes':'compras registradas'}.</p>}</div>
 <PanelPagination paging={paging} total={rows.length} label="entregas"/>
 {selected&&<ChroniclesModal title="Confirmar servicio" busy={busy} onClose={()=>setSelected(null)} onSubmit={complete} footer={<><button type="button" disabled={busy} onClick={()=>setSelected(null)}>Cancelar</button><button type="submit" className="btn-confirm" disabled={!confirmed||busy}>Confirmar entrega</button></>}><p>{selected.minecraft_name}</p><RewardPreview image={selected.image}><strong>{selected.name}</strong><small>×{selected.units}</small></RewardPreview><label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> He realizado el servicio en Minecraft con el jugador conectado.</label>{error&&<p role="alert">{error}</p>}</ChroniclesModal>}
 </section>;
}
