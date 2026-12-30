import {GameLanguageSwitch,GameName} from '../components/GameLanguage.jsx';
import shopPreviewNotes from '../utils/shopPreviewNotes.json';
import {gameTerms,useGameLanguage} from '../utils/gameLanguage.js';
import ShopOrders from './ShopOrders.jsx';
import PurchaseConfirmation from '../components/PurchaseConfirmation.jsx';
import {matchesCategory,categoryOptions} from '../utils/shopCategories.js';
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {useCartToast} from '../components/CartToasts.jsx';
import {CurrencyText,currencyClass} from '../components/CurrencyText.jsx';
import {Link,useParams,useNavigate} from 'react-router-dom';
import SupportPacks from '../components/SupportPacks.jsx';
import {orderedStores,SUPPORT_STORE_CODE} from '../utils/supportPacks.mjs';
import {reducedMotion} from '../utils/navigationMotion.mjs';
import {FaBoxOpen,FaGift,FaFilter,FaLock,FaRegStar,FaStar,FaShoppingCart,FaShoppingBag,FaSearch,FaTrash,FaUndo} from 'react-icons/fa';
import {api,format,errorText,packSizes,packCost,normalized,types,canAfford,unique} from '../utils/shopClient.js';
import '../styles/Shops.scss';
import '../styles/ChroniclesRewardsCart.scss';
const INITIAL={q:'',category:'',sub:'',availability:'',week:'',min:'',max:'',format:'',discount:false,favorites:false,affordable:false,type:'',moveCategory:'',generation:'',evolution:'',sort:'available'};
const PAGE=24;
function cartKey(){try{return 'chronicles-cart-v1-'+JSON.parse(localStorage.getItem('user'))?.id;}catch{return 'chronicles-cart-v1-anonymous';}}
function readCart(key){try{const arr=JSON.parse(localStorage.getItem(key));return Array.isArray(arr)?arr.filter(x=>x&&Number.isInteger(x.id)&&[1,5,10].includes(x.size)&&Number.isInteger(x.qty)&&x.qty>0&&x.qty<=Math.floor(2000/x.size)).slice(0,200):[];}catch{return [];}}
function Select({label,value,onChange,options,placeholder='Todos'}){
  return <label>{label}<select value={value} onChange={e=>onChange(e.target.value)}><option value="">{placeholder}</option>{options.map(x=>typeof x==='object'?<option key={x.value} value={x.value}>{x.label}</option>:<option key={x} value={x}>{x}</option>)}</select></label>;
}
function ProductImage({image,name}){const [broken,setBroken]=useState(false);useEffect(()=>setBroken(false),[image]);return <div className={"shop-image"+(image?.startsWith('/img/shops/minecraft/')||image?.startsWith('/img/shops/mods/')?' shop-image-pixel':'')} title={shopPreviewNotes[image]||undefined} data-missing-shop-image={broken&&image?image:undefined}>{image&&!broken?<img loading="lazy" src={image} alt={name} onError={()=>setBroken(true)}/>:<FaBoxOpen aria-label="Sin imagen" />}</div>;}
const purchaseAllowance=p=>p?.weeklyPurchase||p?.seasonPurchase||null;
function Product({p,add,favorite,favoriteBusy,cartUnits=0}){
  const [size,setSize]=useState(1),[quantity,setQuantity]=useState("1");
  const sizes=packSizes(p);const selected=p.available&&sizes.includes(size)?size:1;
  const allowance=purchaseAllowance(p),qty=Number(quantity),remaining=allowance?Math.max(0,allowance.remaining-cartUnits):null,max=Math.min(Math.floor(2000/selected),remaining==null?Infinity:Math.floor(remaining/selected)),valid=Number.isInteger(qty)&&qty>=1&&qty<=max;
  useEffect(()=>{setQuantity(v=>String(Math.max(1,Math.min(max,Math.floor(Number(v)||1)))));},[max]);
  return <article className={'shop-product '+(!p.available?'shop-locked':'')}>
    <div className="shop-product-top"><span className="shop-tag">{p.available?(remaining===0?'Límite alcanzado':'Disponible'):<><FaLock/> Semana {p.unlock_week}</>}</span><button type="button" className="shop-favorite" aria-label={p.favorite?'Quitar de favoritos':'Añadir a favoritos'} aria-pressed={p.favorite} disabled={favoriteBusy} onClick={()=>favorite(p)}>{p.favorite?<FaStar/>:<FaRegStar/>}</button></div>
    <div className="shop-product-main">
      <ProductImage image={p.image} name={p.name}/>
      <div className="shop-product-info">
        <strong className="shop-product-name"><GameName row={p}/></strong>
        <small className="shop-muted">{p.category}{p.subcategory?' · '+p.subcategory:''}</small>
        {p.description&&<p className="shop-description">{p.description}</p>}
        {p.weeklyPurchase&&<p className="shop-description"><strong>{Math.min(p.weeklyPurchase.purchased,p.weeklyPurchase.limit)}/{p.weeklyPurchase.limit} comprados esta semana</strong> · {remaining} disponibles{cartUnits>0?' ('+cartUnits+' en el carrito)':''}. Reinicio: lunes.</p>}
        {p.seasonPurchase&&<p className="shop-description"><strong>{p.seasonPurchase.purchased}/{p.seasonPurchase.limit} comprados esta temporada</strong> · {remaining} disponibles{cartUnits>0?' ('+cartUnits+' en el carrito)':''}.</p>}
        {p.honor_ball_bonus&&<p className="shop-description"><FaGift aria-hidden="true"/> 1 Honor Ball de regalo por cada 5 Poké Balls normales del mismo pedido.</p>}
      </div>
    </div>
    <div className="shop-purchase-panel">
      {p.available&&sizes.length>1&&<div className="shop-pack" aria-label="Formato de compra">{sizes.map(n=><button type="button" className={selected===n?'selected':''} key={n} onClick={()=>{setSize(n);setQuantity(v=>String(Math.min(Math.floor(2000/n),Math.max(1,Number(v)||1))));}} aria-pressed={selected===n}>×{n}{n!==1&&<small> −{p['discount'+n]}%</small>}</button>)}</div>}
      <div className="shop-purchase-row">
        <div className="shop-cost"><small>{p.available&&valid&&qty>1?'Total':'Precio'}</small><strong className={currencyClass(p.currency)}>{format(packCost(p,selected)*(p.available&&valid?qty:1))} <span>{p.currency}</span></strong></div>
        {p.available&&max>0&&<div className="shop-quantity-box">
          <span>{selected===1?'Cantidad':'Packs'}</span>
          <div className="shop-stepper">
            <button type="button" aria-label={'Reducir cantidad de '+p.name} disabled={!valid||qty<=1} onClick={()=>setQuantity(String(qty-1))}>−</button>
            <input aria-label={'Cantidad de '+p.name} type="number" inputMode="numeric" min="1" max={max} value={quantity} onChange={e=>setQuantity(e.target.value)} onBlur={()=>{if(!valid)setQuantity(String(Math.max(1,Math.min(max,Math.floor(Number(quantity)||1)))));}}/>
            <button type="button" aria-label={'Aumentar cantidad de '+p.name} disabled={!valid||qty>=max} onClick={()=>setQuantity(String(qty+1))}>+</button>
          </div>
          {selected!==1&&valid&&<small>{format(qty*selected)} unidades</small>}
        </div>}
      </div>
      <button className="shop-primary shop-add-product" type="button" onClick={()=>add(p,selected,qty)} disabled={!p.available||!valid}>{p.available?(max===0?'Límite alcanzado':<><FaShoppingCart/> Añadir al carrito</>):<><FaLock/> Bloqueado</>}</button>
    </div>
  </article>;
}
export default function Shops({cartOnly=false}){
  const lang=useGameLanguage();
  const notifyAdded=useCartToast();
  const {shopCode}=useParams();const navigate=useNavigate();const transitionRef=useRef(null),commitRef=useRef(null),transitionEpoch=useRef(0);const [data,setData]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busyFav,setBusyFav]=useState(null);
  const [filters,setFilters]=useState(INITIAL),[page,setPage]=useState(1);
  const [filtersOpen,setFiltersOpen]=useState(false);const listRef=useRef(null);const [key]=useState(cartKey),[cart,setCart]=useState(()=>readCart(key));
  const cartRef=useRef(cart);
  useLayoutEffect(()=>{cartRef.current=cart;},[cart]);
  useEffect(()=>{let active=true;const load=()=>api.get('/').then(r=>{if(active){setData(r.data);setError('');}}).catch(e=>{if(active)setError(errorText(e));});load();const interval=setInterval(()=>{if(document.visibilityState==='visible')load();},60000);window.addEventListener('focus',load);return()=>{active=false;clearInterval(interval);window.removeEventListener('focus',load);};},[]);
  const [quote,setQuote]=useState(null),[quoteError,setQuoteError]=useState('');
  const pendingKey=key+'-pending';
  const [pending,setPending]=useState(()=>{try{return JSON.parse(localStorage.getItem(pendingKey))||null;}catch{return null;}});
  const [buying,setBuying]=useState(false),[historyRefresh,setHistoryRefresh]=useState(0);
  const [confirmation,setConfirmation]=useState(null);
  const purchaseInFlight=useRef(false);
  const quoteReady=Boolean(data?.checkoutEnabled&&quote?.checkoutEnabled&&quote?.quote&&quote.cartJSON===JSON.stringify(cart)&&!quoteError&&cart.length);
  const confirmationValid=Boolean(confirmation&&quoteReady&&confirmation.quote===quote?.quote&&confirmation.cartJSON===quote?.cartJSON&&!pending);
  function openPurchase(){
    if(purchaseInFlight.current||buying)return;
    if(pending){purchase(pending);return;}
    if(quoteReady)setConfirmation(quote);
  }
  async function purchase(recovery=null){
    if(purchaseInFlight.current||buying||(!recovery&&!confirmationValid))return;
    purchaseInFlight.current=true;
    let payload=recovery;
    if(!payload){
      try{payload={requestId:window.crypto.randomUUID(),lines:JSON.parse(confirmation.cartJSON),quote:confirmation.quote};localStorage.setItem(pendingKey,JSON.stringify(payload));setPending(payload);}catch{purchaseInFlight.current=false;setConfirmation(null);setNotice('No es posible guardar la referencia de compra en este navegador.');return;}
    }
    setBuying(true);setNotice('');
    try{const r=await api.post('/cart/checkout',payload);localStorage.removeItem(pendingKey);setPending(null);setCart([]);setNotice('Compra registrada: '+r.data.id.slice(0,8)+'. Las entregas pendientes aparecen en el historial.');setHistoryRefresh(n=>n+1);window.dispatchEvent(new Event('chronicles:wallet-changed'));api.get('/').then(r=>setData(r.data)).catch(()=>{});}
    catch(e){if(e.response&&[400,403,409,415].includes(e.response.status)&&!e.response?.data?.retryable){localStorage.removeItem(pendingKey);setPending(null);setNotice(errorText(e));api.get('/').then(r=>setData(r.data)).catch(()=>{});}else setNotice('No se pudo confirmar la respuesta. Pulsa Recuperar compra sin modificar el carrito.');}
    finally{purchaseInFlight.current=false;setBuying(false);setConfirmation(null);}
  }
  const purchaseLimits=data?.products.filter(p=>purchaseAllowance(p)).map(p=>p.id+':'+purchaseAllowance(p).remaining).join('|');
  useEffect(()=>{setQuote(null);setQuoteError('');if(!cartOnly||!cart.length)return;
    let active=true;
    const t=setTimeout(()=>api.post('/cart/quote',{lines:cart}).then(r=>{if(active)setQuote({...r.data,cartJSON:JSON.stringify(cart)});}).catch(e=>{if(active)setQuoteError(errorText(e,'No se pudo comprobar el carrito.'));}),250);
    return()=>{active=false;clearTimeout(t);};
  },[cart,cartOnly,data?.season.status,data?.season.progression_week,purchaseLimits]);
  useLayoutEffect(()=>{setFilters(INITIAL);setPage(1);},[shopCode]);
  useLayoutEffect(()=>{const commit=commitRef.current;if(commit&&commit.code===shopCode){commit.finish();commitRef.current=null;}},[shopCode]);
  useEffect(()=>()=>{transitionEpoch.current++;transitionRef.current?.skipTransition();commitRef.current?.finish();commitRef.current=null;},[]);
  function changeShop(event,code){
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||reducedMotion()||typeof document.startViewTransition!=='function')return;
    if(code===shop?.code){event.preventDefault();return;}
    event.preventDefault();
    const epoch=++transitionEpoch.current;
    transitionRef.current?.skipTransition();
    commitRef.current?.finish();commitRef.current=null;
    const transition=document.startViewTransition(()=>new Promise(resolve=>{
      if(epoch!==transitionEpoch.current){resolve();return;}
      // Wait until Router commits the new catalog, not just until navigate() returns.
      const timeout=setTimeout(resolve,300);
      commitRef.current={code,finish:()=>{clearTimeout(timeout);resolve();}};
      navigate('/tiendas/'+code);
    }));
    transitionRef.current=transition;
    transition.ready.catch(()=>{});
    transition.updateCallbackDone.catch(()=>{});
    transition.finished.catch(()=>{}).finally(()=>{if(transitionRef.current===transition)transitionRef.current=null;});
  }
  useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(cart));}catch{}},[cart,key]);
  const stores=useMemo(()=>orderedStores(data?.shops||[]),[data]);
  const shop=stores.find(s=>s.code===shopCode)||(!shopCode?stores[0]:null);
  const support=!cartOnly&&shop?.code===SUPPORT_STORE_CODE;
  const all=useMemo(()=>data?.products.filter(p=>p.shop_code===shop?.code)||[],[data,shop]);
  const cats=categoryOptions(all);
  const categoryRows=all.filter(p=>matchesCategory(p,filters.category));
  const subs=unique(categoryRows.map(p=>p.subcategory));
  const mt=Boolean(filters.category)&&categoryRows.some(p=>p.move_generation);
  const evolutionNames=unique(categoryRows.flatMap(p=>p.evolution_pokemon||[]));
  const filtered=useMemo(()=>{
    const f=filters;
    const rows=all.filter(p=>(!f.q||normalized(gameTerms.searchTerms(p)).includes(normalized(f.q)))&&(matchesCategory(p,f.category))&&(!f.sub||p.subcategory===f.sub)&&(!f.availability||(f.availability==='available'?p.available:!p.available))&&(!f.week||p.unlock_week===Number(f.week))&&(!f.min||p.price>=Number(f.min))&&(!f.max||p.price<=Number(f.max))&&(!f.format||(f.format==='packs'?packSizes(p).length>1:packSizes(p).length===1))&&(!f.discount||(p.discount5>0||p.discount10>0))&&(!f.favorites||p.favorite)&&(!f.affordable||(p.available&&canAfford(data?.wallet,p)))&&(!f.type||p.move_type===f.type)&&(!f.moveCategory||p.move_category===f.moveCategory)&&(!f.generation||p.move_generation===Number(f.generation))&&(!f.evolution||(p.evolution_pokemon||[]).includes(f.evolution)));
    const byName=(a,b)=>gameTerms.name(a,lang).localeCompare(gameTerms.name(b,lang),lang,{numeric:true});
    const sorters={name:byName,nameDesc:(a,b)=>byName(b,a),price:(a,b)=>a.price-b.price,priceDesc:(a,b)=>b.price-a.price,week:(a,b)=>a.unlock_week-b.unlock_week,available:(a,b)=>Number(b.available)-Number(a.available)||a.unlock_week-b.unlock_week,discount:(a,b)=>Math.max(b.discount5??0,b.discount10??0)-Math.max(a.discount5??0,a.discount10??0),recent:(a,b)=>String(b.created_at).localeCompare(String(a.created_at))||b.id-a.id};
    return rows.sort((a,b)=>sorters[f.sort](a,b)||byName(a,b));
  },[all,filters,data,lang]);
  const pages=Math.max(1,Math.ceil(filtered.length/PAGE)),current=Math.min(page,pages);
  useEffect(()=>{if(listRef.current)listRef.current.scrollTop=0;},[current,filters,shopCode]);
  function change(field,value){setFilters(f=>({...f,[field]:value,...(field==='category'?{sub:'',type:'',moveCategory:'',generation:'',evolution:''}:{})}));setPage(1);}
  function add(p,size,qty){
    if(!p.available||pending||buying||!packSizes(p).includes(size)||!Number.isInteger(qty)||qty<1)return;
    const currentCart=cartRef.current,existing=currentCart.find(x=>x.id===p.id&&x.size===size);
    const allowance=purchaseAllowance(p);
    if(allowance&&currentCart.filter(x=>x.id===p.id).reduce((n,x)=>n+x.qty*x.size,0)+qty*size>allowance.remaining){setNotice(p.weeklyPurchase?'Límite semanal de medallones alcanzado. El lunes se renueva.':'Límite de temporada alcanzado.');return;}
    if((existing?.qty??0)+qty>Math.floor(2000/size)||(!existing&&currentCart.length>=200)||currentCart.reduce((n,x)=>n+x.size*x.qty,0)+size*qty>2000){setNotice('Máximo 2.000 unidades por pedido, incluidos los regalos.');return;}
    // Advance the local snapshot synchronously: rapid consecutive clicks must not
    // show success for an addition rejected by the existing cart limits.
    const next=existing?currentCart.map(x=>x===existing?{...x,qty:x.qty+qty}:x):[...currentCart,{id:p.id,size,qty}];
    cartRef.current=next;
    setCart(next);
    setNotice('');
    notifyAdded(gameTerms.name(p,lang),format(qty*size));
  }
  async function favorite(p){
    if(busyFav!==null)return;setBusyFav(p.id);setNotice('');
    try{const r=await api.put('/favorites/'+p.id,{favorite:!p.favorite});setData(d=>({...d,products:d.products.map(x=>x.id===p.id?{...x,favorite:r.data.favorite}:x)}));}catch(e){setNotice(errorText(e,'No se pudo actualizar el favorito.'));}finally{setBusyFav(null);}
  }
  if(!data)return <div className={'shop-page'+(!cartOnly?' shop-catalog':'')}><section className="shop-shell"><h1>{cartOnly?'Carrito':'Tiendas'}</h1><p role={error?'alert':'status'}>{error||'Cargando tiendas…'}</p></section></div>;
  const cartRows=cart.map(line=>({...line,p:data.products.find(p=>p.id===line.id)}));
  const gift=quote?.cartJSON===JSON.stringify(cart)?quote.lines?.find(l=>l.bonus===true):null;
  const totals={PD:0,PC:0};for(const l of cartRows)if(l.p&&packSizes(l.p).includes(l.size))totals[l.p.currency]+=packCost(l.p,l.size)*l.qty;
  return <div className={'shop-page'+(!cartOnly?' shop-catalog':' shop-cart-page')}><section className="shop-shell">
    <header className="shop-header"><div className="shop-heading"><FaShoppingBag aria-hidden="true"/><div><h1>{cartOnly?'Carrito':support?'Packs de apoyo':shop?.name?'Tienda '+shop.name:'Tiendas'}</h1><div className="shop-muted">{data.season.status==='active'?(data.season.demo?'Demo · ':'')+'Semana '+data.season.week:data.season.status==='finished'?'Temporada finalizada':'Temporada aún no iniciada'}</div></div></div>
    <div className="shop-header-actions">{!support&&<><GameLanguageSwitch/><Link className="shop-button" to={cartOnly?'/tiendas':'/carrito'}>{cartOnly?'Seguir comprando':<><FaShoppingCart/> Carrito ({cart.reduce((n,x)=>n+x.qty,0)})</>}</Link></>}</div></header>
    {error&&<p className="shop-error" role="alert">{error}</p>}
    {cartOnly?<><div className="shop-cart-layout"><div className="shop-cart-main">{notice&&<p className="shop-notice" role="status">{notice}</p>}<div className="shop-table-wrap"><table className="shop-table"><thead><tr><th>Producto</th><th>Formato</th><th>Cantidad</th><th>Subtotal</th><th>Acciones</th></tr></thead><tbody>{cartRows.map(l=>{const valid=l.p&&packSizes(l.p).includes(l.size);return <tr key={l.id+'-'+l.size}><td><div className="shop-cart-product"><ProductImage image={l.p?.image} name={l.p?.name||'Producto retirado'}/><div><strong>{l.p?<GameName row={l.p}/>:'Producto retirado'}</strong>{(!valid||!l.p.available)&&<small className="shop-muted">No disponible</small>}</div></div></td><td>×{l.size}</td><td><input aria-label={'Cantidad de '+(l.p?.name||'producto')} type="number" min="1" max={Math.min(Math.floor(2000/l.size),purchaseAllowance(l.p)?Math.floor(Math.max(0,purchaseAllowance(l.p).remaining-cart.filter(x=>x.id===l.id&&x.size!==l.size).reduce((n,x)=>n+x.qty*x.size,0))/l.size):Infinity)} disabled={!!pending||buying} value={l.qty} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=1&&n<=Math.floor(2000/l.size)&&(!purchaseAllowance(l.p)||n*l.size+cart.filter(x=>x.id===l.id&&x.size!==l.size).reduce((sum,x)=>sum+x.size*x.qty,0)<=purchaseAllowance(l.p).remaining||n<l.qty))setCart(old=>old.map(x=>x.id===l.id&&x.size===l.size?{...x,qty:n}:x));}}/></td><td>{valid?<CurrencyText text={format(packCost(l.p,l.size)*l.qty)+' '+l.p.currency}/>:'—'}</td><td><button className="shop-delete" type="button" disabled={!!pending||buying} onClick={()=>setCart(old=>old.filter(x=>x.id!==l.id||x.size!==l.size))}><FaTrash/> Quitar</button></td></tr>;})}{gift&&<tr><td><div className="shop-cart-product"><ProductImage image={gift.image||'/img/pixelmon/HonorBall.webp'} name={gift.name}/><div><strong><GameName row={gift}/></strong><small className="shop-muted">Regalo incluido</small></div></div></td><td>Regalo</td><td>{gift.units}</td><td><strong>Gratis</strong></td><td>Incluido</td></tr>}</tbody></table>{!cart.length&&<p className="shop-empty">Tu carrito está vacío.</p>}</div></div><aside className="shop-cart-checkout-slot" aria-label="Resumen del carrito"><div className="shop-summary shop-cart-checkout"><h2>Resumen del pedido</h2><div className="shop-checkout-pd">Total PD <strong>{format(quote?.totals.PD??totals.PD)} PD</strong></div><div className="shop-checkout-pc">Total PC <strong>{format(quote?.totals.PC??totals.PC)} PC</strong></div><button type="button" className="shop-primary" onClick={openPurchase} disabled={buying||(!pending&&!quoteReady)}>{buying?'Procesando…':pending?'Recuperar compra':'Finalizar compra'}</button>{quoteError&&<small className="shop-error" role="alert">{quoteError}</small>}<small>{data.checkoutEnabled?'El pago se realiza con el saldo del banco.':'La compra todavía no está habilitada.'}</small></div></aside><div className="shop-cart-history"><ShopOrders refresh={historyRefresh}/></div></div>{confirmation&&<PurchaseConfirmation quote={confirmation} products={data.products} busy={buying} valid={confirmationValid} onClose={()=>setConfirmation(null)} onConfirm={e=>{e.preventDefault();purchase();}}/>}</>:<>
    <nav className="shop-tabs" aria-label="Tiendas">{stores.map(s=><Link className={shop?.code===s.code?'selected':''} aria-current={shop?.code===s.code?'page':undefined} key={s.code} to={'/tiendas/'+s.code} onClick={e=>changeShop(e,s.code)}>{s.name}</Link>)}</nav>
    <div className="chronicles-shop-transition">{support?<SupportPacks key={SUPPORT_STORE_CODE}/>:!shop?<p className="shop-empty">Selecciona una tienda.</p>:<div className="shop-layout chronicles-panel-entry" key={shop.code}>
      <aside className="shop-filters"><div className="shop-sidebar-title"><h2><FaFilter/> Filtros</h2><button className="shop-mobile-filter" type="button" aria-expanded={filtersOpen} aria-controls="shop-filter-fields" onClick={()=>setFiltersOpen(v=>!v)}>{filtersOpen?'Ocultar':'Mostrar'}</button></div><div id="shop-filter-fields" className={'shop-sidebar-fields'+(filtersOpen?' is-open':'')}>
      <label>Buscar<span className="shop-search-box"><FaSearch aria-hidden="true"/><input type="search" placeholder="Nombre ES/EN o identificador…" value={filters.q} onChange={e=>change('q',e.target.value)}/></span></label>
      <Select label="Categoría" value={filters.category} onChange={v=>change('category',v)} options={cats}/>
      {subs.length>0&&<Select label="Subcategoría" value={filters.sub} onChange={v=>change('sub',v)} options={subs}/>}
      <Select label="Disponibilidad" value={filters.availability} onChange={v=>change('availability',v)} options={[{value:'available',label:'Disponibles'},{value:'locked',label:'Bloqueados'}]}/>
      <Select label="Semana de desbloqueo" value={filters.week} onChange={v=>change('week',v)} options={Array.from({length:6},(_,i)=>({value:String(i+1),label:'Semana '+(i+1)}))}/>
      <div className="shop-price-filter"><label>Precio unit. mín.<input type="number" min="0" value={filters.min} onChange={e=>change('min',e.target.value)}/></label><label>Precio unit. máx.<input type="number" min="0" value={filters.max} onChange={e=>change('max',e.target.value)}/></label></div>
      <Select label="Formato" value={filters.format} onChange={v=>change('format',v)} options={[{value:'single',label:'Solo individual'},{value:'packs',label:'Con packs'}]}/>
      {mt&&<><Select label="Tipo de movimiento" value={filters.type} onChange={v=>change('type',v)} options={unique(categoryRows.map(p=>p.move_type)).map(v=>({value:v,label:gameTerms.get('type.'+String(v).toLowerCase(),lang,types[v]||v)}))}/><Select label="Categoría de movimiento" value={filters.moveCategory} onChange={v=>change('moveCategory',v)} options={unique(categoryRows.map(p=>p.move_category)).map(v=>({value:v,label:types[v]||v}))}/><Select label="Generación de MT" value={filters.generation} onChange={v=>change('generation',v)} options={unique(categoryRows.map(p=>p.move_generation)).map(v=>({value:String(v),label:'Generación '+v}))}/></>}
      {filters.category&&evolutionNames.length>0&&<Select label="Pokémon de evolución" value={filters.evolution} onChange={v=>change('evolution',v)} options={evolutionNames}/>}
      {[['affordable','Puedo permitírmelo'],['discount','Con descuento'],['favorites','Favoritos']].map(([f,label])=><label className="shop-check" key={f}><input type="checkbox" checked={filters[f]} onChange={e=>change(f,e.target.checked)}/>{label}</label>)}
      <button className="shop-primary" type="button" onClick={()=>{setFilters(INITIAL);setPage(1);}}><FaUndo/> Restablecer filtros</button></div></aside>
      <div className="shop-results"><div className="shop-results-bar"><span>{filtered.length} productos</span><Select label="Ordenar" value={filters.sort} onChange={v=>change('sort',v||'available')} options={[{value:'available',label:'Disponibles primero'},{value:'name',label:'Nombre A–Z'},{value:'nameDesc',label:'Nombre Z–A'},{value:'price',label:'Precio menor'},{value:'priceDesc',label:'Precio mayor'},{value:'week',label:'Semana de desbloqueo'},{value:'discount',label:'Mayor descuento'},{value:'recent',label:'Añadidos recientemente'}]}/></div>
      {notice&&<p className="shop-notice" role="status">{notice}</p>}
      <div className="shop-list-scroll" ref={listRef}><div className="shop-grid">{filtered.slice((current-1)*PAGE,current*PAGE).map(p=><Product key={p.id} p={p} cartUnits={cart.filter(x=>x.id===p.id).reduce((n,x)=>n+x.qty*x.size,0)} add={add} favorite={favorite} favoriteBusy={busyFav!==null}/>)}</div>
      {!filtered.length&&<p className="shop-empty">{all.length?'No hay productos con esos filtros.':'No hay productos publicados.'}</p>}</div>
      <div className="shop-pagination"><span>Página {current} de {pages}</span><div><button type="button" disabled={current===1} onClick={()=>setPage(current-1)}>Anterior</button><button type="button" disabled={current===pages} onClick={()=>setPage(current+1)}>Siguiente</button></div></div>
      </div>
    </div>}</div></>}
  </section></div>;
}
