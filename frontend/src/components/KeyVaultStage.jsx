import {GameName} from './GameLanguage.jsx';
import React,{useEffect,useRef,useState} from 'react';
import {FaKey,FaLock,FaUnlock,FaGem,FaStar,FaShoppingCart,FaRedo,FaBoxOpen} from 'react-icons/fa';
import {Link} from 'react-router-dom';
import '../styles/KeyVaultStage.scss';
import '../styles/GachaBatch.scss';
import {chamberNames} from '../utils/gachaChamberNames.js';

export const vaultThemes={
 1:{name:chamberNames[1],color:'#b8c5d5',dark:'#354457',file:'chronicles_key_poke.webp'},
 2:{name:chamberNames[2],color:'#71ddab',dark:'#194c3a',file:'chronicles_key_super.webp'},
 3:{name:chamberNames[3],color:'#71baff',dark:'#173e76',file:'chronicles_key_ultra.webp'},
 4:{name:chamberNames[4],color:'#ffc279',dark:'#65401f',file:'chronicles_key_master.webp'},
 5:{name:chamberNames[5],color:'#e4b7f9',dark:'#593276',file:'chronicles_service_shiny-random.webp'}
};
const rarityColors={Comun:'#c0c6d1','Poco Comun':'#84dca7',Rara:'#80bcff','Muy Rara':'#ba9bff',Mitica:'#f6bf7c',Shiny:'#f4dc8c'};
const rarityLabels={Comun:'Común','Poco Comun':'Poco común',Rara:'Raro','Muy Rara':'Ultra raro',Mitica:'Mítico',Shiny:'Variocolor'};
const steps=[{label:'Insertar llave',caption:'Acerca la llave al sello',Icon:FaKey},{label:'Girar llave',caption:'Activa el mecanismo de la cámara',Icon:FaLock},{label:'Abrir cámara',caption:'El tesoro está listo para revelarse',Icon:FaUnlock}];

