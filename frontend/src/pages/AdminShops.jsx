import ShopOrders from './ShopOrders.jsx';
import {matchesCategory,categoryOptions} from '../utils/shopCategories.js';
import {useEffect,useRef,useState} from 'react';
import {FaFilter,FaPlus,FaSearch,FaUndo,FaBoxOpen,FaTrash} from 'react-icons/fa';
import axios from 'axios';
import {CurrencyText} from '../components/CurrencyText.jsx';
import ChroniclesModal from '../components/ChroniclesModal.jsx';
import {api,errorText,format,normalized,unique} from '../utils/shopClient.js';
import {ENV} from '../utils/env.js';
import '../styles/Shops.scss';
import '../styles/AdminShopProducts.scss';
import artwork from '../utils/shopArtwork.json';
import GachaImagePicker,{imageCategories} from '../components/GachaImagePicker.jsx';
import '../styles/AdminDashboard.scss';
import '../styles/AdminShopLayout.scss';
const ARTWORK_CATEGORY='all';
function orderedComponents(v){
 if(Array.isArray(v))return v.map(orderedComponents);
 if(v!==null&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,orderedComponents(v[k])]));
 return v;
}
function itemArtwork(row,liveFiles){
 const components=typeof row.components==='string'?JSON.parse(row.components):row.components||{};
 const fn=artwork.items[row.registry_id+'|'+JSON.stringify(orderedComponents(components))];
 const old=row.shop_image||(fn?'/img/shops/artwork/'+fn:'');
 const image=liveFiles.find(i=>i.path===old);
 return image?.aliasOf||image?.path||row.shop_image||'';
}
const PAGE=20, defaults={q:'',shop:'',category:'',status:'',week:'',check:''};
const emptyProduct=shopId=>({shop_id:shopId,name:'',description:'',category:'',subcategory:'',registry_id:'',components:'{}',image:'',price:'',discount5:'',discount10:'',unlock_week:1,active:false,player_limit:'',delivery:'item'});
const integerOrNull=v=>v===''||v==null?null:Number(v);
const editProduct=p=>({...p,registry_id:p.registry_id||'',components:JSON.stringify(p.components||{},null,2),price:p.price??'',discount5:p.discount5??'',discount10:p.discount10??'',player_limit:p.player_limit??''});
function ProductEditor({product,shops,categories,onClose,onSaved}){
 const [form,setForm]=useState(product.id?editProduct(product):product),[busy,setBusy]=useState(false),[error,setError]=useState(''),[query,setQuery]=useState(''),[found,setFound]=useState([]),[finding,setFinding]=useState(false),[searched,setSearched]=useState(false),[imgCategory,setImgCategory]=useState(ARTWORK_CATEGORY),[images,setImages]=useState([]),[imgError,setImgError]=useState('');
 const [preview,setPreview]=useState(null),[previewBusy,setPreviewBusy]=useState(false);
 const lockedIdentity=Boolean(product.id&&product.delivery==='item'&&product.delivery_verified)||Boolean(product.move_generation);
 const update=(field,value)=>setForm(f=>({...f,[field]:value}));
 useEffect(()=>{setPreview(null);if(form.delivery!=='item'||!form.registry_id){setPreviewBusy(false);return;}
  let active=true;setPreviewBusy(true);
  const t=setTimeout(()=>api.post('/admin/item-preview',{registry_id:form.registry_id,components:form.components}).then(r=>{if(active)setPreview({command:r.data.command});}).catch(e=>{if(active)setPreview({error:errorText(e,'No se pudo verificar el objeto.')});}).finally(()=>{if(active)setPreviewBusy(false);}),250);
  return()=>{active=false;clearTimeout(t);};
 },[form.registry_id,form.components,form.delivery]);
 useEffect(()=>{let active=true;setImages([]);setImgError('');axios.get(ENV.REACT_APP_BACKEND_URL+'/api/upload/catalog',{withCredentials:true}).then(r=>{if(active)setImages(Array.isArray(r.data)?r.data:[]);}).catch(()=>{if(active)setImgError('No se pudieron cargar las imágenes.');});return()=>{active=false;};},[]);
 async function search(){if(query.trim().length<2||finding)return;setFinding(true);setError('');try{const r=await api.get('/admin/items',{params:{q:query}});setFound(r.data);setSearched(true);}catch(e){setError(errorText(e,'No se pudo consultar la Pokédex.'));}finally{setFinding(false);}}
 function selectItem(row){setForm(p=>({...p,name:row.name,description:(row.description||'').slice(0,1000),registry_id:row.registry_id,components:JSON.stringify(row.components||{},null,2),image:itemArtwork(row,images)||(row.registry_id.startsWith('pixelmon:')?'':(row.image?('/'+row.image.replace(/^\/+/,'')):'')),delivery:'item'}));setFound([]);setQuery('');setSearched(false);}
 async function save(e){e.preventDefault();if(busy)return;setBusy(true);setError('');
  try{const p={...form,shop_id:Number(form.shop_id),unlock_week:Number(form.unlock_week),price:integerOrNull(form.price),discount5:integerOrNull(form.discount5),discount10:integerOrNull(form.discount10),player_limit:integerOrNull(form.player_limit)};
   const r=product.id?await api.put('/admin/products/'+product.id,p):await api.post('/admin/products',p);await onSaved(r.data.message);
  }catch(e){setError(errorText(e,'No se pudo guardar el producto.'));}finally{setBusy(false);}
 }
 return <ChroniclesModal title={product.id?'Editar producto: '+product.name:'Añadir producto'} size="wide" busy={busy} onClose={onClose} onSubmit={save} footer={<><button type="button" onClick={onClose} disabled={busy}>Cancelar</button><button type="submit" className="btn-confirm" disabled={busy}>Guardar producto</button></>}>
  <div className="shop-modal-fields">
   {error&&<p className="chronicles-modal-error" role="alert">{error}</p>}
   <label>Tienda<select required value={form.shop_id} onChange={e=>update('shop_id',e.target.value)}>{shops.map(s=><option key={s.id} value={s.id}>{s.name} ({s.currency})</option>)}</select></label>
   {!lockedIdentity&&<div><label>Buscar objeto en la Pokédex<div className="shop-inline"><input value={query} placeholder="Ej. Poké Ball, piedra…" onChange={e=>setQuery(e.target.value)}/><button type="button" disabled={finding||query.trim().length<2} onClick={search}><FaSearch/> Buscar</button></div></label>
   {found.length>0&&<div className="shop-picker-list">{found.map((v,i)=><button type="button" key={i} onClick={()=>selectItem(v)}>{v.name}<small>{v.registry_id}</small></button>)}</div>}{searched&&!found.length&&<small>Sin resultados.</small>}</div>}
   <label>Nombre<input required maxLength={200} value={form.name} onChange={e=>update('name',e.target.value)}/></label>
   <div className="shop-form-grid"><label>Categoría<input required list="shop-category-options" maxLength={100} value={form.category} onChange={e=>update('category',e.target.value)}/><datalist id="shop-category-options">{categories.map(c=><option key={c} value={c}/>)}</datalist></label><label>Subcategoría<input maxLength={100} value={form.subcategory} onChange={e=>update('subcategory',e.target.value)}/></label></div>
   <label>Descripción<textarea rows={2} maxLength={1000} value={form.description} onChange={e=>update('description',e.target.value)}/></label>
   <label>Entrega<select disabled={lockedIdentity} value={form.delivery} onChange={e=>setForm(f=>({...f,delivery:e.target.value,...(e.target.value!=='item'?{discount5:'',discount10:''}:{})}))}><option value="item">Objeto (automática)</option><option value="manual">Servicio manual</option><option value="key">Llave</option></select></label>
   {form.delivery==='item'&&<><label>Identificador de Minecraft<input readOnly={lockedIdentity} value={form.registry_id} onChange={e=>update('registry_id',e.target.value)} placeholder="pixelmon:potion"/></label><details><summary>Componentes del objeto</summary><label>JSON<textarea readOnly={lockedIdentity} rows={3} value={form.components} onChange={e=>update('components',e.target.value)}/></label></details>
   {previewBusy?<small>Comprobando identidad…</small>:preview?.command?<div><small>Entrega verificada</small><code style={{display:'block',overflowWrap:'anywhere'}}>{preview.command}</code></div>:preview?.error?<small className="chronicles-modal-error" role="status">{preview.error}</small>:null}
   </>}
   <div className="shop-form-grid"><label>Precio ({shops.find(s=>s.id===Number(form.shop_id))?.currency||'PD'})<input type="number" min="1" max="1000000000" required={form.active} value={form.price} onChange={e=>update('price',e.target.value)}/>{product.npc_price!=null&&<small>Precio NPC: {format(product.npc_price)} PD</small>}</label><label>Semana de desbloqueo<select value={form.unlock_week} onChange={e=>update('unlock_week',e.target.value)}>{[1,2,3,4,5,6].map(n=><option key={n} value={n}>Semana {n}</option>)}</select></label></div>
   {form.delivery==='item'&&<div className="shop-form-grid"><label>Descuento pack 5 (%)<input type="number" min="0" max="50" placeholder="Vacío = sin pack" value={form.discount5} onChange={e=>update('discount5',e.target.value)}/></label><label>Descuento pack 10 (%)<input type="number" min="0" max="50" placeholder="Vacío = sin pack" value={form.discount10} onChange={e=>update('discount10',e.target.value)}/></label></div>}
   <label>Límite individual de unidades (opcional)<input type="number" min="1" max="1000000" placeholder="Ilimitado" value={form.player_limit} onChange={e=>update('player_limit',e.target.value)}/></label>
   <label>Biblioteca de imágenes<select value={imgCategory} onChange={e=>setImgCategory(e.target.value)}><option value="all">Todas</option>{Object.entries(imageCategories).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
   <GachaImagePicker category={imgCategory} value={form.image} onSelect={v=>update('image',v)} catalog={images}/>
   {imgError&&<small>{imgError}</small>}
   <div className="shop-inline"><label>Ruta de imagen<input value={form.image} onChange={e=>update('image',e.target.value)} placeholder="/img/pixelmon/…"/></label>{form.image&&<img className="shop-admin-preview" src={form.image} alt="Vista previa" onError={e=>e.currentTarget.style.visibility='hidden'} onLoad={e=>e.currentTarget.style.visibility='visible'}/>}</div>
   <label className="shop-check"><input type="checkbox" checked={form.active} onChange={e=>update('active',e.target.checked)}/> Publicar producto</label>
  </div>
 </ChroniclesModal>;
}
function StoreEditor({store,onClose,onSaved}){
 const [form,setForm]=useState(store),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const change=(name,value)=>setForm(f=>({...f,[name]:value}));
 async function save(e){e.preventDefault();if(busy)return;setBusy(true);setError('');try{const r=store.id?await api.put('/admin/stores/'+store.id,form):await api.post('/admin/stores',form);await onSaved(r.data.message);}catch(e){setError(errorText(e));}finally{setBusy(false);}}
 return <ChroniclesModal title={store.id?'Editar tienda':'Nueva tienda de mod'} onClose={onClose} onSubmit={save} busy={busy} footer={<><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button type="submit" className="btn-confirm" disabled={busy}>Guardar tienda</button></>}><div className="shop-modal-fields">
 {error&&<p className="chronicles-modal-error" role="alert">{error}</p>}
 <label>Nombre<input required maxLength={100} value={form.name} onChange={e=>change('name',e.target.value)}/></label><label>Descripción<textarea maxLength={500} value={form.description} onChange={e=>change('description',e.target.value)}/></label><label>Moneda<input readOnly value={form.currency==='PD'?'Pokédólares':'Pokécoins'}/></label><label className="shop-check"><input type="checkbox" checked={form.active} onChange={e=>change('active',e.target.checked)}/> Tienda visible</label>
 </div></ChroniclesModal>;
}
function CatalogThumb({product}){
 const [failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[product.image]);
 return <span className="shop-admin-thumb">{product.image&&!failed?
  <img src={product.image} alt="" loading="lazy" decoding="async" onError={()=>setFailed(true)}/>:<FaBoxOpen aria-label="Sin imagen"/>}</span>;
}
export default function AdminShops(){
 const [data,setData]=useState(null),[error,setError]=useState(''),[message,setMessage]=useState(''),[tab,setTab]=useState('products'),[editing,setEditing]=useState(null),[storeEdit,setStoreEdit]=useState(null),[filters,setFilters]=useState(defaults),[page,setPage]=useState(1),[preview,setPreview]=useState('');
 const [deleteTarget,setDeleteTarget]=useState(null),[deleteBusy,setDeleteBusy]=useState(false),[deleteError,setDeleteError]=useState('');
 async function confirmDelete(e){
  e.preventDefault();if(deleteBusy||!deleteTarget)return;
  setDeleteBusy(true);setDeleteError('');
  try{
   const r=await api.delete('/admin/products/'+deleteTarget.id);
   setData(old=>({...old,products:old.products.filter(p=>p.id!==deleteTarget.id)}));
   setDeleteTarget(null);await saved(r.data.message);
  }catch(e){setDeleteError(errorText(e,'No se pudo eliminar el producto.'));}
  finally{setDeleteBusy(false);}
 }
 useEffect(()=>{let active=true;api.get('/admin').then(r=>{if(active)setData(r.data);}).catch(e=>{if(active)setError(errorText(e));});return()=>{active=false;};},[]);
 async function saved(text){setEditing(null);setStoreEdit(null);setMessage(text);setError('');try{const r=await api.get('/admin');setData(r.data);}catch(e){setError('Cambios guardados. Recarga la página para consultar el catálogo actualizado.');}}
 function change(name,value){setFilters(f=>({...f,[name]:value,...(name==='shop'?{category:''}:{})}));setPage(1);}
 const rows=data?.products||[],shopRows=rows.filter(p=>!filters.shop||p.shop_id===Number(filters.shop));
 const categories=categoryOptions(shopRows);
 const available=p=>preview?Boolean(p.active&&p.shop_active&&p.price>0&&p.unlock_week<=Number(preview)):p.available;
 const filtered=shopRows.filter(p=>(!filters.q||normalized([p.name,p.registry_id,p.category].join(' ')).includes(normalized(filters.q)))&&(matchesCategory(p,filters.category))&&(!filters.week||p.unlock_week===Number(filters.week))&&(!filters.status||(filters.status==='draft'?!p.active:filters.status==='published'?p.active:filters.status==='available'?available(p):p.active&&!available(p)))&&(!filters.check||(filters.check==='image'?!p.image:filters.check==='price'?!p.price:p.delivery==='item'&&!p.registry_id)));
 const pages=Math.max(1,Math.ceil(filtered.length/PAGE)),current=Math.min(page,pages);
 const productScroll=useRef(null);
 useEffect(()=>{const list=productScroll.current;if(list)list.scrollTop=0;},[current,filters,preview,tab]);
 const select=(label,name,opts)=><label>{label}<select value={filters[name]} onChange={e=>change(name,e.target.value)}><option value="">Todos</option>{opts.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>;
 return <div className={'shop-page'+(tab==='products'?' admin-shop-catalog':'')}><section className="shop-shell shop-admin"><header className="shop-header"><div><h1>Administración de tiendas</h1><div className="shop-muted">Pixelmon Chronicles 2</div></div>{data&&tab!=='orders'&&<div className="shop-header-actions"><button type="button" className="shop-primary" onClick={()=>tab==='products'?setEditing(emptyProduct(Number(filters.shop)||data.shops[0].id)):setStoreEdit({name:'',description:'',currency:'PD',active:true})}><FaPlus/> {tab==='products'?'Añadir producto':'Nueva tienda'}</button></div>}</header>
 {error&&<p role="alert" className="shop-error">{error}</p>}{message&&<p role="status" className="shop-notice">{message}</p>}
 {!data?<p>{error?'':'Cargando catálogo…'}</p>:<>
 <div className="shop-tabs"><button type="button" className={tab==='products'?'selected':''} onClick={()=>setTab('products')}>Productos ({rows.length})</button><button type="button" className={tab==='stores'?'selected':''} onClick={()=>setTab('stores')}>Tiendas ({data.shops.length})</button><button type="button" className={tab==='orders'?'selected':''} onClick={()=>setTab('orders')}>Pedidos</button></div>
 {tab==='orders'?<ShopOrders admin/>:tab==='stores'?<div className="shop-table-wrap"><table className="shop-table"><thead><tr><th>Tienda</th><th>Moneda</th><th>Productos publicados</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{data.shops.map(s=><tr key={s.id}><td>{s.name}</td><td>{s.currency}</td><td>{rows.filter(p=>p.shop_id===s.id&&p.active).length}</td><td>{s.active?'Visible':'Oculta'}</td><td><button type="button" onClick={()=>setStoreEdit(s)}>Editar</button></td></tr>)}</tbody></table></div>:<div className="shop-layout admin-shop-layout"><aside className="shop-filters"><h2><FaFilter/> Filtros</h2><label>Buscar<input type="search" value={filters.q} onChange={e=>change('q',e.target.value)} placeholder="Nombre o identificador…"/></label>
 {select('Tienda','shop',data.shops.map(s=>[s.id,s.name]))}{select('Categoría','category',categories.map(c=>[c,c]))}{select('Estado','status',[['published','Publicados'],['draft','Borradores'],['available','Disponibles'],['locked','Bloqueados']])}{select('Semana','week',[1,2,3,4,5,6].map(n=>[n,'Semana '+n]))}{select('Revisar','check',[['image','Sin imagen'],['price','Sin precio'],['registry','Sin identificador']])}
 <button type="button" className="shop-primary" onClick={()=>{setFilters(defaults);setPage(1);}}><FaUndo/> Restablecer filtros</button></aside><div className="shop-results admin-shop-results"><div className="shop-results-bar"><span>{filtered.length} productos</span><label>Vista previa de semana<select value={preview} onChange={e=>setPreview(e.target.value)}><option value="">Temporada real</option>{[1,2,3,4,5,6].map(n=><option key={n} value={n}>Semana {n}</option>)}</select></label></div>
 <div className="shop-table-wrap admin-shop-table" ref={productScroll} tabIndex={0} role="region" aria-label="Listado de productos"><table className="shop-table"><thead><tr><th>Producto</th><th>Tienda</th><th>Precio</th><th>Semana</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{filtered.slice((current-1)*PAGE,current*PAGE).map(p=><tr key={p.id}><td><div className="shop-admin-product-cell"><CatalogThumb product={p}/><div><strong>{p.name}</strong><small className="shop-table-sub">{p.category}</small></div></div></td><td>{p.shop_name}</td><td>{p.price!=null?<CurrencyText text={format(p.price)+' '+p.currency}/>:'—'}</td><td>{p.unlock_week}</td><td><span className={'shop-tag '+(available(p)?'shop-tag-available':'')}>{!p.active?'Borrador':available(p)?'Disponible':'Bloqueado'}</span></td><td><div className="shop-admin-product-actions"><button type="button" onClick={()=>setEditing(p)}>Editar</button><button type="button" className="shop-admin-delete" onClick={()=>{setDeleteError('');setDeleteTarget(p);}}><FaTrash aria-hidden="true"/> Eliminar</button></div></td></tr>)}</tbody></table>{!filtered.length&&<p className="shop-empty">No se han encontrado productos.</p>}</div>
 <div className="shop-pagination"><span>Página {current} de {pages}</span><div><button type="button" disabled={current===1} onClick={()=>setPage(current-1)}>Anterior</button><button type="button" disabled={current===pages} onClick={()=>setPage(current+1)}>Siguiente</button></div></div></div></div>}
 {deleteTarget&&<ChroniclesModal title="Eliminar producto" size="small" busy={deleteBusy} onClose={()=>setDeleteTarget(null)} onSubmit={confirmDelete} footer={<><button type="button" disabled={deleteBusy} onClick={()=>setDeleteTarget(null)}>Cancelar</button><button type="submit" className="shop-admin-delete" disabled={deleteBusy}><FaTrash aria-hidden="true"/> {deleteBusy?'Eliminando…':'Eliminar producto'}</button></>}>
 <div className="shop-admin-product-cell"><CatalogThumb product={deleteTarget}/><div><strong>{deleteTarget.name}</strong><small className="shop-table-sub">{deleteTarget.shop_name}</small></div></div>
 <p>Se eliminará del catálogo. Los productos con compras registradas y las llaves deben despublicarse en lugar de eliminarse.</p>
 {deleteError&&<p className="chronicles-modal-error" role="alert">{deleteError}</p>}
 </ChroniclesModal>}
 {editing&&<ProductEditor product={editing} shops={data.shops} categories={unique(rows.map(p=>p.category))} onClose={()=>setEditing(null)} onSaved={saved}/>}
 {storeEdit&&<StoreEditor store={storeEdit} onClose={()=>setStoreEdit(null)} onSaved={saved}/>}
 </>}
 </section></div>;
}
