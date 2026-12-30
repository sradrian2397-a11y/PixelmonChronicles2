import {Navigate,useLocation} from 'react-router-dom';
import {useEffect,useState} from 'react';
import axios from 'axios';
import {ENV} from '../utils/env.js';
import {authViewScope} from '../utils/navigationMotion.mjs';
let checking=null;
function checkSession(){
 const key=localStorage.getItem('user');
 if(checking?.key===key)return checking.promise;
 const entry={key};
 entry.promise=axios.get(ENV.REACT_APP_BACKEND_URL+'/api/auth/me',{withCredentials:true})
  .finally(()=>{if(checking===entry)checking=null;});
 checking=entry;
 return entry.promise;
}
export default function ProtectedRoute({children}){
 const {pathname}=useLocation(),admin=pathname.toLowerCase().startsWith('/admin/'),scope=authViewScope(pathname);
 const [result,setResult]=useState({path:null,status:'checking'}),[attempt,setAttempt]=useState(0);
 useEffect(()=>{
  let active=true;
  const set=status=>{if(active)setResult({path:scope,status});};
  // Avoid tearing down the catalog between shop tabs. The request still runs
  // on every pathname and denial is handled immediately. Never reuse admin grants.
  setResult(previous=>previous.path===scope&&scope==='/tiendas'&&previous.status==='ok'?previous:{path:scope,status:'checking'});
  checkSession().then(r=>{
   if(!active)return;
   const user=r.data?.user;
   if(!user?.id){set('denied');return;}
   localStorage.setItem('user',JSON.stringify({id:user.id,username:user.username,rol:user.rol}));
   set(admin&&user.rol!=='administrador'?'forbidden':'ok');
  }).catch(e=>{
   if(!active)return;
   if([401,403].includes(e.response?.status)){localStorage.removeItem('user');set('denied');}
   else set(e.response?.status===429?'limited':'error');
  });
  return()=>{active=false;};
 },[pathname,scope,admin,attempt]);
 const status=result.path===scope?result.status:'checking';
 if(status==='checking')return <div className="App layout-ct"><p>Cargando…</p></div>;
 if(status==='denied')return <Navigate to="/login" replace/>;
 if(status==='forbidden')return <Navigate to="/" replace/>;
 if(status!=='ok')return <div className="App layout-ct"><p role="alert">{status==='limited'?'El servidor ha limitado temporalmente las peticiones. Tu sesión no se ha cerrado.':'No se pudo comprobar la sesión. Tu sesión no se ha cerrado.'}</p><button type="button" onClick={()=>setAttempt(n=>n+1)}>Reintentar</button></div>;
 return <div className={'chronicles-route-entry'+(/^\/pokedex(?:\/|$)/i.test(pathname)?' chronicles-route-entry-pokedex':'')} key={scope}>{children}</div>;
}