function PrizeImage({item}){
 const safeFile=typeof item.imagen==='string'&&!/[\\/]/.test(item.imagen)?item.imagen:'';
 const sources=[item.sprite,typeof item.imagen==='string'&&item.imagen.startsWith('/img/')?item.imagen:null,...(safeFile?['/img/pokemon/'+safeFile,'/img/shops/artwork/'+safeFile,'/img/minecraft/'+safeFile,'/img/ui/'+safeFile]:[]),'/img/icono.png'].filter(Boolean);
 const [index,setIndex]=useState(0);
 return index<sources.length?<img src={sources[index]} alt="" onError={()=>setIndex(i=>i+1)}/>:<FaGem/>;
}
export default function KeyVaultStage({result,balance,balanceKnown,onRefresh,onRoll,onBuy,onClose,onClaim,animate,interactive=true}){
 const theme=vaultThemes[result.keyType]||vaultThemes[1],item=result.item;
 const rewards=result.rewards?.length?result.rewards:[item],total=rewards.length,claimOnly=result.keyType!==5&&Boolean(result.rewards?.length);
 const [step,setStep]=useState(animate||interactive?0:3),[shown,setShown]=useState(0),[skip,setSkip]=useState(!animate);
 const [assetError,setAssetError]=useState(false),[claiming,setClaiming]=useState(false),[collected,setCollected]=useState(false),[error,setError]=useState('');
 const claimLock=useRef(false);
 const finished=step===3,done=shown>=total,current=steps[Math.min(step,2)],Icon=current.Icon;
 useEffect(()=>{
  if(interactive||!finished||done)return;
  const timer=setTimeout(()=>setShown(n=>Math.min(total,n+1)),animate?(total===1?420:700):0);
  return()=>clearTimeout(timer);
 },[interactive,finished,done,shown,total,animate]);
 useEffect(()=>{
  if(interactive||finished)return;
  const timer=setTimeout(()=>setStep(s=>Math.min(3,s+1)),step===0?950:1100);
  return()=>clearTimeout(timer);
 },[interactive,finished,step]);
 function showPrize(){setSkip(true);setStep(3);}
 function revealOne(){setShown(n=>Math.min(total,n+1));}
 function revealAll(){setSkip(true);setShown(total);}
 async function collect(){
  if(!done||claimLock.current||collected)return;
  claimLock.current=true;setClaiming(true);setError('');
  try{await onClaim(rewards);setCollected(true);}catch(e){setError(e.response?.data?.message||'No se pudo confirmar la entrega. Puedes reintentar sin duplicar el premio.');}
  finally{claimLock.current=false;setClaiming(false);}
 }
 return <section className={'kv-scene kv-step-'+step+(!animate?' kv-no-motion':'')} style={{'--vault-accent':theme.color,'--vault-dark':theme.dark,'--prize-accent':rarityColors[item.rareza]||theme.color}}>
  {!finished?<div className="kv-opening">
   <header className="kv-heading"><span>{rewards.length} {rewards.length===1?'apertura':'aperturas'}</span><h2>{theme.name}</h2><p>{current.caption}</p></header>
   <div className="kv-mechanism" aria-hidden="true">
    <div className="kv-outer-ring"/><div className="kv-inner-ring"/><div className="kv-bolts">{Array.from({length:12},(_,i)=><i key={i} style={{'--angle':i*30+'deg'}}/>)}</div>
    <div className="kv-door"><div className="kv-door-panel left"/><div className="kv-door-panel right"/><div className="kv-lock-ring"><FaLock/></div></div>
    <div className="kv-key">{assetError?<FaKey/>:<img src={'/img/shops/artwork/'+theme.file} alt="" onError={()=>setAssetError(true)}/>}</div>
    <div className="kv-beam"/>
   </div>
   <div className="kv-controls">
    <div className="kv-steps" aria-label={'Paso '+(step+1)+' de 3'}>{steps.map(({label,Icon:StepIcon},i)=><span className={i<=step?'active':''} key={label}><StepIcon/>{label}</span>)}</div>
    {interactive?<button className="kv-primary" type="button" onClick={()=>setStep(s=>Math.min(3,s+1))}><Icon/> {current.label} · {step+1}/3</button>:<p className="kv-auto-progress" role="status">{current.label} · {step+1}/3</p>}
    <button className="kv-skip" type="button" onClick={showPrize}>Saltar animación</button>
   </div>
  </div>:<div className="kv-result">
   <header className="kv-heading"><span>{total} {total===1?'apertura':'aperturas'}{item.testWeek?' · Prueba S'+item.testWeek:''}</span><h2>{theme.name}</h2><p>{done?'Apertura completada':shown+' de '+total+' revelados'}</p></header>
   <div className={'kv-batch-grid'+(total===1?' kv-batch-single':'')} aria-live="polite">
    {rewards.map((r,i)=>i<shown?<article key={i} style={{'--prize-accent':rarityColors[r.rareza]||theme.color}} className={'kv-prize'+(!skip?' kv-reveal':'')}>
      <div className="kv-rarity"><FaStar/> {rarityLabels[r.rareza]||r.rareza}</div>
      <div className="kv-prize-art"><PrizeImage item={r}/></div><h3><GameName row={r}/></h3>
      {Number(r.units)>0&&<strong className="kv-quantity">×{r.units}</strong>}
    </article>:<div key={i} className="kv-prize kv-concealed" aria-label="Premio por revelar"><FaBoxOpen/></div>)}
   </div>
   {!done&&<div className="gacha-reveal-controls">{interactive&&<button className="kv-primary" type="button" onClick={revealOne}>{total===1?'Revelar premio':'Revelar siguiente premio'}</button>}{total>1&&<button className="kv-skip" type="button" onClick={revealAll}>Revelar todos</button>}</div>}
   {done&&<div className="kv-post">
    {claimOnly&&!collected?<p>Recoge tus premios para enviarlos a Minecraft. Si cierras o vuelves a tirar, los premios pendientes se guardarán en Mis recompensas.</p>:<p>{result.keyType===5?'Reclama o rechaza el Pokémon desde Recompensas.':'Entrega solicitada. Los objetos llegarán cuando estés conectado y tengas espacio en el inventario.'}</p>}
    {error&&<p role="alert">{error}</p>}
    {balanceKnown&&<strong>{balance} {Number(balance)===1?'llave disponible':'llaves disponibles'}</strong>}
    <div className="kv-result-actions">
      {claimOnly&&!collected&&<button className="kv-primary kv-claim-action" type="button" disabled={claiming} onClick={collect}><FaBoxOpen/> {claiming?'Recogiendo…':total===1?'Recoger premio':'Recoger los '+total+' premios'}</button>}
      {balanceKnown?Number(balance)>0?<><button type="button" className="kv-primary" disabled={claiming} onClick={()=>onRoll(1)}><FaRedo/> Abrir ×1</button>{result.keyType!==5&&<button type="button" className="kv-primary" disabled={claiming||Number(balance)<10} onClick={()=>onRoll(10)}><FaRedo/> Abrir ×10</button>}</>:<button type="button" className="kv-primary" disabled={claiming} onClick={onBuy}><FaShoppingCart/> Comprar {result.keyType===5?'servicio':'llaves'}</button>:<button type="button" className="kv-primary" disabled={claiming} onClick={onRefresh}>Actualizar llaves</button>}
    </div>
    <div className="kv-links"><button type="button" disabled={claiming} onClick={onClose}>Volver al gachapón</button><Link to="/gachapon/recompensas" onClick={e=>{if(claiming)e.preventDefault();else onClose();}}>Ir a recompensas</Link><Link to="/gachapon/historial" onClick={e=>{if(claiming)e.preventDefault();else onClose();}}>Ver historial</Link></div>
   </div>}
  </div>}
 </section>;
}
