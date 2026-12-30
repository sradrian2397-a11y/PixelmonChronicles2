import {useEffect,useRef,useState} from 'react';
import {ENV} from '../utils/env.js';
const URL=ENV.REACT_APP_BACKEND_URL.replace(/\/$/,'')+'/api/season';
// Poll a lightweight authoritative clock, not the browser date or a large
// Pokemon catalogue. Change the revision only when actual progression changes.
export default function useSeasonRevision(enabled=true){
 const [revision,setRevision]=useState(0);
 const last=useRef(null);
 useEffect(()=>{
  if(!enabled)return undefined;
  let active=true,inFlight=false;
  const controller=new AbortController();
  async function check(){
   if(inFlight||document.visibilityState!=='visible')return;
   inFlight=true;
   try{
    const response=await fetch(URL,{credentials:'include',cache:'no-store',signal:controller.signal});
    if(!response.ok)return;
    const state=await response.json();
    if(!active)return;
    const signature=JSON.stringify([state.start_date,state.status,state.week,state.progression_week,state.max_level,state.demo_week]);
    if(last.current!==null&&last.current!==signature)setRevision(n=>n+1);
    last.current=signature;
   }catch{/* Next visible poll will retry. The server still validates all actions. */}
   finally{inFlight=false;}
  }
  check();
  const timer=setInterval(check,60000);
  window.addEventListener('focus',check);
  document.addEventListener('visibilitychange',check);
  return()=>{active=false;controller.abort();clearInterval(timer);window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check);};
 },[enabled]);
 return revision;
}
