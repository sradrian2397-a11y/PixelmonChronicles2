import {useEffect,useState} from 'react';
import {FaHandsHelping,FaCompass,FaShieldAlt,FaCheck,FaBoxes,FaImage} from 'react-icons/fa';
import axios from 'axios';
import {ENV} from '../utils/env.js';
import {formatSupportPrice,localSupportImage} from '../utils/supportPacks.mjs';
const icons={colaborador:FaHandsHelping,explorador:FaCompass,guardian:FaShieldAlt};

export function ItemImage({image}){
 const src=localSupportImage(image);
 const [failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[src]);
 return src&&!failed?<img src={src} alt="" loading="lazy" width="48" height="48" onError={()=>setFailed(true)}/>:<FaImage className="support-item-placeholder" aria-hidden="true"/>;
}
function PackItems({items}){
 return items.length>0&&<ul className="supply-items">{items.map((item,i)=><li key={i}><ItemImage image={item.image}/><span>{item.name}</span><strong>×{item.quantity}</strong></li>)}</ul>;
}
export function SupportCatalog({catalog}){
 const supply=catalog.supplies;
 return <section className="support-catalog" aria-label="Packs de apoyo">
  <header className="support-heading"><div><h2>{catalog.title}</h2><p>{catalog.description}</p></div><span className="support-status">Catálogo informativo</span></header>
  <div className="support-grid">{catalog.seasonal.map(pack=>{const Icon=icons[pack.id]||FaGiftFallback;return <article className={'support-card support-'+pack.tone} key={pack.id}>
   <div className="support-identity"><div className="support-emblem"><Icon aria-hidden="true"/></div><div><h3>{pack.name}</h3>{pack.badge&&<span>{pack.badge}</span>}</div></div>
   <div className="support-price"><strong>{formatSupportPrice(pack.priceCents)}</strong><span> / temporada</span></div>
   {(pack.slots>0||pack.storageLabel)&&<div className="support-storage"><span>{pack.storageLabel}</span><strong>{pack.slots} espacios</strong></div>}
   {pack.features.length>0&&<ul className="support-features">{pack.features.map((item,i)=><li key={i}><FaCheck aria-hidden="true"/><span>{item}</span></li>)}</ul>}
   <PackItems items={pack.items}/>
   <div className="support-unavailable">Adquisición no disponible</div>
  </article>;})}</div>
  <section className="supply-section" aria-label="Pack repetible de suministros">
   <div className="supply-top"><div className="support-identity"><div className="support-emblem"><FaBoxes aria-hidden="true"/></div><div><h3>{supply.name}</h3><span>{supply.badge}</span></div></div><div className="supply-price"><strong>{formatSupportPrice(supply.priceCents)}</strong><span> / pack</span></div></div>
   <p>{supply.description}</p><PackItems items={supply.items}/>
   <div className="supply-footer"><small>{supply.weeklyLimit>0?'Límite propuesto: '+supply.weeklyLimit+' packs por semana. ':'Sin límite semanal propuesto. '}{supply.notes}</small><span className="support-unavailable">Adquisición no disponible</span></div>
  </section>
  <p className="support-disclaimer">{catalog.notes} No hay pago, carrito, entrega automática ni conversión de PD o PC a dinero real.</p>
 </section>;
}
const FaGiftFallback=FaBoxes;
export default function SupportPacks(){
 const [catalog,setCatalog]=useState(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();setError('');setCatalog(null);
  axios.get(ENV.REACT_APP_BACKEND_URL+'/api/home/support-packs',{withCredentials:true,signal:controller.signal})
   .then(({data})=>{if(!controller.signal.aborted)setCatalog(data.content);})
   .catch(()=>{if(!controller.signal.aborted)setError('No se pudo cargar el catálogo de apoyo.');});
  return()=>controller.abort();
 },[retry]);
 if(error)return <section className="support-catalog"><p role="alert">{error}</p><button type="button" onClick={()=>setRetry(r=>r+1)}>Reintentar</button></section>;
 if(!catalog)return <p role="status">Cargando packs de apoyo…</p>;
 return <SupportCatalog catalog={catalog}/>;
}
