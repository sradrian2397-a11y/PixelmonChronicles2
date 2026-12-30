import React,{useEffect,useRef,useState} from 'react';
import {FaChevronLeft,FaChevronRight} from 'react-icons/fa';
export function usePanelPagination(items,pageSize,resetKey){
 const [page,setPage]=useState(1);
 const pages=Math.max(1,Math.ceil(items.length/pageSize)),current=Math.min(page,pages);
 const ref=useRef(null);
 useEffect(()=>{setPage(1);},[resetKey]);
 useEffect(()=>{if(ref.current)ref.current.scrollTop=0;},[current,resetKey]);
 return {current,pages,ref,visible:items.slice((current-1)*pageSize,current*pageSize),setPage};
}
export function PanelPagination({paging,total,label='resultados'}){
 return <nav className="chron-panel-panel-paging" aria-label="Paginación"><span>{total} {label} · Página {paging.current} de {paging.pages}</span><div><button type="button" className="ac-button" disabled={paging.current<=1} onClick={()=>paging.setPage(paging.current-1)}><FaChevronLeft/> Anterior</button><button type="button" className="ac-button" disabled={paging.current>=paging.pages} onClick={()=>paging.setPage(paging.current+1)}>Siguiente <FaChevronRight/></button></div></nav>;
}
