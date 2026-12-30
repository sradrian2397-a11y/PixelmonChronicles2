/* global BigInt:readonly */
import axios from 'axios';
import {ENV} from './env.js';
import {attachRequestSecurity} from './requestSecurity.js';
export const api=attachRequestSecurity(axios.create({baseURL:ENV.REACT_APP_BACKEND_URL+'/api/shops',withCredentials:true}));
export const format=n=>Number(n).toLocaleString('es-ES');
export const errorText=(e,fallback='No se pudieron consultar las tiendas.')=>e.response?.data?.message||fallback;
export const packSizes=p=>[1,...(p.discount5!=null?[5]:[]),...(p.discount10!=null?[10]:[])];
export const packCost=(p,n)=>Math.floor(p.price*n*(100-(n===1?0:p['discount'+n]??0))/100);
export const normalized=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const types={NORMAL:'Normal',FIRE:'Fuego',WATER:'Agua',ELECTRIC:'Eléctrico',GRASS:'Planta',ICE:'Hielo',FIGHTING:'Lucha',POISON:'Veneno',GROUND:'Tierra',FLYING:'Volador',PSYCHIC:'Psíquico',BUG:'Bicho',ROCK:'Roca',GHOST:'Fantasma',DRAGON:'Dragón',DARK:'Siniestro',STEEL:'Acero',FAIRY:'Hada',PHYSICAL:'Físico',SPECIAL:'Especial',STATUS:'Estado'};
export function canAfford(wallet,p){
  try{return wallet!=null&&BigInt(wallet[p.currency])>=BigInt(p.price);}catch{return false;}
}
export const unique=values=>[...new Set(values.filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),'es'));
