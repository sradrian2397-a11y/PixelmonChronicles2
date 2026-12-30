export const ITEMS = Object.freeze({
  poke_ball: {name:'Poké Ball',registry:'pixelmon:poke_ball',variant:'poke_ball',week:1},
  premier_ball: {name:'Honor Ball',registry:'pixelmon:poke_ball',variant:'premier_ball',week:1},
  potion: {name:'Poción',registry:'pixelmon:potion',week:1},
  fresh_water: {name:'Agua fresca',registry:'pixelmon:fresh_water',week:1},
  great_ball: {name:'Super Ball',registry:'pixelmon:poke_ball',variant:'great_ball',week:2},
  super_potion: {name:'Superpoción',registry:'pixelmon:super_potion',week:2},
  revive: {name:'Revivir',registry:'pixelmon:revive',week:2},
  ether: {name:'Éter',registry:'pixelmon:ether',week:2},
  ultra_ball: {name:'Ultra Ball',registry:'pixelmon:poke_ball',variant:'ultra_ball',week:3},
  hyper_potion: {name:'Hiperpoción',registry:'pixelmon:hyper_potion',week:3},
  max_revive: {name:'Revivir máximo',registry:'pixelmon:max_revive',week:3},
  dusk_ball: {name:'Ocaso Ball',registry:'pixelmon:poke_ball',variant:'dusk_ball',week:4},
  quick_ball: {name:'Veloz Ball',registry:'pixelmon:poke_ball',variant:'quick_ball',week:4},
  full_restore: {name:'Restaura todo',registry:'pixelmon:full_restore',week:4},
  protein: {name:'Proteína',registry:'pixelmon:protein',week:6},
  calcium: {name:'Calcio',registry:'pixelmon:calcium',week:6},
  carbos: {name:'Carburante',registry:'pixelmon:carbos',week:6},
  mint_adamant: {name:'Menta firme',registry:'pixelmon:mint_adamant',week:6},
  mint_modest: {name:'Menta modesta',registry:'pixelmon:mint_modest',week:6},
  mint_jolly: {name:'Menta alegre',registry:'pixelmon:mint_jolly',week:6},
  mint_timid: {name:'Menta miedosa',registry:'pixelmon:mint_timid',week:6}
});
const KEY_WEEK = [1,2,4,6];
export const personalWeek = day => Math.min(6, Math.ceil(day / 7));
const isInt = (n,min,max) => Number.isInteger(n) && n >= min && n <= max;
export const readReward = raw => typeof raw === 'string' ? JSON.parse(raw) : raw;
export function validateReward(day, raw) {
  if (!isInt(day,1,366) || !raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Recompensa inválida.');
  const {pokedolares,items,keys} = raw;
  const medallions=Object.hasOwn(raw,'medallions')?raw.medallions:0;
  if (!isInt(medallions,0,100) || !isInt(pokedolares,0,10000000) || !Array.isArray(items) || items.length>12 ||
      !Array.isArray(keys) || keys.length !== 4 || keys.some(k=>!isInt(k,0,100)))
    throw Error('Comprueba las cantidades de PD, objetos, llaves y medallones.');
  const week = personalWeek(day);
  const seen = new Set();
  for (const item of items) {
    if (!item || !Object.hasOwn(ITEMS,item.code) || ITEMS[item.code].week > week ||
        !isInt(item.quantity,1,64) || seen.has(item.code)) throw Error('Objeto repetido, no permitido aún o cantidad inválida.');
    seen.add(item.code);
  }
  if (keys.some((n,i)=>n>0 && KEY_WEEK[i]>week)) throw Error('Llave no disponible en esta semana.');
  if (pokedolares===0 && items.length===0 && keys.every(n=>n===0) && medallions===0) throw Error('La recompensa debe contener algo.');
  return {pokedolares,items:items.map(({code,quantity})=>({code,quantity})),keys:[...keys],...(Object.hasOwn(raw,'medallions')?{medallions}:{})};
}
export function rewardText(raw) {
  const reward = readReward(raw);
  return [
    ...(reward.pokedolares ? [reward.pokedolares.toLocaleString('es-ES')+' PD'] : []),
    ...reward.items.map(i=>i.quantity+' × '+(ITEMS[i.code]?.name || i.code)),
    ...reward.keys.flatMap((n,i)=>n?[n+' × Llave '+(i+1)]:[]),
    ...(reward.medallions?[reward.medallions+' × Medallón Onírico']:[])
  ].join(' · ');
}
export function snapshot(day, raw) {
  const reward=validateReward(day,readReward(raw));
  return {...reward,items:reward.items.map(i=>({...i,registry:ITEMS[i.code].registry,variant:ITEMS[i.code].variant || null,name:ITEMS[i.code].name})),text:rewardText(reward)};
}
