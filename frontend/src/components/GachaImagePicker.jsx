import React,{useEffect,useMemo,useRef,useState} from 'react';
import axios from 'axios';
import {FaCheck,FaImage,FaSearch,FaChevronLeft,FaChevronRight} from 'react-icons/fa';
import {ENV} from '../utils/env.js';
import '../styles/GachaImagePicker.scss';
const PAGE=36;
const folders={pixelmon:'pixelmon',minecraft:'minecraft',chronicles:'chronicles',backpacks:'backpacks',waystones:'waystones',framedblocks:'framedblocks',elevator:'elevator',ui:'ui',revision:'revision',pokemon:'pokemon',tiendas:'shops/artwork'};
export const imageCategories={pixelmon:'Pixelmon',minecraft:'Minecraft',chronicles:'Chronicles',backpacks:'Sophisticated Backpacks',waystones:'Waystones',framedblocks:'FramedBlocks',elevator:'Elevator',ui:'Interfaz',revision:'Por clasificar'};
const hasControlCharacter = n => Array.from(n).some(ch => {
    const code = ch.charCodeAt(0);
    return code < 32 || code === 127;
});
const isFilename = n =>
    typeof n === 'string' &&
    !n.includes('..') &&
    !/[\\/?#%]/.test(n) &&
    !hasControlCharacter(n) &&
    /\.(webp|png|jpe?g|gif)$/i.test(n);
const normalize=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
function physicalCategory(ref){return Object.keys(folders).find(c=>typeof ref==='string'&&ref.startsWith('/img/'+folders[c]+'/'))||'all';}
export function imageCategoryFor(ref){const c=physicalCategory(ref);return c==='pokemon'?'pixelmon':c==='tiendas'?'all':c;}
const canonical=(category,name)=>'/img/'+folders[category]+'/'+name;
const imageSrc=(category,name)=>'/img/'+folders[category]+'/'+encodeURIComponent(name);
function fileOf(ref){if(typeof ref!=='string')return '';const name=ref.split('/').pop();return isFilename(name)?name:'';}
function candidates(ref){
 const name=fileOf(ref);if(!name)return [];
 const category=physicalCategory(ref);
 if(category!=='all'&&ref===canonical(category,name))return [imageSrc(category,name)];
 if(!isFilename(ref))return [];
 return ['pokemon','pixelmon','minecraft','ui','tiendas','chronicles','backpacks','waystones','framedblocks','elevator','revision'].map(c=>imageSrc(c,name));
}
export function GachaItemImage({value,className='',lazy=true}){
 const options=useMemo(()=>[...candidates(value),'/img/icono.png'],[value]);
 const [index,setIndex]=useState(0);
 useEffect(()=>setIndex(0),[value]);
 if(index>=options.length)return <FaImage className={className} aria-hidden="true"/>;
 return <img className={className} src={options[index]} alt="" loading={lazy?'lazy':'eager'} decoding="async" onError={()=>setIndex(i=>i+1)}/>;
}
export default function GachaImagePicker({category='all',value,onSelect,catalog}){
 const [query,setQuery]=useState(''),[images,setImages]=useState([]),[page,setPage]=useState(1),[loading,setLoading]=useState(catalog===undefined),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const listRef=useRef(null);
 useEffect(()=>{
  if(catalog!==undefined){setImages(catalog);setLoading(false);return;}
  let active=true;const c=new AbortController();setLoading(true);setError('');
  axios.get(ENV.REACT_APP_BACKEND_URL+'/api/upload/catalog',{withCredentials:true,signal:c.signal})
   .then(r=>{if(active)setImages(Array.isArray(r.data)?r.data:[]);})
   .catch(e=>{if(active)setError(e.response?.data?.message||'No se pudieron cargar las imágenes.');})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;c.abort();};
 },[catalog,revision]);
 const matches=useMemo(()=>{
  const q=normalize(query);
  return images.filter(x=>!x.aliasOf&&Object.hasOwn(folders,x.category)&&isFilename(x.name)&&(category==='all'||x.origin===category)&&(!q||[x.name,x.displayName,x.subtype,...(x.productNames||[])].some(v=>normalize(v).includes(q))));
 },[images,query,category]);
 const pages=Math.max(1,Math.ceil(matches.length/PAGE)),current=Math.min(page,pages);
 useEffect(()=>{setPage(1);},[query,category]);
 useEffect(()=>{if(listRef.current)listRef.current.scrollTop=0;},[current,query,category]);
 const rawSelected=typeof value==='string'&&value.startsWith('/')?value:(fileOf(value)?canonical('pokemon',fileOf(value)):'');
 const selected=images.find(x=>x.path===rawSelected)?.aliasOf||rawSelected;
 return <div className="gacha-image-picker">
  <label htmlFor="admin-gacha-image-search">Seleccionar imagen</label>
  <div className="gip-search"><FaSearch aria-hidden="true"/><input id="admin-gacha-image-search" type="search" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault();}} placeholder="Buscar por nombre, p. ej. Baya Atania…"/></div>
  {value&&<div className="gip-selected"><GachaItemImage value={selected} lazy={false}/><div><small>Imagen seleccionada</small><strong>{images.find(x=>x.path===selected)?.displayName||fileOf(selected)}</strong></div><button type="button" onClick={()=>onSelect('')}>Quitar</button></div>}
  {loading?<p role="status" className="gip-status">Cargando imágenes…</p>:error?<div className="gip-status" role="alert">{error} <button type="button" onClick={()=>setRevision(n=>n+1)}>Reintentar</button></div>:<>
   <p role="status" className="gip-count">{matches.length} imágenes encontradas</p>
   {matches.length===0?<p className="gip-status">No hay imágenes que coincidan con la búsqueda.</p>:
    <><div className="gip-scroll" ref={listRef} role="region" aria-label="Resultados de imágenes" tabIndex={0}>
     <div className="gip-grid">{matches.slice((current-1)*PAGE,current*PAGE).map(x=>{
      const ref=x.path,chosen=selected===ref;
      return <button type="button" key={ref} aria-pressed={chosen} className={'gip-option'+(chosen?' is-selected':'')} title={x.name} onClick={()=>onSelect(ref)}>
       <img src={imageSrc(x.category,x.name)} alt="" loading="lazy" decoding="async" onError={e=>{e.currentTarget.style.visibility='hidden';}}/>
       <span>{x.displayName||x.name}</span><small>{imageCategories[x.origin]||x.origin}</small>{chosen&&<FaCheck className="gip-check" aria-hidden="true"/>}
      </button>;
     })}</div>
    </div><div className="chron-panel-panel-paging"><span>Página {current} de {pages}</span><div><button type="button" disabled={current===1} onClick={()=>setPage(current-1)}><FaChevronLeft/> Anterior</button><button type="button" disabled={current===pages} onClick={()=>setPage(current+1)}>Siguiente <FaChevronRight/></button></div></div></>}
  </>}
 </div>;
}
