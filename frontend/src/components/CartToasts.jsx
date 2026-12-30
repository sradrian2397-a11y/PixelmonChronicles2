import {createContext,useCallback,useContext,useEffect,useReducer,useRef} from 'react';
import {createPortal} from 'react-dom';
import {FaCheckCircle} from 'react-icons/fa';
import {cartToastReducer,initialCartToasts,TOAST_LIFETIME,TOAST_EXIT} from '../utils/cartToastQueue.mjs';

const CartToastContext=createContext(()=>{});

function CartToast({toast,dispatch}){
 useEffect(()=>{
  const timer=setTimeout(()=>dispatch({type:toast.closing?'remove':'exit',id:toast.id}),toast.closing?TOAST_EXIT:TOAST_LIFETIME);
  return()=>clearTimeout(timer);
 },[toast.id,toast.closing,dispatch]);
 return <div className={'chronicles-cart-toast'+(toast.closing?' is-exiting':'')} role="status" aria-atomic="true">
   <FaCheckCircle aria-hidden="true"/>
   <div><strong>Añadido al carrito</strong><span>{toast.quantity} × {toast.name}</span></div>
 </div>;
}
export function CartToastProvider({children}){
 const [state,dispatch]=useReducer(cartToastReducer,undefined,initialCartToasts);
 const nextId=useRef(0);
 const notify=useCallback((name,quantity)=>dispatch({type:'add',toast:{id:++nextId.current,name,quantity}}),[]);
 return <CartToastContext.Provider value={notify}>
  {children}
  {state.visible.length>0&&createPortal(<div className="chronicles-cart-toasts" aria-label="Notificaciones del carrito">
    {state.visible.map(toast=><CartToast key={toast.id} toast={toast} dispatch={dispatch}/>)}
  </div>,document.body)}
 </CartToastContext.Provider>;
}
export const useCartToast=()=>useContext(CartToastContext);
