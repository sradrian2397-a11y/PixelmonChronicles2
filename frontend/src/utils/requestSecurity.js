import axios from 'axios';
import {ENV} from './env.js';
// Add a non-safelisted header only to writes to our own API. Never attach credentials
// or markers to unrelated third-party requests. Browser sends the Origin itself.
export function attachRequestSecurity(client){
 client.interceptors.request.use(config=>{
  const method=String(config.method||'get').toUpperCase();
  if(!['GET','HEAD','OPTIONS'].includes(method)){
   const apiOrigin=new URL(ENV.REACT_APP_BACKEND_URL||window.location.origin,window.location.origin).origin;
   const dest=new URL(config.url||'',config.baseURL?new URL(config.baseURL,window.location.origin).href:window.location.origin);
   // Axios resolves paths beginning / relative to baseURL, so origin is what matters.
   if(dest.origin===apiOrigin)config.headers.set('X-Chronicles-Request','1');
  }
  return config;
 });
 return client;
}
attachRequestSecurity(axios);
