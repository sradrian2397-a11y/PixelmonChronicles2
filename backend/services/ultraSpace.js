import {readFileSync} from 'node:fs';
const metadata=JSON.parse(readFileSync(new URL('../data/weekly-pokemon.json',import.meta.url),'utf8'));
export const ultraBeasts=new Set(metadata.filter(p=>p.ultrabeast).map(p=>Number(p.dex)));
export const isUltraBeast=dex=>ultraBeasts.has(Number(dex));
export const ultraOpen=(week,gate)=>Number.isInteger(Number(gate))&&Number(gate)>=1&&Number(gate)<=6&&Number(week)>=Number(gate);
export async function readUltraWeek(db,seasonId){
 const [rows]=await db.execute('SELECT ultraspace_week FROM chronicles_seasons WHERE id=?',[seasonId]);
 if(rows.length!==1)throw Error('Temporada no configurada');
 const week=Number(rows[0].ultraspace_week);
 if(!Number.isInteger(week)||week<0||week>6)throw Error('Configuración del Ultraespacio no válida');
 return week;
}
