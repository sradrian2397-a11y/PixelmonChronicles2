import React,{useState,useEffect,useRef} from 'react';
import {FaMoon,FaStar,FaSun,FaGem} from 'react-icons/fa';
const artwork='/img/shops/artwork/chronicles_medallion_weekly.webp';
const gates=[
 {name:'Umbral lunar',caption:'Despierta el medallón',Icon:FaMoon},
 {name:'Eco de la noche',caption:'Cruza la frontera de los sueños',Icon:FaGem},
 {name:'Aurora onírica',caption:'Revela los Pokémon invocados',Icon:FaSun}
];
// This constellation is only a local reveal. The transaction has already committed.
export default function WeeklyInvocationStage({count,onFinish,interactive=true,animate=true}){
 const [step,setStep]=useState(0);
 const current=gates[step],Icon=current.Icon;
 const finishRef=useRef(onFinish);
 useEffect(()=>{finishRef.current=onFinish;},[onFinish]);
 useEffect(()=>{
  if(interactive)return;
  const timer=setTimeout(()=>{if(step===gates.length-1)finishRef.current(false);else setStep(n=>Math.min(n+1,gates.length-1));},1100);
  return()=>clearTimeout(timer);
 },[interactive,step]);
 function advance(){if(step===gates.length-1)onFinish(false);else setStep(n=>Math.min(n+1,gates.length-1));}
 return <section className={'weekly-orbit-stage phase-'+step+(!animate?' weekly-no-motion':'')}>
  <header className="weekly-orbit-heading"><span>{count===1?'1 invocación':count+' invocaciones'}</span><h2>Órbita Onírica</h2><p>{current.caption}</p></header>
  <div className="weekly-orbit" aria-hidden="true">
   <div className="weekly-orbit-ring ring-outer"/><div className="weekly-orbit-ring ring-inner"/>
   {Array.from({length:12},(_,i)=><span key={i} className={'weekly-orbit-node'+(i%4===0?' gate':'')+(i<=step*4?' lit':'')} style={{'--angle':i*30+'deg'}}>{i%4===0?<FaStar/>:<i/>}</span>)}
   <div className="weekly-orbit-marker" style={{'--turn':step*120+'deg'}}><span/></div>
   <div className="weekly-orbit-core"><img src={artwork} alt=""/><div className="weekly-core-halo"/></div>
  </div>
  <div className="weekly-orbit-controls">
   <div className="weekly-orbit-steps" aria-label={'Sello '+(step+1)+' de 3'}>{gates.map(({name,Icon},i)=><div className={i<=step?'active':''} key={name}><Icon/><span>{name}</span></div>)}</div>
   {interactive?<button type="button" className="weekly-orbit-activate" onClick={advance}><Icon/> {step===2?'Abrir portal':'Activar sello '+(step+1)+'/3'}</button>:<p role="status">{current.name} · {step+1}/3</p>}
   <button type="button" className="weekly-orbit-skip" onClick={()=>onFinish(true)}>Saltar animación</button>
   <small>Los premios ya están registrados; los sellos solo revelan el resultado.</small>
  </div>
 </section>;
}
