// Ephemeral UI only: up to three visible notices, including exiting notices.
export const TOAST_LIMIT=3;
export const TOAST_LIFETIME=4000;
export const TOAST_EXIT=200;
export const initialCartToasts=()=>({visible:[],waiting:[]});

function balance(state){
 let visible=[...state.visible],waiting=[...state.waiting];
 while(visible.length<TOAST_LIMIT&&waiting.length)visible.push(waiting.shift());
 // Make space for new notices. Do not mount a fourth toast, even during exit.
 let needed=Math.max(0,waiting.length-visible.filter(t=>t.closing).length);
 if(needed)visible=visible.map(t=>!t.closing&&needed>0?(needed--,{...t,closing:true}):t);
 return {visible,waiting};
}
export function cartToastReducer(state,action){
 switch(action.type){
  case 'add':return balance({...state,waiting:[...state.waiting,{...action.toast,closing:false}].slice(-TOAST_LIMIT)});
  case 'exit':return state.visible.some(t=>t.id===action.id&&!t.closing)?balance({...state,visible:state.visible.map(t=>t.id===action.id?{...t,closing:true}:t)}):state;
  case 'remove':return balance({...state,visible:state.visible.filter(t=>t.id!==action.id)});
  default:return state;
 }
}
