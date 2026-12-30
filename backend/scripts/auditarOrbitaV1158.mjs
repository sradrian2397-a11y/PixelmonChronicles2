import 'dotenv/config';
import {pool} from '../config/db.js';
import {getSeason} from '../services/season.service.js';
import {loadWeeklyPools,weeklyLevelCaps,publicRates,emptyCounters} from '../services/weeklyRules.js';
try{
 const [[row]]=await pool.query('SELECT DATABASE() AS db');
 const local=['localhost','127.0.0.1','::1'].includes(process.env.DB_HOST||'localhost')&&/^s1_bot_pruebas(?:_[0-9_]+)?$/.test(row.db);
 const stage=row.db==='s1_stag'&&process.env.DB_HOST==='db'&&process.env.DB_USER==='chronicles_stage';
 if(row.db!==process.env.DB_NAME||(!local&&!stage))throw Error('Solo DEV o STAGING autorizado.');
 const {id,state}=await getSeason();
 const caps=weeklyLevelCaps(state);
 console.log('BASE:',row.db,'LIMITES:',caps.join(', '),'SOLO LECTURA. No compartir con jugadores: contiene semanas futuras.');
 let complete=true;
 for(let week=1;week<=7;week++){
  const w=Math.min(week,6), pools=await loadWeeklyPools(pool,id,w,caps);
  console.log('\nSEMANA '+week+' | nivel '+caps[w-1]+' | máximo premio '+caps[Math.min(w,5)]);
  const rates=publicRates(pools,emptyCounters());
  if(rates.some(r=>!r.available))complete=false;
  console.table(rates.map(r=>({
   Rareza:r.rarity, 'Base %':r.available?(100*r.weight/r.totalWeight).toFixed(3):'0', Especies:r.species,
   ...Object.fromEntries(Object.entries(r.rotation).map(([group,v])=>[group,v.species+' ('+v.percent.toFixed(2)+'%)'])),
   Ejemplos:Object.entries(r.rotation).filter(([,v])=>v.percent>0).map(([g])=>g+': '+pools[r.rarity].filter(p=>p.group===g).sort((a,b)=>a.dex-b.dex).slice(0,3).map(p=>p.displayName+' Nv.'+p.level+(r.rarity==='SSR'?' ★':'')).join(', ')).join(' | ')
  })));
 }
 if(!complete)throw Error('Una o mas rarezas sin especies: revisar catalogo antes de invitar testers.');
 console.log('AUDITORIA CORRECTA: las siete rarezas disponibles en semanas 1–7. Sin escrituras.');
}catch(e){console.error('DETENIDO:',e.message);process.exitCode=1;}
finally{await pool.end();}
