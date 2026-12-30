export const reducedMotion=()=>typeof window==='undefined'||window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// Only the already server-verified non-admin shop area may keep its rendered
// catalog while revalidating. Admin and all other routes remain fail-closed.
export const authViewScope=pathname=>/^\/tiendas(?:\/[^/]+)?\/?$/i.test(pathname)?'/tiendas':pathname;
let titleOrigin=null;
export function rememberPokemonTitle(event,id){
 if(reducedMotion()||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.defaultPrevented)return;
 const title=event.currentTarget.querySelector('strong');
 if(!title)return;
 const r=title.getBoundingClientRect();
 titleOrigin={id:String(id),x:r.left,y:r.top,width:r.width,at:performance.now()};
}
export function animatePokemonTitle(element,id){
 const old=titleOrigin;
 titleOrigin=null;
 if(!element||!old||String(id)!==old.id||reducedMotion()||performance.now()-old.at>1800||typeof element.animate!=='function')return;
 const r=element.getBoundingClientRect();
 const x=old.x-r.left,y=old.y-r.top;
 if(Math.abs(x)>window.innerWidth||Math.abs(y)>window.innerHeight)return;
 element.animate([{transform:'translate('+x+'px,'+y+'px) scale('+Math.max(.35,Math.min(1,old.width/Math.max(1,r.width)))+')',opacity:.68},{transform:'translate(0,0) scale(1)',opacity:1}],{duration:260,easing:'cubic-bezier(.2,.7,.2,1)'});
}
