import {problem} from './gachaRules.js';
export const adminTestsEnabled=()=>process.env.CHRONICLES_ADMIN_REWARD_TESTS==='1';
export const canTestRewards=(state,role,enabled=adminTestsEnabled())=>enabled&&role==='administrador'&&['draft','scheduled'].includes(state.status);
export function chamberWeek(state,role,testWeek,enabled=adminTestsEnabled()){
 if(testWeek!==undefined){
  if(!Number.isInteger(testWeek)||testWeek<1||testWeek>6)throw problem(400,'Semana de prueba inválida.');
  if(!canTestRewards(state,role,enabled))throw problem(403,'Las pruebas reales están desactivadas o la temporada está en curso.');
  return testWeek;
 }
 if(state.status!=='active')throw problem(409,'Este gacha todavía no está disponible en la temporada.');
 return state.progression_week;
}
