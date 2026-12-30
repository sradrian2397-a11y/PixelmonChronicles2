import {seasonState} from './seasonCalendar.js';

// The selector is intentionally restricted to local, disposable test databases.
// Check DATABASE() as well as environment configuration before exposing it.
export function demoEnvironment(env=process.env, database=env.DB_NAME) {
 return ['localhost','127.0.0.1','::1'].includes(env.DB_HOST||'localhost')
   && /^s1_bot_pruebas(?:_[0-9_]+)?$/.test(env.DB_NAME||'') && database===env.DB_NAME;
}
export function demoProjection(alias='s') {
 return (demoEnvironment()?alias+'.demo_week':'0')+' AS demo_week,DATABASE() AS demo_database';
}
export function demoSelection(season,env=process.env) {
 const week=Number(season?.demo_week);
 return demoEnvironment(env,season?.demo_database??null)&&!season.start_date&&Number.isInteger(week)&&week>=1&&week<=7&&Math.ceil(Number(season.duration_days)/7)>=week?week:0;
}
export function calendarWithDemo(season,weeks,today,env=process.env) {
 const state=seasonState(season,weeks,today);
 return {...state,demo_available:state.status==='draft'&&demoEnvironment(env,season.demo_database??null),demo_week:demoSelection(season,env)};
}
export function gameplayState(state) {
 if(state.status!=='draft'||!state.demo_available||!state.demo_week)return state;
 const week=state.demo_week, progression_week=Math.min(week,6);
 const max_level=Number(state.weeks.find(w=>Number(w.week_number)===progression_week)?.max_level);
 if(!Number.isInteger(max_level)||max_level<1||max_level>100)throw Error('Calendario de demostración inválido.');
 return {...state,calendar_status:'draft',status:'active',demo:true,can_edit:false,week,progression_week,max_level,
   day:Math.min(week*7,state.duration_days),next_week_date:null};
}
export function validateDemoWeek(state,body) {
 if(!state.demo_available||state.status!=='draft')throw Object.assign(Error('La demostración solo está disponible durante la preparación en la base de pruebas local.'),{status:409});
 if(!Number.isInteger(body?.week)||body.week<0||body.week>7||body.week>Math.ceil(state.duration_days/7))throw Object.assign(Error('Selecciona una semana válida (1–7) o desactiva la demostración.'),{status:400});
 return body.week;
}
