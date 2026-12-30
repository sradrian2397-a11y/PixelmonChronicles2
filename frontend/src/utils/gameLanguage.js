import {useSyncExternalStore} from 'react';
import terms from './gameTerms.json';
import modTerms from './modGameTerms.json';
import {createGameLexicon,termLanguage} from './gameTerms.mjs';
export const gameTerms=createGameLexicon({...terms,...modTerms});
const KEY='chronicles.game-language';
const listeners=new Set();
function read(){try{return termLanguage(window.localStorage.getItem(KEY));}catch{return null;}}
let current=read()||'es';
function notify(){for(const listener of listeners)listener();}
export function setGameLanguage(language){
 const next=termLanguage(language);if(next===current)return;
 current=next;try{window.localStorage.setItem(KEY,next);}catch{}notify();
}
function sync(e){if(e.key===KEY||e.key===null){const next=read();if(next!==null&&current!==next){current=next;notify();}}}
function subscribe(listener){
 if(listeners.size===0){window.addEventListener('storage',sync);const next=read();if(next!==null)current=next;}
 listeners.add(listener);
 return ()=>{listeners.delete(listener);if(listeners.size===0)window.removeEventListener('storage',sync);};
}
const snapshot=()=>current;
export function useGameLanguage(){return useSyncExternalStore(subscribe,snapshot,()=> 'es');}
