import labels from './pokedexLabels.json';

const WORDS = {
    ...labels,
    NORMAL:'Normal', FIRE:'Fuego', WATER:'Agua', ELECTRIC:'Eléctrico', GRASS:'Planta', ICE:'Hielo', FIGHTING:'Lucha', POISON:'Veneno', GROUND:'Tierra', FLYING:'Volador', PSYCHIC:'Psíquico', BUG:'Bicho', ROCK:'Roca', GHOST:'Fantasma', DRAGON:'Dragón', DARK:'Siniestro', STEEL:'Acero', FAIRY:'Hada',
    MALE:'Macho', FEMALE:'Hembra', GENDERLESS:'Sin género', DAY:'Día', NIGHT:'Noche', DAWN:'Amanecer', DUSK:'Atardecer', MORNING:'Mañana', MIDDAY:'Mediodía', AFTERNOON:'Tarde', MIDNIGHT:'Medianoche', CLEAR:'Despejado', RAIN:'Lluvia', STORM:'Tormenta', THUNDER:'Tormenta', LAND:'Tierra firme', AIR:'Aire', UNDERGROUND:'Subterráneo', SURFACE_WATER:'Superficie del agua', SEAFLOOR:'Fondo marino', WATER_SURFACE:'Superficie del agua', LAVA:'Lava', TREE_TOP:'Copas de árboles',
    MEDIUM_SLOW:'Medio lento', MEDIUM_FAST:'Medio rápido', FAST:'Rápido', SLOW:'Lento', ERRATIC:'Errático', FLUCTUATING:'Fluctuante',
    leveling:'Subir de nivel', interact:'Usar un objeto / interactuar', trade:'Intercambio', ticking:'Condición automática', base:'Normal',
    MINUTES:'minutos', HOURS:'horas', SECONDS:'segundos', TICKS:'ticks', add:'Añadir', multiply:'Multiplicar',
    'tag:swamps':'Pantanos','tag:forests':'Bosques','tag:mountainous':'Montañas','tag:mesas':'Mesas','tag:birches':'Abedulares','tag:beaches':'Playas','tag:lakes':'Lagos','tag:rivers':'Ríos','tag:oceans':'Océanos','tag:plains':'Llanuras','tag:deserts':'Desiertos','tag:savannas':'Sabanas','tag:jungles':'Selvas'
};
const FIELDS = {
    eggGroups:'Grupos huevo', experienceGroup:'Curva de experiencia', evYields:'EV que otorga', possibleGenders:'Géneros', movement:'Movilidad',
    hp:'PS', attack:'Ataque', defense:'Defensa', specialAttack:'Ataque especial', specialDefense:'Defensa especial', speed:'Velocidad',
    ATTACK:'Ataque', DEFENSE:'Defensa', SPECIAL_ATTACK:'Ataque especial', SPECIAL_DEFENSE:'Defensa especial', SPEED:'Velocidad',
    rideable:'Montura', canFly:'Puede volar', canSurf:'Puede navegar', canRideShoulder:'Puede ir al hombro',
    baseExp:'Experiencia base', baseFriendship:'Amistad base', spawnLevel:'Nivel base de aparición', spawnLevelRange:'Rango de nivel', spawnLocations:'Ubicaciones',
    time:'Momento del día', times:'Horario', weathers:'Clima', weather:'Clima', minY:'Altura mínima (Y)', maxY:'Altura máxima (Y)', minLightLevel:'Luz mínima', maxLightLevel:'Luz máxima',
    baseBlock:'Bloque bajo el Pokémon', neededNearbyBlocks:'Bloques cercanos necesarios', onRoute:'En una ruta', routeBiome:'Biomas de la ruta', routeRoamer:'Pokémon errante', routeTier:'Nivel de ruta', variant:'Variante', researches:'Investigaciones', moonPhase:'Fase lunar', structures:'Estructuras', partyHeadSpecies:'Primer Pokémon del equipo', realWorldSpawnTimes:'Fechas reales', monthOfYear:'Mes', dayOfMonth:'Día', biomes:'Biomas', stringBiomes:'Biomas', dimensions:'Dimensiones',
    friendship:'Amistad', withPokemon:'Pokémon en el equipo', withTypes:'Tipos en el equipo', withForms:'Formas en el equipo', move:'Movimiento', uses:'Usos', item:'Objeto', itemID:'Objeto', critical:'Golpes críticos', attackName:'Movimiento conocido', type:'Tipo', possiblePalettes:'Variantes', evolutionRock:'Roca evolutiva', maxRangeSquared:'Distancia máxima al cuadrado', chance:'Probabilidad', stat1:'Primera estadística', stat2:'Segunda estadística', ratio:'Proporción', genders:'Géneros', recoil:'Daño de retroceso', health:'Salud perdida', shiny:'Variocolor', minAltitude:'Altitud mínima', nuggets:'Pepitas', natures:'Naturalezas', evolutionScroll:'Pergamino', blocksToWalk:'Bloques recorridos', amount:'Cantidad',
    multiplier:'Multiplicador', condition:'Condiciones', anticondition:'Condiciones excluyentes', spec:'Pokémon', min_value:'Mínimo', max_value:'Máximo', spawn_range_minimum:'Distancia mínima', spawn_range_maximum:'Distancia máxima', x:'X', y:'Y', z:'Z'
};
const EVO = { time:'Horario',party:'Equipo',friendship:'Amistad',moveUses:'Usos de un movimiento',heldItem:'Objeto equipado',biome:'Bioma',critical:'Golpes críticos',move:'Movimiento conocido',status:'Estado',hasPalette:'Variante',moveType:'Tipo de movimiento',evolutionRock:'Roca evolutiva',chance:'Probabilidad',statRatio:'Relación de estadísticas',gender:'Género',recoil:'Daño de retroceso',healthAbsence:'Salud perdida',shiny:'Variocolor',highAltitude:'Altitud',weather:'Clima',nuggets:'Pepitas',nature:'Naturaleza',evolutionScroll:'Pergamino evolutivo',blocksWalkedOutsideBall:'Caminar fuera de la Poké Ball',insideBattle:'Durante un combate',gimmighoulCoins:'Monedas de Gimmighoul' };
const own = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);
export const humanize = text => String(text).replace(/^#?[^:]+:/,'').split('/').pop().replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_-]+/g,' ').toLowerCase().replace(/^./,c=>c.toUpperCase());
export function friendly(v) {
    if (v == null || v === '') return '—';
    if (typeof v === 'boolean') return v ? 'Sí' : 'No';
    if (Array.isArray(v)) return v.map(friendly).join(', ') || '—';
    if (typeof v === 'object') return Object.entries(v).filter(([,x])=>hasValue(x)).map(([k,x])=>fieldLabel(k)+': '+friendly(x)).join(' · ') || '—';
    if (typeof v !== 'string') return v;
    if (own(WORDS,v)) return WORDS[v];
    if (v.startsWith('#') || v.includes(':spawning/')) {const tag='tag:'+v.split('/').pop();return own(WORDS,tag)?WORDS[tag]:'Grupo: '+humanize(v);}
    if (v.includes(':') || /^[A-Z0-9_]+$/.test(v) || v.includes('_')) return humanize(v);
    return v;
}
const fieldLabel = k => own(FIELDS,k)?FIELDS[k]:humanize(k);
export const hasValue = v => v != null && v !== '' && (typeof v !== 'object' || Object.keys(v).length > 0);
export const recordFacts = (record,exclude=[]) => record && typeof record==='object' && !Array.isArray(record) ? Object.entries(record).filter(([k,v])=>!exclude.includes(k)&&hasValue(v)).map(([k,v])=>[fieldLabel(k),k==='chance'&&typeof v==='number'?(v*100).toLocaleString('es-ES',{maximumFractionDigits:2})+'%':friendly(v)]) : [];
export const evolutionTitle = c => EVO[c?.evoConditionType] || 'Requisito adicional';
export const evolutionFacts = c => recordFacts(c,['evoConditionType']);
export function spawnFacts(c,skipBiomes=false) {return recordFacts(c,skipBiomes?['biomes','stringBiomes','routeBiome','dimensions']:[]);}
export function durationLabel(d) {return [d.type==='add'?'Duración añadida':friendly(d.type), [d.amount,friendly(d.unit)].join(' ')];}
export const ruleType = selector => /^type[12]:/.test(selector||'')?friendly(selector.split(':')[1]):friendly(selector);

const SPAWN_LOCATIONS={
 Land:'Tierra firme',Grass:'Hierba',Curry:'Curry',Headbutt:'Golpe cabeza','Sweet Scent':'Dulce aroma',
 Air:'Aire',Water:'Agua',Underground:'Subterráneo','Super Rod':'Supercaña','Tree Top':'Copa de los árboles',
 'Rock Smash':'Golpe roca','Good Rod':'Caña buena',Indoors:'Interiores',Manmade:'Construcciones',
 'Cave Rock':'Roca de cueva',Seafloor:'Fondo marino',Forage:'Recolección','Old Rod':'Caña vieja',
 'Underground Water':'Agua subterránea','Lava Floor':'Fondo de lava','Good Rod Lava':'Caña buena (lava)',
 'Super Rod Lava':'Supercaña (lava)','Surface Water':'Superficie del agua','Old Rod Lava':'Caña vieja (lava)',
 'Curry Spicy':'Curry picante','Curry Dry':'Curry seco','Curry Sweet':'Curry dulce','Curry Bitter':'Curry amargo',
 'Curry Sour':'Curry ácido','Underground Lava':'Lava subterránea','Surface Lava':'Superficie de lava',
 'Liquid Floor':'Fondo de líquido'
};
export const spawnLocationLabel=v=>Array.isArray(v)?v.map(spawnLocationLabel).join(', ')||'—':SPAWN_LOCATIONS[v]||friendly(v);
export function spawnWeightLabel(v){
 if(v==null||v==='')return '—';
 const n=Number(v);
 return Number.isFinite(n)?n.toLocaleString('es-ES',{maximumFractionDigits:8,useGrouping:false}):String(v);
}
export function biomeSource(id){
 const ns=String(id||'').replace(/^#/,'').split(':')[0];
 return {minecraft:'Minecraft',biomesoplenty:'Biomes O’ Plenty',pixelmon:'Pixelmon',chronicles:'Chronicles'}[ns]||ns;
}
