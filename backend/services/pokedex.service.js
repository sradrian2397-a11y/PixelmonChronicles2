import { readFileSync } from 'node:fs';
import { getAvailability } from './pokedexUnlocks.js';
import { createSpawnCatalog, filterSpawn } from './pokedexSpawnVisibility.js';
const ITEM_GUIDE=JSON.parse(readFileSync(new URL('../data/pokedex-item-guide.json',import.meta.url),'utf8'));
const ITEM_USES=new Set(['evolution','combat','equipment','capture','medicine','training','berry','fossil','utility','machine','breeding','drop','wild_held','crafting','block','related']);
const STATIC_USES=new Map([...ITEM_USES].map(k=>[k,Object.entries(ITEM_GUIDE).filter(([,v])=>v.categories.includes(k)).map(([id])=>id)]));
// Consultas exclusivamente de lectura sobre el catálogo pdx_*.
// No se aceptan nombres de tabla, columnas ni fragmentos SQL del cliente.
const TYPES = new Set(['NORMAL','FIRE','WATER','ELECTRIC','GRASS','ICE','FIGHTING','POISON','GROUND','FLYING','PSYCHIC','BUG','ROCK','GHOST','DRAGON','DARK','STEEL','FAIRY']);
const METHODS = new Set(['level','tutor','egg','tm','tr','hm','transfer']);
const SPAWNS = new Set(['standard','grass','curry','fishing','headbutt','sweetscent','legendaries','megas','caverock','rocksmash','forage']);
const CATEGORIES = new Set(['PHYSICAL','SPECIAL','STATUS']);
class HttpError extends Error { constructor(status, message){ super(message); this.status=status; } }
const invalid = (message='Parámetro no válido') => { throw new HttpError(400,message); };
const missing = () => { throw new HttpError(404,'Registro no encontrado'); };
function integer(value, name, min, max, fallback){
  if (value===undefined && fallback!==undefined) return fallback;
  if (typeof value !== 'string' || !/^\d{1,10}$/.test(value)) invalid(name+' no válido');
  const n=Number(value);
  if (!Number.isSafeInteger(n)||n<min||n>max) invalid(name+' fuera de rango');
  return n;
}
function text(value,name,max=80){
  if(value===undefined)return '';
  if(typeof value!=='string'||value.length>max||/[\u0000-\u001f\u007f]/u.test(value))invalid(name+' no válido');
  return value.trim();
}
function choice(value,name,allowed,uppercase=false){
  if(value===undefined)return null;
  if(typeof value!=='string')invalid(name+' no válido');
  const v=uppercase?value.toUpperCase():value.toLowerCase();
  if(!allowed.has(v))invalid(name+' no válido');
  return v;
}
function parameters(req,allowed=[]){
  for(const key of Object.keys(req.query||{})){
    if(!allowed.includes(key))invalid('Filtro no reconocido');
    if(typeof req.query[key]!=='string')invalid('Filtro no válido');
  }
  return req.query||{};
}
function pagination(q,max=60){
  const page=integer(q.page,'page',1,2000,1);
  const limit=integer(q.limit,'limit',1,max,30);
  return {page,limit,offset:(page-1)*limit};
}
function search(where,args,q,columns){
  if(!q)return;
  // LOCATE interpreta % y _ literalmente; no interpolamos el texto usuario.
  where.push('('+columns.map(c=>'LOCATE(?, '+c+') > 0').join(' OR ')+')');
  args.push(...columns.map(()=>q));
}
const whereSQL=where=>where.length?' WHERE '+where.join(' AND '):'';
const parseJSON=value=>{
  if(value===null||value===undefined)return null;
  if(typeof value==='object'&&!Buffer.isBuffer(value))return value;
  return JSON.parse(String(value));
};
const placeholders=ids=>ids.map(()=>'?').join(',');
const name=(es,en,key)=>es||en||key;
const formColumns='id,pokemon_id,clave,nombre_espanol,es_predeterminada,hereda_de_id,tipo1,tipo2,hp,ataque,defensa,ataque_especial,defensa_especial,velocidad,altura_modelo,peso,catch_rate,porcentaje_macho,ciclos_huevo,sprite,sprite_shiny';
const statFields=['hp','ataque','defensa','ataque_especial','defensa_especial','velocidad'];
const pokemonColumns='id,clave,nombre_original,nombre_espanol,generacion,descripcion_es';
const moveCols='m.id,m.clave,m.nombre_original,m.nombre_espanol,m.descripcion_es,m.tipo,m.categoria,m.poder,m.precision_base,m.pp,m.pp_max';
const itemCols='i.id,i.registry_id,i.nombre_original,i.nombre_espanol,i.descripcion_es';
const itemFromVariant=`v.id AS variante_id,i.registry_id,i.nombre_original AS item_nombre_original,
i.nombre_espanol AS item_nombre_espanol,v.nombre_original AS variante_nombre_original,
v.nombre_espanol AS variante_nombre_espanol,v.componentes,v.sprite`;
function itemLabel(row){
  const label=row.variante_nombre_espanol||row.variante_nombre_original||
    name(row.item_nombre_espanol,row.item_nombre_original,row.registry_id);
  return {...row,nombre:label,componentes:parseJSON(row.componentes)};
}
function formSummary(f){
  return {...f,nombre:f.nombre_espanol||f.clave,es_predeterminada:Boolean(f.es_predeterminada)};
}
function pokeLabel(p){return {...p,nombre:name(p.nombre_espanol,p.nombre_original,p.clave)};}
function moveLabel(m){return {...m,nombre:name(m.nombre_espanol,m.nombre_original,m.clave)};}
function groupBy(rows,key){
  const map=new Map();
  for(const row of rows){const k=String(row[key]);if(!map.has(k))map.set(k,[]);map.get(k).push(row);}
  return map;
}

