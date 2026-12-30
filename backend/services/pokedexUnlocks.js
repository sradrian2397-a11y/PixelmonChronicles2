import {isUltraBeast,readUltraWeek,ultraOpen} from './ultraSpace.js';
import {demoProjection,demoSelection} from './demoWeek.js';
import { SEASON_CODE, localDate } from './seasonCalendar.js';

export const TYPE_CODES=Object.freeze(['NORMAL','FIRE','WATER','ELECTRIC','GRASS','ICE','FIGHTING','POISON','GROUND','FLYING','PSYCHIC','BUG','ROCK','GHOST','DRAGON','DARK','STEEL','FAIRY']);
export function progression(season,today=localDate()){
 const demo=demoSelection(season);if(demo)return Math.min(6,demo);
 if(!season?.start_date || today<season.start_date)return 1;
 // Tras finalizar, la Pokédex conserva lo descubierto; misma progresión de seis semanas.
 const elapsed=(Date.parse(today+'T00:00:00Z')-Date.parse(season.start_date+'T00:00:00Z'))/86400000;
 return Math.min(6,Math.floor(elapsed/7)+1);
}
export function normalizeTypeWeeks(body){
 if(!body || typeof body!=='object' || Array.isArray(body) || Object.keys(body).length!==18 ||
 TYPE_CODES.some(t=>!Object.hasOwn(body,t)||!Number.isInteger(body[t])||body[t]<0||body[t]>6)){
  const e=Error('Configura los 18 tipos con semanas de 1 a 6, o 0 para no desbloquear.');e.status=400;throw e;
 }
 return TYPE_CODES.map(t=>[t,body[t]]).filter(([,w])=>w>0);
}
export function resolveAvailability(forms,typeWeeks,week,ultraWeek=0){
 const byId=new Map(forms.map(f=>[String(f.id),f]));
 const schedule=new Map(typeWeeks.map(t=>[t.type_code,Number(t.week_number)]));
 const formWeeks=new Map(), pokemonWeeks=new Map(), visibleForms=new Set(), visiblePokemon=new Set(), eligible=new Map();
 function types(f){
  const seen=new Set();
  while(f&&!f.tipo1&&!seen.has(String(f.id))){
   seen.add(String(f.id));const parent=byId.get(String(f.hereda_de_id));
   f=parent&&String(parent.pokemon_id)===String(f.pokemon_id)?parent:null;
  }
  return f?[f.tipo1,f.tipo2]:[];
 }
 for(const f of forms){
  if(Number(f.pokemon_id)===0)continue;
  const typeWeek=Math.min(...types(f).map(t=>schedule.get(t)??Infinity));
  const first=isUltraBeast(f.pokemon_id)?(ultraWeek>=1&&ultraWeek<=6?Math.max(typeWeek,ultraWeek):Infinity):typeWeek;
  if(!Number.isFinite(first))continue;
  const id=String(f.id),pid=String(f.pokemon_id);
  formWeeks.set(id,first);pokemonWeeks.set(pid,Math.min(first,pokemonWeeks.get(pid)??Infinity));
  if(first<=week){
   visibleForms.add(id);visiblePokemon.add(pid);
   const current=eligible.get(pid);
   if(!current||Number(f.es_predeterminada)>Number(current.es_predeterminada))eligible.set(pid,f);
  }
 }
 return {formWeeks,pokemonWeeks,visibleForms,visiblePokemon,eligible};
}
export async function getAvailability(db,{seasonId,week,today=localDate()}={}){
 if(seasonId==null){
  const [seasons]=await db.execute(`SELECT s.id,DATE_FORMAT(s.start_date,'%Y-%m-%d') AS start_date,s.duration_days,${demoProjection()} FROM chronicles_seasons s WHERE s.code=?`,[SEASON_CODE]);
  if(seasons.length!==1)throw Error('Temporada no configurada');
  seasonId=seasons[0].id;week=progression(seasons[0],today);
 }
 const [schedule]=await db.execute('SELECT type_code,week_number FROM chronicles_pokedex_type_weeks WHERE season_id=? AND week_number<=?',[seasonId,week]);
 const [forms]=await db.execute('SELECT id,pokemon_id,clave,nombre_espanol,es_predeterminada,hereda_de_id,tipo1,tipo2,sprite_shiny FROM pdx_pokemon_forms ORDER BY es_predeterminada DESC,id');
 const ultraWeek=await readUltraWeek(db,seasonId);
 const visible=resolveAvailability(forms,schedule,week,ultraWeek);
 const visibleSpawnForms=new Set();
 for(const f of forms){
  if(!visible.visibleForms.has(String(f.id)))continue;
  const pid=String(f.pokemon_id);
  visibleSpawnForms.add(pid+':'+String(f.clave||'base').toLowerCase());
  if(Number(f.es_predeterminada))visibleSpawnForms.add(pid+':');
 }
 // Sólo uso interno: no se devuelve la semana futura, la configuración ni los conjuntos al cliente.
 return {...visible,ultraSpaceOpen:ultraOpen(week,ultraWeek),visibleSpawnForms};
}
// Sólo el administrador obtiene los 18 tipos y sus semanas futuras.
export async function adminTypeWeeks(db,userId,body){
 const conn=await db.getConnection();
 try{
  await conn.beginTransaction();
  const [users]=await conn.execute('SELECT rol FROM users WHERE id=?',[userId]);
  if(users[0]?.rol!=='administrador'){const e=Error('Acceso denegado.');e.status=403;throw e;}
  const [seasons]=await conn.execute("SELECT id,DATE_FORMAT(start_date,'%Y-%m-%d') AS start_date FROM chronicles_seasons WHERE code=? FOR UPDATE",[SEASON_CODE]);
  if(seasons.length!==1)throw Error('Temporada no configurada');
  const s=seasons[0],can_edit=!s.start_date||s.start_date>localDate();
  if(body!==undefined){
   if(!can_edit){const e=Error('La temporada ya ha comenzado.');e.status=409;throw e;}
   const assignments=normalizeTypeWeeks(body);
   if(s.start_date&&!assignments.some(([,week])=>week===1)){
    const e=Error('La temporada está programada: debe conservar al menos un tipo en la semana 1.');e.status=400;throw e;
   }
   await conn.execute('DELETE FROM chronicles_pokedex_type_weeks WHERE season_id=?',[s.id]);
   for(const [type,week] of assignments)await conn.execute('INSERT INTO chronicles_pokedex_type_weeks(season_id,type_code,week_number) VALUES(?,?,?)',[s.id,type,week]);
  }
  const [rows]=await conn.execute('SELECT type_code,week_number FROM chronicles_pokedex_type_weeks WHERE season_id=?',[s.id]);
  const weeks=Object.fromEntries(TYPE_CODES.map(t=>[t,0]));
  for(const row of rows)weeks[row.type_code]=Number(row.week_number);
  const [forms]=await conn.execute('SELECT id,pokemon_id,clave,es_predeterminada,hereda_de_id,tipo1,tipo2 FROM pdx_pokemon_forms ORDER BY es_predeterminada DESC,id');
  const [species]=await conn.execute('SELECT id,nombre_original,nombre_espanol FROM pdx_pokemon WHERE id<>0 ORDER BY id');
  const {pokemonWeeks}=resolveAvailability(forms,rows,6,await readUltraWeek(conn,s.id));
  const pokemon=species.map(p=>({id:p.id,name:p.nombre_espanol||p.nombre_original,week:pokemonWeeks.get(String(p.id))??null}));
  await conn.commit();return {weeks,can_edit,pokemon};
 }catch(e){await conn.rollback();throw e;}finally{conn.release();}
}