export function createPokedexController(pool){
  const rows=async(sql,params=[])=>{const [r]=await pool.execute(sql,params);return r;};
  const first=async(sql,params=[]) => (await rows(sql,params))[0]||null;
  const paged=async(from,select,where,args,order,paging)=>{
    const condition=whereSQL(where);
    const count=await first('SELECT COUNT(*) AS total '+from+condition,args);
    const data=await rows('SELECT '+select+' '+from+condition+' ORDER BY '+order+' LIMIT ? OFFSET ?',[...args,paging.limit,paging.offset]);
    const total=Number(count.total);
    return {data,pagination:{page:paging.page,limit:paging.limit,total,pages:Math.ceil(total/paging.limit)}};
  };
  async function spawnCatalog(visibility){
    const [biomes,dimensions,tags,members]=await Promise.all([
      rows('SELECT id,registry_id,nombre_espanol,nombre_original,mod_disponible FROM pdx_biomas'),
      rows('SELECT id,registry_id,nombre_espanol,mod_disponible FROM pdx_dimensions'),
      rows('SELECT id,registry_id,nombre_espanol FROM pdx_biome_tags'),
      rows('SELECT tag_id,biome_id,child_tag_id FROM pdx_biome_tag_members')
    ]);
    return createSpawnCatalog({biomes,dimensions,tags,members},visibility);
  }
  const pokemonId=req=>integer(req.params.id,'id Pokémon',0,65535);
  const formId=req=>integer(req.params.id,'id forma',1,4294967295);
  const catalogId=req=>integer(req.params.id,'id',1,4294967295);
  function safeFormSummary(f,visibility){const r=formSummary(f);if(r.hereda_de_id!=null&&!visibility.visibleForms.has(String(r.hereda_de_id)))r.hereda_de_id=null;return r;}
  function checkPokemon(id,visibility){if(!visibility.visiblePokemon.has(String(id)))missing();}
  function checkForm(id,visibility){if(!visibility.visibleForms.has(String(id)))missing();}
  function visibleReference(p,form,visibility){return visibility.visiblePokemon.has(String(p))&&(form==null||visibility.visibleForms.has(String(form)));}
  function visibleFormSQL(col,visibility,args,allowNull=false){
    const ids=[...visibility.visibleForms];
    if(!ids.length)return allowNull?col+' IS NULL':'1=0';
    args.push(...ids);
    return '('+col+' IN ('+placeholders(ids)+')'+(allowNull?' OR '+col+' IS NULL':'')+')';
  }
  async function getPokemon(id,visibility){
    checkPokemon(id,visibility);
    const p=await first('SELECT '+pokemonColumns+' FROM pdx_pokemon WHERE id=?',[id]);
    if(!p)missing();return p;
  }
  async function getForms(id,withRaw=false){
    return rows('SELECT '+formColumns+(withRaw?',datos_origen':'')+' FROM pdx_pokemon_forms WHERE pokemon_id=? ORDER BY es_predeterminada DESC,id',[id]);
  }
  async function getForm(id,visibility){
    checkForm(id,visibility);
    const f=await first('SELECT '+formColumns+',datos_origen FROM pdx_pokemon_forms WHERE id=?',[id]);
    if(!f)missing();return f;
  }
  // Las formas parciales se conservan explícitamente. Solo resolvemos un campo ausente
  // a través del padre registrado, con etiqueta de herencia no validada en runtime.
  async function formChain(id,visibility){
    const selected=await getForm(id,visibility);
    const all=await getForms(selected.pokemon_id,true);
    const map=new Map(all.map(f=>[String(f.id),{...f,raw:parseJSON(f.datos_origen)||{}}]));
    const chain=[];const visited=new Set();let current=map.get(String(id));
    while(current&&!visited.has(String(current.id))&&chain.length<64){
      visited.add(String(current.id));chain.push(current);current=map.get(String(current.hereda_de_id));
    }
    return chain;
  }
  function source(chain,key){return chain.find(f=>Object.hasOwn(f.raw,key))||null;}
  function inheritedInfo(selected,origin){return {forma_solicitada:selected.id,forma_origen:origin?.id??null,heredado:Boolean(origin&&origin.id!==selected.id),herencia_no_validada:Boolean(origin&&origin.id!==selected.id)};}
  async function formDetail(id,visibility){
    const chain=await formChain(id,visibility),f=chain[0];
    const {datos_origen,raw,...safe}=f;
    const inherits={};
    const stats=source(chain,'battleStats'),types=source(chain,'types'),abilitySource=source(chain,'abilities');
    for(const [key,origin] of [['estadisticas',stats],['tipos',types],['habilidades',abilitySource]]){
      if(origin&&origin.id!==f.id)inherits[key]=origin.id;
    }
    const result=formSummary(safe);
    if(stats)for(const k of statFields)result[k]=stats[k];
    if(types){result.tipo1=types.tipo1;result.tipo2=types.tipo2;}
    const fieldMap={altura_modelo:'dimensions',peso:'weight',catch_rate:'catchRate',porcentaje_macho:'malePercentage',ciclos_huevo:'eggCycles'};
    for(const [column,key] of Object.entries(fieldMap)){
      if(result[column]===null){
        const origin=source(chain,key);
        if(origin){result[column]=origin[column];if(origin.id!==f.id)inherits[column]=origin.id;}
      }
    }
    for(const k of ['sprite','sprite_shiny']){
      if(!result[k]){const origin=chain.find(x=>x[k]);if(origin){result[k]=origin[k];if(origin.id!==f.id)inherits[k]=origin.id;}}
    }
    const abilities=abilitySource?await rows(`SELECT a.id,a.clave,a.nombre_original,a.nombre_espanol,a.descripcion_es,
       pa.es_oculta,pa.posicion FROM pdx_pokemon_abilities pa
       JOIN pdx_abilities a ON a.id=pa.ability_id WHERE pa.form_id=? ORDER BY pa.es_oculta,pa.posicion`,[abilitySource.id]):[];
    const extra={};
    for(const key of ['eggGroups','experienceGroup','evYields','possibleGenders','movement','spawn','tags']){
      const origin=source(chain,key);
      extra[key]=origin?.raw[key]??null;
      if(origin&&origin.id!==f.id)inherits[key]=origin.id;
    }
    if(result.hereda_de_id!=null&&!visibility.visibleForms.has(String(result.hereda_de_id)))result.hereda_de_id=null;
    for(const k of Object.keys(inherits))if(!visibility.visibleForms.has(String(inherits[k])))inherits[k]=null;
    return {...result,habilidades:abilities.map(a=>({...a,nombre:name(a.nombre_espanol,a.nombre_original,a.clave),es_oculta:Boolean(a.es_oculta)})),datos:extra,herencia:{campos:inherits,requiere_revision:Object.keys(inherits).length>0}};
  }
  function handle(fn,needsVisibility=true){
    return async(req,res)=>{
      try{const visibility=needsVisibility?await getAvailability(pool):null;const response=await fn(req,visibility);return res.json(response);}
      catch(error){
        if(error instanceof HttpError)return res.status(error.status).json({message:error.message});
        // No exponer SQL, parámetros, stack, credenciales ni datos del driver al navegador.
        console.error('[pokedex] Error de consulta:',error?.code||error?.name||'desconocido');
        return res.status(500).json({message:'No se pudo consultar la Pokédex.'});
      }
    };
  }
  // All predicates use SQL columns or parameters, never SQL supplied by the browser.
  const itemRelations={
    evolution:`EXISTS (SELECT 1 FROM pdx_pokemon_evoluciones e LEFT JOIN pdx_item_variants ev ON ev.id=e.item_variant_id
      WHERE ev.item_id=i.id OR JSON_CONTAINS(e.datos_origen,JSON_OBJECT('item',JSON_OBJECT('itemID',i.registry_id)),'$.conditions')=1)`,
    machine:`EXISTS (SELECT 1 FROM pdx_technical_machines tm JOIN pdx_item_variants v ON v.id=tm.item_variant_id WHERE v.item_id=i.id)`,
    breeding:`EXISTS (SELECT 1 FROM pdx_breeding_items b JOIN pdx_item_variants v ON v.id=b.item_variant_id WHERE v.item_id=i.id)`,
    drop:`EXISTS (SELECT 1 FROM pdx_pokemon_drops d JOIN pdx_item_variants v ON v.id=d.item_variant_id WHERE v.item_id=i.id AND (d.probabilidad IS NULL OR d.probabilidad>0))`,
    wild_held:`EXISTS (SELECT 1 FROM pdx_pokemon_held_items h JOIN pdx_item_variants v ON v.id=h.item_variant_id WHERE v.item_id=i.id AND (h.probabilidad IS NULL OR h.probabilidad>0))`
  };
  const usageCols=Object.entries(itemRelations).map(([k,expr])=>expr+' AS uso_'+k).join(',');
  function itemWithUses(row){
    const categories=new Set(ITEM_GUIDE[row.registry_id]?.categories||[]);
    const clean={...row};
    for(const k of Object.keys(itemRelations)){if(Number(row['uso_'+k]))categories.add(k);delete clean['uso_'+k];}
    return {...clean,nombre:name(row.nombre_espanol,row.nombre_original,row.registry_id),usos:[...categories]};
  }
  return {
    listPokemon:handle(async (req,visibility)=>{
      const q=parameters(req,['q','type','type2','drop','generation','page','limit']);
      const paging=pagination(q),where=[],args=[],formWhere=['f2.pokemon_id=p.id'],formArgs=[];
      formWhere.push(visibleFormSQL('f2.id',visibility,formArgs));
      const keyword=text(q.q,'q'),type=choice(q.type,'type',TYPES,true),type2=choice(q.type2,'type2',TYPES,true),drop=text(q.drop,'drop');
      if(type&&type2&&type===type2)invalid('Selecciona dos tipos diferentes');
      if(keyword&&/^\d{1,5}$/.test(keyword)){where.push('p.id=?');args.push(Number(keyword));}
      else search(where,args,keyword,['p.nombre_espanol','p.nombre_original']);
      if(q.generation!==undefined){where.push('p.generacion=?');args.push(integer(q.generation,'generation',0,99));}

      // Los dos tipos se tratan como una combinación, sin importar su orden.
      // Las variantes parciales conservan ambos tipos de su forma padre si no tienen tipo1 propio.
      const candidateType1='COALESCE(f2.tipo1,parent2.tipo1)';
      const candidateType2='CASE WHEN f2.tipo1 IS NULL THEN parent2.tipo2 ELSE f2.tipo2 END';
      for(const wanted of [type,type2])if(wanted){
        formWhere.push(`(${candidateType1}=? OR ${candidateType2}=?)`);
        formArgs.push(wanted,wanted);
      }
      if(drop){
        // Una referencia completa (minecraft:redstone) busca el identificador exacto.
        // Un texto normal busca también nombres traducidos, originales y variantes.
        const dropWhere=[],dropArgs=[];
        if(/^[a-z0-9_.-]+:[a-z0-9_./-]+$/i.test(drop)){
          dropWhere.push('di.registry_id=?');dropArgs.push(drop.toLowerCase());
        } else {
          search(dropWhere,dropArgs,drop,['di.nombre_espanol','di.nombre_original','di.registry_id','dv.nombre_espanol','dv.nombre_original']);
        }
        // El objeto debe caer de la misma forma que cumple los filtros de tipo,
        // o de una regla general de la especie. No incluye objetos equipados.
        formWhere.push(`EXISTS (SELECT 1 FROM pdx_pokemon_drops d
          JOIN pdx_item_variants dv ON dv.id=d.item_variant_id
          JOIN pdx_items di ON di.id=dv.item_id
          WHERE d.pokemon_id=p.id AND (d.form_id IS NULL OR d.form_id=f2.id)
          AND (d.probabilidad IS NULL OR d.probabilidad>0) AND ${dropWhere.join(' AND ')})`);
        formArgs.push(...dropArgs);
      }
      // Una sola ficha por especie. Priorizar la forma predeterminada si cumple todos
      // los filtros; en caso contrario mostrar una forma alternativa que sí los cumple.
      const from=`FROM pdx_pokemon p JOIN pdx_pokemon_forms f ON f.id=(
          SELECT f2.id FROM pdx_pokemon_forms f2
          LEFT JOIN pdx_pokemon_forms parent2 ON parent2.id=f2.hereda_de_id AND parent2.pokemon_id=f2.pokemon_id
          WHERE ${formWhere.join(' AND ')}
          ORDER BY f2.es_predeterminada DESC,f2.id LIMIT 1)
          LEFT JOIN pdx_pokemon_forms parent_form ON parent_form.id=f.hereda_de_id AND parent_form.pokemon_id=f.pokemon_id`;
      const result=await paged(from,`p.id,p.clave,p.nombre_original,p.nombre_espanol,p.generacion,
      f.id AS form_id,f.clave AS form_clave,f.es_predeterminada AS form_default,f.nombre_espanol AS form_name,
      COALESCE(f.tipo1,parent_form.tipo1) AS tipo1,
      CASE WHEN f.tipo1 IS NULL THEN parent_form.tipo2 ELSE f.tipo2 END AS tipo2,
      COALESCE(f.sprite,parent_form.sprite) AS sprite,COALESCE(f.sprite_shiny,parent_form.sprite_shiny) AS sprite_shiny`,where,[...formArgs,...args],'p.id',paging);
      return {...result,data:result.data.map(pokeLabel)};
    }),
    detailPokemon:handle(async (req,visibility)=>{
      const q=parameters(req,['formId']);const id=pokemonId(req),p=await getPokemon(id,visibility),forms=(await getForms(id)).filter(f=>visibility.visibleForms.has(String(f.id)));
      if(!forms.length)return {...pokeLabel(p),formas:[],forma:null};
      const fid=q.formId===undefined?forms[0].id:integer(q.formId,'formId',1,4294967295);
      if(!forms.some(f=>Number(f.id)===Number(fid)))missing();
      return {...pokeLabel(p),formas:forms.map(f=>safeFormSummary(f,visibility)),forma:await formDetail(fid,visibility)};
    }),
    listForms:handle(async (req,visibility)=>{parameters(req);const id=pokemonId(req);await getPokemon(id,visibility);return {data:(await getForms(id)).filter(f=>visibility.visibleForms.has(String(f.id))).map(f=>safeFormSummary(f,visibility))};}),
    detailForm:handle(async (req,visibility)=>{parameters(req);return formDetail(formId(req),visibility);}),
    formMoves:handle(async (req,visibility)=>{
      const q=parameters(req,['q','method','generation','page','limit']),paging=pagination(q,100),chain=await formChain(formId(req),visibility),origin=source(chain,'moves');
      const method=choice(q.method,'method',METHODS),keyword=text(q.q,'q');
      const generation=q.generation===undefined?null:integer(q.generation,'generation',0,99);
      const info=inheritedInfo(chain[0],origin);
      if(!origin)return {data:[],pagination:{page:paging.page,limit:paging.limit,total:0,pages:0},...info};
      const where=['pm.form_id=?'],args=[origin.id];
      if(method){where.push('pm.metodo=?');args.push(method);}
      if(generation!==null){where.push('pm.generacion=?');args.push(generation);}
      search(where,args,keyword,['m.nombre_original','m.nombre_espanol']);
      const result=await paged(`FROM pdx_pokemon_moves pm JOIN pdx_moves m ON m.id=pm.move_id
      LEFT JOIN pdx_technical_machines tm ON tm.id=pm.machine_id`,
      moveCols+',pm.metodo,pm.nivel,pm.generacion,pm.machine_id,tm.clase AS maquina_clase,tm.numero AS maquina_numero,tm.region AS maquina_region',
      where,args,'pm.metodo,pm.generacion,pm.nivel,tm.numero,m.id,pm.id',paging);
      return {...result,...info,data:result.data.map(moveLabel)};
    }),
    formEvolutions:handle(async (req,visibility)=>{
      parameters(req);const chain=await formChain(formId(req),visibility),selected=chain[0];
      // No heredar evoluciones de megas/variantes de forma implícita.
      const es=(await rows(`SELECT e.id,e.destino_pokemon_id,e.destino_form_id,e.destino_selector,e.metodo,e.nivel,
      e.datos_origen,p.nombre_original,p.nombre_espanol,df.clave AS destino_forma,
      ${itemFromVariant} FROM pdx_pokemon_evoluciones e JOIN pdx_pokemon p ON p.id=e.destino_pokemon_id
      LEFT JOIN pdx_pokemon_forms df ON df.id=e.destino_form_id
      LEFT JOIN pdx_item_variants v ON v.id=e.item_variant_id LEFT JOIN pdx_items i ON i.id=v.item_id
      WHERE e.form_id=? ORDER BY e.posicion`,[selected.id])).filter(e=>visibleReference(e.destino_pokemon_id,e.destino_form_id,visibility));
      const ids=es.map(e=>e.id);
      const learned=ids.length?await rows(`SELECT em.evolution_id,m.id,m.clave,m.nombre_original,m.nombre_espanol
      FROM pdx_evolution_moves em JOIN pdx_moves m ON m.id=em.move_id WHERE em.evolution_id IN (${placeholders(ids)})
      ORDER BY em.evolution_id,em.posicion`,ids):[];
      const grouped=groupBy(learned,'evolution_id');
      const prev=await rows(`SELECT DISTINCT e.form_id, f.pokemon_id,p.nombre_original,p.nombre_espanol,f.clave AS forma,e.metodo,e.nivel
       FROM pdx_pokemon_evoluciones e JOIN pdx_pokemon_forms f ON f.id=e.form_id JOIN pdx_pokemon p ON p.id=f.pokemon_id
       WHERE e.destino_pokemon_id=? AND (e.destino_form_id IS NULL OR e.destino_form_id=?) ORDER BY f.pokemon_id,e.form_id`,[selected.pokemon_id,selected.id]);
      return {data:es.map(e=>{const {datos_origen,variante_id,registry_id,item_nombre_original,item_nombre_espanol,variante_nombre_original,variante_nombre_espanol,componentes,sprite,...rest}=e;
        return {...rest,nombre:name(e.nombre_espanol,e.nombre_original,e.destino_selector),objeto:variante_id?itemLabel({variante_id,registry_id,item_nombre_original,item_nombre_espanol,variante_nombre_original,variante_nombre_espanol,componentes,sprite}):null,condiciones:parseJSON(datos_origen),movimientos:(grouped.get(String(e.id))||[]).map(moveLabel)};}),anteriores:prev.filter(e=>visibleReference(e.pokemon_id,e.form_id,visibility)).map(pokeLabel),hereda_de_id:visibility.visibleForms.has(String(selected.hereda_de_id))?selected.hereda_de_id:null};
    }),
    pokemonSpawns:handle(async (req,visibility)=>{
      const q=parameters(req,['formId','category','page','limit']),id=pokemonId(req),paging=pagination(q,30);
      await getPokemon(id,visibility);const where=['s.pokemon_id=?'],args=[id];
      if(q.formId!==undefined){const f=await getForm(integer(q.formId,'formId',1,4294967295),visibility);if(Number(f.pokemon_id)!==id)missing();where.push('(s.form_id=? OR s.form_id IS NULL)');args.push(f.id);}
      where.push(visibleFormSQL('s.form_id',visibility,args,true));
      const category=choice(q.category,'category',SPAWNS);
      if(category){where.push('s.categoria_origen=?');args.push(category);}
      // Filtrar ANTES de contar y paginar: ni los totales ni el JSON revelan reglas futuras.
      const source=await rows('SELECT s.id,s.form_id,s.selector,s.categoria_origen,s.min_nivel,s.max_nivel,s.peso_relativo,s.datos_origen FROM pdx_pokemon_spawns s'+whereSQL(where)+' ORDER BY s.id',args);
      const catalog=source.length?await spawnCatalog(visibility):null;
      const visible=source.map(s=>filterSpawn(s,parseJSON(s.datos_origen),catalog,visibility)).filter(Boolean);
      const total=visible.length,pages=Math.ceil(total/paging.limit);
      const selected=visible.slice(paging.offset,paging.offset+paging.limit);
      const ids=selected.map(s=>s.id);
      const held=ids.length?groupBy(await rows(`SELECT h.spawn_id,h.probabilidad,${itemFromVariant} FROM pdx_pokemon_held_items h
        JOIN pdx_item_variants v ON v.id=h.item_variant_id JOIN pdx_items i ON i.id=v.item_id
        WHERE h.spawn_id IN (${placeholders(ids)}) ORDER BY h.spawn_id,h.posicion`,ids),'spawn_id'):new Map();
      return {origen:'pixelmon',data:selected.map(s=>({...s,objetos_equipados:(held.get(String(s.id))||[]).map(itemLabel)})),
        pagination:{page:paging.page,limit:paging.limit,total,pages}};

    }),
    pokemonDrops:handle(async (req,visibility)=>{
      const q=parameters(req,['formId','page','limit']),id=pokemonId(req),paging=pagination(q);
      await getPokemon(id,visibility);const where=['d.pokemon_id=?'],args=[id];
      if(q.formId!==undefined){const f=await getForm(integer(q.formId,'formId',1,4294967295),visibility);if(Number(f.pokemon_id)!==id)missing();where.push('(d.form_id=? OR d.form_id IS NULL)');args.push(f.id);}
      where.push(visibleFormSQL('d.form_id',visibility,args,true));
      const result=await paged(`FROM pdx_pokemon_drops d JOIN pdx_item_variants v ON v.id=d.item_variant_id
      JOIN pdx_items i ON i.id=v.item_id`,`d.id,d.form_id,d.selector,d.min_cantidad,d.max_cantidad,d.probabilidad,${itemFromVariant}`,where,args,'d.id',paging);
      return {...result,data:result.data.map(itemLabel)};
    }),
    formBreeding:handle(async (req,visibility)=>{
      parameters(req);const f=await getForm(formId(req),visibility);
      const data=await rows(`SELECT r.id,r.selector,r.datos_origen,bi.posicion_requisito,bi.posicion_item,bi.cantidad,${itemFromVariant}
      FROM pdx_pokemon_breeding pb JOIN pdx_breeding_rules r ON r.id=pb.rule_id
      LEFT JOIN pdx_breeding_items bi ON bi.rule_id=r.id LEFT JOIN pdx_item_variants v ON v.id=bi.item_variant_id
      LEFT JOIN pdx_items i ON i.id=v.item_id WHERE pb.form_id=? ORDER BY r.id,bi.posicion_requisito,bi.posicion_item`,[f.id]);
      return {data:data.map(r=>{const {datos_origen,...rest}=r;return {...itemLabel(rest),regla:parseJSON(datos_origen)};}),nota:'Requisitos por tipo; no confirman que el Pokémon pueda criar.'};
    }),
    listItems:handle(async req=>{
      const q=parameters(req,['q','namespace','use','page','limit']),paging=pagination(q),where=[],args=[],keyword=text(q.q,'q');
      if(q.namespace!==undefined){if(!/^[a-z0-9_.-]{1,64}$/.test(q.namespace))invalid('namespace no válido');where.push('SUBSTRING_INDEX(i.registry_id,\':\',1)=?');args.push(q.namespace);}
      if(keyword){
        where.push('(LOCATE(?,i.nombre_espanol)>0 OR LOCATE(?,i.nombre_original)>0 OR LOCATE(?,i.registry_id)>0 OR EXISTS (SELECT 1 FROM pdx_item_variants vx WHERE vx.item_id=i.id AND (LOCATE(?,vx.nombre_espanol)>0 OR LOCATE(?,vx.nombre_original)>0)))');
        args.push(keyword,keyword,keyword,keyword,keyword);
      }
      const use=choice(q.use,'use',ITEM_USES);
      if(use){
        const ids=use==='related'?[...new Set(['evolution','combat','equipment','capture','medicine','training','berry','fossil','utility'].flatMap(k=>STATIC_USES.get(k)))]:STATIC_USES.get(use)||[],clauses=[];
        if(use==='related')clauses.push(...Object.values(itemRelations));
        else if(itemRelations[use])clauses.push(itemRelations[use]);
        if(ids.length){clauses.push('i.registry_id IN ('+placeholders(ids)+')');args.push(...ids);}
        where.push(clauses.length?'('+clauses.join(' OR ')+')':'1=0');
      }
      const result=await paged('FROM pdx_items i',itemCols+', (SELECT COUNT(*) FROM pdx_item_variants v WHERE v.item_id=i.id) AS variantes,'+usageCols,where,args,'i.registry_id',paging);
      return {...result,data:result.data.map(itemWithUses)};
    },false),
    detailItem:handle(async (req,visibility)=>{
      parameters(req);const id=catalogId(req);
      const item=await first('SELECT '+itemCols+','+usageCols+' FROM pdx_items i WHERE i.id=?',[id]);if(!item)missing();
      const [evolutions,drops,held,breeding,machines,variants]=await Promise.all([
        rows(`SELECT e.id,e.metodo,e.nivel,e.destino_selector,e.datos_origen,f.id AS form_id,f.clave AS forma,p.id AS pokemon_id,
          p.nombre_original,p.nombre_espanol,e.destino_pokemon_id,e.destino_form_id,dp.nombre_original AS destino_original,
          dp.nombre_espanol AS destino_es,ei.registry_id AS objeto_uso
          FROM pdx_pokemon_evoluciones e JOIN pdx_pokemon_forms f ON f.id=e.form_id JOIN pdx_pokemon p ON p.id=f.pokemon_id
          JOIN pdx_pokemon dp ON dp.id=e.destino_pokemon_id
          LEFT JOIN pdx_item_variants ev ON ev.id=e.item_variant_id LEFT JOIN pdx_items ei ON ei.id=ev.item_id
          WHERE ev.item_id=? OR JSON_CONTAINS(e.datos_origen,JSON_OBJECT('item',JSON_OBJECT('itemID',?)),'$.conditions')=1
          ORDER BY p.id,e.id`,[id,item.registry_id]),
        rows(`SELECT DISTINCT d.pokemon_id,d.form_id,f.clave AS forma,p.nombre_original,p.nombre_espanol,d.min_cantidad,d.max_cantidad,d.probabilidad,
          v.nombre_espanol AS variante FROM pdx_pokemon_drops d JOIN pdx_item_variants v ON v.id=d.item_variant_id
          JOIN pdx_pokemon p ON p.id=d.pokemon_id LEFT JOIN pdx_pokemon_forms f ON f.id=d.form_id
          WHERE v.item_id=? AND (d.probabilidad IS NULL OR d.probabilidad>0) ORDER BY d.pokemon_id,d.form_id,d.probabilidad`,[id]),
        rows(`SELECT DISTINCT s.id AS spawn_id,s.selector,s.datos_origen,s.pokemon_id,s.form_id,f.clave AS forma,p.nombre_original,p.nombre_espanol,h.probabilidad,
          v.nombre_espanol AS variante FROM pdx_pokemon_held_items h JOIN pdx_item_variants v ON v.id=h.item_variant_id
          JOIN pdx_pokemon_spawns s ON s.id=h.spawn_id JOIN pdx_pokemon p ON p.id=s.pokemon_id
          LEFT JOIN pdx_pokemon_forms f ON f.id=s.form_id
          WHERE v.item_id=? AND (h.probabilidad IS NULL OR h.probabilidad>0) ORDER BY s.pokemon_id,s.form_id,h.probabilidad`,[id]),
        rows(`SELECT DISTINCT r.selector,b.cantidad,v.nombre_espanol AS variante FROM pdx_breeding_items b
          JOIN pdx_item_variants v ON v.id=b.item_variant_id JOIN pdx_breeding_rules r ON r.id=b.rule_id
          WHERE v.item_id=? ORDER BY r.selector,b.cantidad`,[id]),
        rows(`SELECT tm.id,tm.clase,tm.generacion,tm.numero,tm.region,m.id AS move_id,m.nombre_original,m.nombre_espanol,m.tipo,m.descripcion_es
          FROM pdx_technical_machines tm JOIN pdx_item_variants v ON v.id=tm.item_variant_id JOIN pdx_moves m ON m.id=tm.move_id
          WHERE v.item_id=? ORDER BY tm.generacion,tm.clase,tm.numero`,[id]),
        rows('SELECT '+itemFromVariant+' FROM pdx_item_variants v JOIN pdx_items i ON i.id=v.item_id WHERE i.id=? ORDER BY v.id',[id])
      ]);
      const eligibleHeld=held.filter(e=>visibleReference(e.pokemon_id,e.form_id,visibility));
      const catalog=eligibleHeld.length?await spawnCatalog(visibility):null;
      const visibleHeld=new Map();
      for(const h of eligibleHeld){
        if(!filterSpawn(h,parseJSON(h.datos_origen),catalog,visibility))continue;
        const {spawn_id,selector,datos_origen,...publicRow}=h;
        visibleHeld.set(JSON.stringify(publicRow),pokeLabel(publicRow));
      }
      const guide=ITEM_GUIDE[item.registry_id]||{};
      return {...itemWithUses(item),captura_base:guide.captureBonus??null,recetas:guide.recipes||[],ingrediente_de:guide.ingredientFor||[],
        evoluciones:evolutions.filter(e=>visibleReference(e.pokemon_id,e.form_id,visibility)&&visibleReference(e.destino_pokemon_id,e.destino_form_id,visibility)).map(e=>{const {datos_origen,...rest}=e;return {...pokeLabel(rest),destino:name(e.destino_es,e.destino_original,e.destino_selector),condiciones:parseJSON(datos_origen)};}),
        drops:drops.filter(e=>visibleReference(e.pokemon_id,e.form_id,visibility)).map(pokeLabel),equipados:[...visibleHeld.values()],crianza:breeding,maquinas:machines.map(moveLabel),variantes:variants.map(itemLabel)};
    }),
    itemVariants:handle(async req=>{
      const q=parameters(req,['page','limit']),id=catalogId(req),paging=pagination(q,100);
      if(!await first('SELECT id FROM pdx_items WHERE id=?',[id]))missing();
      const result=await paged('FROM pdx_item_variants v JOIN pdx_items i ON i.id=v.item_id',itemFromVariant,['i.id=?'],[id],'v.id',paging);
      return {...result,data:result.data.map(itemLabel)};
    },false),
    listMoves:handle(async req=>{
      const q=parameters(req,['q','type','category','page','limit']),paging=pagination(q),where=[],args=[];
      const keyword=text(q.q,'q'),type=choice(q.type,'type',TYPES,true),category=choice(q.category,'category',CATEGORIES,true);
      search(where,args,keyword,['m.nombre_espanol','m.nombre_original','m.clave']);
      if(type){where.push('m.tipo=?');args.push(type);}
      if(category){where.push('m.categoria=?');args.push(category);}
      const result=await paged('FROM pdx_moves m',moveCols,where,args,'m.nombre_original,m.id',paging);
      return {...result,data:result.data.map(moveLabel)};
    },false),
    detailMove:handle(async req=>{
      parameters(req);const id=catalogId(req),m=await first('SELECT '+moveCols+' FROM pdx_moves m WHERE m.id=?',[id]);if(!m)missing();
      const machines=await rows('SELECT id,clase,generacion,numero,region FROM pdx_technical_machines WHERE move_id=? ORDER BY generacion,clase,numero',[id]);
      return {...moveLabel(m),maquinas:machines};
    },false)
  };
}
