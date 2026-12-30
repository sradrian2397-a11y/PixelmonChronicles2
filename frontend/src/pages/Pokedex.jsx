import {GameLanguageSwitch,GameName} from '../components/GameLanguage.jsx';
import {gameTerms,useGameLanguage} from '../utils/gameLanguage.js';
import {spawnRarity} from '../utils/gameTerms.mjs';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {rememberPokemonTitle,animatePokemonTitle} from '../utils/navigationMotion.mjs';
import useSeasonRevision from '../hooks/useSeasonRevision.js';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { FaSearch, FaArrowLeft, FaArrowRight, FaBookOpen, FaExclamationCircle, FaFilter, FaUndo } from 'react-icons/fa';
import { ENV } from '../utils/env.js';
import '../styles/Pokedex.scss';
import { friendly, hasValue, recordFacts, evolutionTitle, evolutionFacts, spawnFacts, durationLabel, ruleType, spawnLocationLabel, spawnWeightLabel, biomeSource } from '../utils/pokedexDisplay.js';

const API = ENV.REACT_APP_BACKEND_URL.replace(/\/$/, '') + '/api/pokedex';
const TYPES = { NORMAL:'Normal', FIRE:'Fuego', WATER:'Agua', ELECTRIC:'Eléctrico', GRASS:'Planta', ICE:'Hielo', FIGHTING:'Lucha', POISON:'Veneno', GROUND:'Tierra', FLYING:'Volador', PSYCHIC:'Psíquico', BUG:'Bicho', ROCK:'Roca', GHOST:'Fantasma', DRAGON:'Dragón', DARK:'Siniestro', STEEL:'Acero', FAIRY:'Hada' };
const METHODS = { level:'Nivel', tutor:'Tutor', egg:'Huevo', tm:'MT', tr:'DT', hm:'MO', transfer:'Transferencia' };
const CATEGORIES = { PHYSICAL:'Físico', SPECIAL:'Especial', STATUS:'Estado' };
const SPAWNS = { standard:'Natural', grass:'Hierba', curry:'Curry', fishing:'Pesca', headbutt:'Golpe cabeza', sweetscent:'Dulce aroma', legendaries:'Legendarios', megas:'Megaevoluciones', caverock:'Rocas de cueva', rocksmash:'Golpe roca', forage:'Recolección' };
const STATS = [['hp','PS'],['ataque','Ataque'],['defensa','Defensa'],['ataque_especial','At. especial'],['defensa_especial','Def. especial'],['velocidad','Velocidad']];
const value = x => x === null || x === undefined || x === '' ? '—' : typeof x === 'object' || typeof x === 'boolean' ? friendly(x) : x;
const positive = x => x !== null && x !== undefined && Number(x) >= 0 ? x : '—';
const dex = id => '#' + String(id).padStart(4,'0');
const percent = n => n == null ? '—' : (Number(n) * 100).toLocaleString('es-ES', { maximumFractionDigits: 3 }) + '%';
const path = (route, params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k,v]) => { if (v !== '' && v != null) query.set(k,String(v)); });
    return route + (query.toString() ? '?' + query.toString() : '');
};
const SeasonRevision=createContext(0);
function useData(route) {
    const revision=useContext(SeasonRevision);
    const [state,setState] = useState({route:null,data:null,error:null,loading:true});
    const [retry,setRetry] = useState(0);
    useEffect(() => {
        if (!route) return undefined;
        const controller = new AbortController();
        setState({route,data:null,error:null,loading:true});
        (async () => {
            try {
                const res = await fetch(API + route,{credentials:'include',signal:controller.signal,cache:'no-store'});
                if (!res.ok) throw Object.assign(new Error('HTTP '+res.status),{status:res.status});
                const data = await res.json();
                if (!controller.signal.aborted) setState({route,data,error:null,loading:false});
            } catch (error) {
                if (!controller.signal.aborted) setState({route,data:null,error,loading:false});
            }
        })();
        return () => controller.abort();
    },[route,retry,revision]);
    return {...(state.route === route ? state : {data:null,error:null,loading:true}),retry:() => setRetry(n=>n+1)};
}
function Status({state,children}) {
    if (state.loading) return <p className="pdx-notice" role="status">Cargando datos de la Pokédex…</p>;
    if (state.error) {
        const status = state.error.status;
        return <div className="pdx-notice" role="alert"><FaExclamationCircle /> {status===401?'Tu sesión ha caducado.':status===403?'No tienes permiso para esta consulta.':status===429?'Demasiadas consultas. Espera unos minutos.':status===404?'Registro no encontrado.':'No se han podido cargar los datos.'}
            {status===401?<Link className="pdx-button" to="/login">Iniciar sesión</Link>:<button className="pdx-button" onClick={state.retry}>Reintentar</button>}
        </div>;
    }
    return children(state.data);
}
function Select({label,options,selected,onChange,all='Todos'}) {
    return <label className="pdx-field"><span>{label}</span><select value={selected} onChange={e=>onChange(e.target.value)}><option value="">{all}</option>{Object.entries(options).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>;
}
function Search({query,onChange,placeholder='Buscar por nombre o número…'}) {
    return <label className="pdx-field pdx-search"><span>Buscar</span><span className="pdx-search-box"><FaSearch aria-hidden="true"/><input type="search" maxLength={80} value={query} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/></span></label>;
}
function Type({type}) {
    const lang=useGameLanguage();
    return type ? <span className={'pdx-type pdx-type-'+String(type).toLowerCase()}>{gameTerms.get('type.'+String(type).toLowerCase(),lang,TYPES[type] || type)}</span> : null;
}
function Sprite({resource,name,shiny=false}) {
    // Conservamos el identificador original del mod en la base de datos.
    const original = typeof resource==='string' && /^pixelmon:pokemon\/[a-zA-Z0-9_./-]+\/sprite\.(png|webp)$/.test(resource) && !resource.includes('..')
        ? '/img/pokedex/' + resource.slice('pixelmon:'.length) : null;
    const preferred = original?.replace(/\.png$/i,'.webp');
    const fallback = original?.replace(/\.webp$/i,'.png');
    const [failedWebp,setFailedWebp] = useState(null);
    const [failedPng,setFailedPng] = useState(null);
    const src = preferred && failedWebp!==preferred ? preferred : fallback && failedPng!==fallback ? fallback : null;
    return src ? <img className="pdx-sprite" src={src} alt={name+(shiny?' (variocolor)':'')} loading="lazy" decoding="async" onError={()=>src===preferred?setFailedWebp(preferred):setFailedPng(fallback)}/> : <span className="pdx-no-sprite" role="img" aria-label="Sprite no disponible">?</span>;
}
function Pager({pagination,onChange}) {
    if (!pagination) return null;
    const {page,pages,total}=pagination;
    return <div className="pdx-pager"><span>{total.toLocaleString('es-ES')} resultados · Página {pages? page:0} de {pages}</span><div><button className="pdx-button" disabled={page<=1} onClick={()=>onChange(page-1)} aria-label="Página anterior"><FaArrowLeft/> Anterior</button><button className="pdx-button" disabled={page>=pages} onClick={()=>onChange(page+1)}>Siguiente <FaArrowRight/></button></div></div>;
}
function useFilters(initial = '') {
    const [q,setQ]=useState(initial), [committed,setCommitted]=useState(initial), [page,setPage]=useState(1);
    useEffect(()=>{const timer=setTimeout(()=>{setCommitted(q.trim());setPage(1);},350);return ()=>clearTimeout(timer);},[q]);
    return {q,setQ,committed,page,setPage,reset:()=>{setQ(initial);setCommitted(initial);setPage(1);}};
}
const GENS=Object.fromEntries(Array.from({length:9},(_,i)=>[i+1,'Generación '+(i+1)]).concat([[0,'Sin generación']]));
// Calcular las columnas con el ancho real del catálogo, no con el monitor.
function gridColumns(width) {
    return Math.max(2,Math.min(14,Math.floor((width+14)/219)));
}
function usePokemonGrid(contentRef,setPage) {
    const [columns,setColumns]=useState(()=>gridColumns(window.innerWidth>=1024?window.innerWidth-340:window.innerWidth-24));
    useEffect(()=>{
        const node=contentRef.current;
        if(!node)return;
        let previous=gridColumns(window.innerWidth>=1024?window.innerWidth-340:window.innerWidth-24);
        const measure=()=>{
            if(!node.clientWidth)return;
            const next=gridColumns(node.clientWidth);
            if(next!==previous){previous=next;setPage(1);}
            setColumns(next);
        };
        measure();
        if(typeof ResizeObserver!=='undefined'){
            const observer=new ResizeObserver(measure);
            observer.observe(node);
            return ()=>observer.disconnect();
        }
        window.addEventListener('resize',measure);
        return ()=>window.removeEventListener('resize',measure);
    },[contentRef,setPage]);
    return columns;
}
function PokemonList() {
    const lang=useGameLanguage();
    const typeLabels=Object.fromEntries(Object.entries(TYPES).map(([k,v])=>[k,gameTerms.get('type.'+k.toLowerCase(),lang,v)]));
    const f=useFilters(), [type,setType]=useState(''), [type2,setType2]=useState(''), [generation,setGeneration]=useState('');
    const [drop,setDrop]=useState(''), [committedDrop,setCommittedDrop]=useState('');
    const setPage=f.setPage;
    useEffect(()=>{const timer=setTimeout(()=>{setCommittedDrop(drop.trim());setPage(1);},350);return ()=>clearTimeout(timer);},[drop,setPage]);
    const [shiny,setShiny]=useState(false), [filtersOpen,setFiltersOpen]=useState(false);
    const contentRef=useRef(null);
    const columns=usePokemonGrid(contentRef,f.setPage);
    const state=useData(path('/pokemon',{q:f.committed,type,type2,drop:committedDrop,generation,page:f.page,limit:columns*4}));
    function reset() {f.reset();setType('');setType2('');setDrop('');setCommittedDrop('');setGeneration('');setShiny(false);}
    return <div className="pdx-list-layout">
        <aside className="pdx-sidebar" aria-label="Filtros de Pokémon">
            <div className="pdx-sidebar-title"><h2><FaFilter aria-hidden="true"/> Filtros</h2><button className="pdx-button pdx-mobile-filter" type="button" aria-expanded={filtersOpen} aria-controls="pdx-filter-fields" onClick={()=>setFiltersOpen(v=>!v)}>{filtersOpen?'Ocultar':'Mostrar'}</button></div>
            <div id="pdx-filter-fields" className={'pdx-sidebar-fields '+(filtersOpen?'is-open':'')}>
                <Search query={f.q} onChange={f.setQ}/>
                <Select label="Primer tipo" options={Object.fromEntries(Object.entries(typeLabels).filter(([key])=>key!==type2))} selected={type} onChange={v=>{setType(v);setPage(1);}} all="Cualquier tipo"/>
                <Select label="Segundo tipo" options={Object.fromEntries(Object.entries(typeLabels).filter(([key])=>key!==type))} selected={type2} onChange={v=>{setType2(v);setPage(1);}} all="Cualquier tipo"/>
                <label className="pdx-field"><span>Objeto que suelta (drop)</span><span className="pdx-search-box"><FaSearch aria-hidden="true"/><input type="search" maxLength={80} value={drop} onChange={e=>setDrop(e.target.value)} placeholder="Ej.: redstone" aria-label="Buscar objeto que suelta"/></span></label>
                <Select label="Generación" options={GENS} selected={generation} onChange={v=>{setGeneration(v);f.setPage(1);}} all="Todas"/>
                <label className="pdx-switch"><input type="checkbox" checked={shiny} onChange={e=>setShiny(e.target.checked)}/> ✦ Variocolor</label>
                <button className="pdx-button pdx-reset" type="button" onClick={reset}><FaUndo aria-hidden="true"/> Restablecer filtros</button>
            </div>
        </aside>
        <div className="pdx-list-content" ref={contentRef}><Status state={state}>{data=><>
            <div className="pdx-results">{data.pagination.total.toLocaleString('es-ES')} Pokémon disponibles</div>
            <div className="pdx-list-scroll" tabIndex={0} role="region" aria-label="Listado de Pokémon"><div className={'pdx-grid pdx-cols-'+columns}>{data.data.map(p=><Link className="pdx-pokemon" key={p.id} to={path('/Pokedex/'+p.id,{formId:p.form_id})} onClick={event=>rememberPokemonTitle(event,p.id)}>
                <span className="pdx-number">{dex(p.id)}</span><div className="pdx-card-art"><Sprite resource={shiny?p.sprite_shiny:p.sprite} name={p.nombre} shiny={shiny}/></div>
                <strong>{p.nombre}</strong>{p.form_default!=null&&!Number(p.form_default)&&<small className="pdx-form-match">{p.form_name||friendly(p.form_clave)}</small>}<div className="pdx-types"><Type type={p.tipo1}/><Type type={p.tipo2}/></div><span className="pdx-card-cta">Ver ficha <FaArrowRight aria-hidden="true"/></span>
            </Link>)}</div>
            {!data.data.length&&<p className="pdx-notice">No hay Pokémon disponibles con esos filtros en este momento.</p>}</div>
            <Pager pagination={data.pagination} onChange={f.setPage}/></>}</Status></div>
    </div>;
}
function ExtraFacts({title,entries}) {
    const visible=entries.filter(([,v])=>hasValue(v));
    return visible.length?<section className="pdx-extra"><h4>{title}</h4><Facts entries={visible}/></section>:null;
}
function Facts({entries}) {
    return <dl className="pdx-facts">{entries.map(([key,val],i)=><div key={key+'-'+i}><dt>{key}</dt><dd>{value(val)}</dd></div>)}</dl>;
}
const decimal = n => n==null || n==='' || !Number.isFinite(Number(n)) ? '—' : Number(n).toLocaleString('es-ES',{maximumFractionDigits:4});
function GenderRatio({form}) {
    const male=Number(form.porcentaje_macho);
    if(form.porcentaje_macho==null || form.porcentaje_macho==='' || !Number.isFinite(male) || male<0 || male>100) {
        const genders=form.datos?.possibleGenders;
        return Array.isArray(genders)&&genders.length===1 ? <span>{friendly(genders)}</span> : <span>Sin proporción registrada</span>;
    }
    return <div className="pdx-gender"><span className="pdx-male">♂ {decimal(male)}%</span><span className="pdx-female">♀ {decimal(100-male)}%</span></div>;
}
function Overview({pokemon,form}) {
    const total=STATS.every(([k])=>form[k]!=null)?STATS.reduce((n,[k])=>n+Number(form[k]),0):null;
    const d=form.datos||{};
    return <div className="pdx-overview pdx-overview-new">
        <section className="pdx-panel pdx-stat-panel"><h3>Estadísticas base</h3>
            <div className="pdx-stat-grid">{STATS.map(([k,label])=><div className="pdx-stat-tile" key={k}><div><span>{label}</span><b>{value(form[k])}</b></div><progress className="pdx-stat-track" max={255} value={Math.min(255,Math.max(0,Number(form[k]||0)))} aria-label={label}/></div>)}</div>
            <div className="pdx-stat-total"><span>Total de estadísticas</span><strong>{value(total)}</strong></div>
            <ExtraFacts title="EV que otorga" entries={recordFacts(d.evYields)}/>
        </section>
        <section className="pdx-panel"><h3>Información y habilidades</h3><p className="pdx-description">{pokemon.descripcion_es || 'No hay descripción en español en los datos importados.'}</p>
            <h4>Habilidades</h4>{(form.habilidades||[]).map(a=><div className="pdx-ability" key={a.id+'-'+a.posicion}><div><strong><GameName row={a} kind="ability"/></strong> {a.es_oculta&&<small>Oculta</small>}</div>{a.descripcion_es&&<p>{a.descripcion_es}</p>}</div>)}
            {!form.habilidades?.length&&<p>Sin habilidades registradas.</p>}
            <ExtraFacts title="Movilidad" entries={recordFacts(d.movement)}/>
        </section>
        <section className="pdx-panel"><h3>Datos del Pokémon</h3><Facts entries={[
            ['Géneros',d.possibleGenders?.length?friendly(d.possibleGenders):'—'],['Ciclos de huevo',form.ciclos_huevo],
            ['Grupos huevo',d.eggGroups?.length?friendly(d.eggGroups):'—'],['Curva de experiencia',d.experienceGroup?friendly(d.experienceGroup):'—']
        ]}/><ExtraFacts title="Datos base de aparición" entries={recordFacts(d.spawn)}/></section>
    </div>;
}
function MoveStats({m}) {
    return <div className="pdx-move-stats"><Type type={m.tipo}/><span>{CATEGORIES[m.categoria]||value(m.categoria)}</span><span>Potencia: <b>{positive(m.poder)}</b></span><span>Precisión: <b>{positive(m.precision_base)}</b></span><span>PP: <b>{positive(m.pp)}</b></span></div>;
}
function MethodLabel({move:m}) {
    const parts=[m.metodo==='level'?(m.nivel===0||m.nivel==='0'?'Inicial':m.nivel!=null?'Nivel '+m.nivel:'Por nivel'):METHODS[m.metodo]||friendly(m.metodo)];
    if(m.maquina_numero!=null)parts.push(String(m.maquina_numero).padStart(2,'0'));
    if(m.maquina_region)parts.push(m.maquina_region);
    if(Number(m.generacion)>0)parts.push('Gen. '+m.generacion);
    return parts.join(' · ');
}
function MoveTable({moves,form}) {
    return <div className="pdx-move-table" role="table" aria-label="Movimientos disponibles">
        <div className="pdx-move-header" role="row">{['Movimiento','Tipo','Categoría','Pot.','Prec.','PP','Aprendizaje'].map(label=><span key={label} role="columnheader">{label}</span>)}</div>
        {moves.map((m,i)=><div className="pdx-move-line" role="row" key={m.id+'-'+i}>
            <div role="cell" className={'pdx-move-name '+(m.categoria!=='STATUS'&&[form.tipo1,form.tipo2].includes(m.tipo)?'pdx-stab':'')}>{m.descripcion_es?<details className="pdx-move-description"><summary><GameName row={m} kind="move"/></summary><p>{m.descripcion_es}</p></details>:<strong><GameName row={m} kind="move"/></strong>}</div>
            <div role="cell" className="pdx-move-type"><Type type={m.tipo}/></div>
            <span role="cell" className={'pdx-move-category pdx-category-'+String(m.categoria).toLowerCase()}>{CATEGORIES[m.categoria]||friendly(m.categoria)}</span>
            <span role="cell" className="pdx-move-number"><small>Pot.</small>{positive(m.poder)}</span>
            <span role="cell" className="pdx-move-number"><small>Prec.</small>{positive(m.precision_base)}</span>
            <span role="cell" className="pdx-move-number"><small>PP</small>{positive(m.pp)}</span>
            <span role="cell" className="pdx-move-method"><MethodLabel move={m}/></span>
        </div>)}
    </div>;
}
function FormMoves({form}) {
    const f=useFilters(),[method,setMethod]=useState(''),[generation,setGeneration]=useState('');
    const state=useData(path('/forms/'+form.id+'/moves',{q:f.committed,method,generation,page:f.page,limit:30}));
    return <><div className="pdx-method-tabs" aria-label="Método de aprendizaje">{Object.entries({'':'Todos',...METHODS}).map(([key,label])=><button type="button" key={key} className={'pdx-button '+(method===key?'is-active':'')} aria-pressed={method===key} onClick={()=>{setMethod(key);f.setPage(1);}}>{key==='level'?'Por nivel':label}</button>)}</div><div className="pdx-filters"><Search query={f.q} onChange={f.setQ} placeholder="Buscar movimiento (ES/EN)…"/><Select label="Generación de MT / aprendizaje" options={GENS} selected={generation} onChange={v=>{setGeneration(v);f.setPage(1);}} all="Todas"/></div><Status state={state}>{data=><>{data.herencia_no_validada&&<p className="pdx-notice">Movimientos heredados de otra forma; pendientes de validación individual.</p>}{data.data.length?<><p className="pdx-hint">Pulsa sobre un movimiento para leer su descripción. <span className="pdx-stab">Dorado: ataque del mismo tipo que el Pokémon (STAB).</span></p><MoveTable moves={data.data} form={form}/></>:<p className="pdx-notice">No hay movimientos con esos filtros.</p>}<Pager pagination={data.pagination} onChange={f.setPage}/></>}</Status></>;
}
function Evolutions({form}) {
    const lang=useGameLanguage();
    const state=useData('/forms/'+form.id+'/evolutions');
    return <Status state={state}>{data=><><h3>Evoluciones anteriores</h3>{!data.anteriores?.length&&<p>No hay evoluciones anteriores registradas.</p>}<div className="pdx-evolution-grid">{(data.anteriores||[]).map((e,i)=><Link className="pdx-row" key={i} to={path('/Pokedex/'+e.pokemon_id,{formId:e.form_id})}><strong>{e.nombre}</strong><p>{friendly(e.forma)} · {friendly(e.metodo)}{e.nivel!=null?' · Nivel '+e.nivel:''}</p></Link>)}</div><h3>Evoluciones siguientes</h3>{!data.data.length&&<p>No hay evoluciones siguientes registradas.</p>}<div className="pdx-evolution-grid">{data.data.map(e=><article className="pdx-row" key={e.id}>{e.destino_pokemon_id!=null?<Link to={path('/Pokedex/'+e.destino_pokemon_id,{formId:e.destino_form_id})}><strong>{e.nombre} →</strong></Link>:<strong>{e.nombre}</strong>}<Facts entries={ [['Forma',friendly(e.destino_forma||'base')],['Método',friendly(e.metodo)],...(e.nivel!=null?[['Nivel',e.nivel]]:[]),...(e.objeto?[['Objeto',gameTerms.name(e.objeto,lang)]]:[]),...(e.movimientos?.length?[['Aprende al evolucionar',e.movimientos.map(m=>gameTerms.name(m,lang,'move')).join(', ')]]:[])]}/>{e.condiciones?.conditions?.length>0&&<div className="pdx-extra"><h4>Requisitos adicionales</h4>{e.condiciones.conditions.map((c,i)=><div className="pdx-condition" key={i}><strong>{evolutionTitle(c)}</strong>{evolutionFacts(c).length>0&&<Facts entries={evolutionFacts(c)}/>}</div>)}</div>}</article>)}</div></>}</Status>;
}
function BiomeEntry({id,label,original}) {
    const lang=useGameLanguage();
    return <li className="pdx-spawn-biome-entry" title={id}><span>{lang==='en'?(original||label||friendly(id)):(label||original||friendly(id))}</span><small className={'pdx-biome-source pdx-source-'+String(id||'').split(':')[0]}>{biomeSource(id)}</small></li>;
}
function BiomeList({biomes}) {
    const lang=useGameLanguage();
    return <div className="pdx-biomes">{(biomes||[]).map((b,i)=>{
        const condition=b.ruta_condicion?.includes('/anticondition/')?'Excluido':b.ruta_condicion?.includes('/routeBiome')?'Biomas de la ruta':'Condición de aparición';
        return b.biome?<div className="pdx-biome pdx-spawn-biome-group" key={b.ruta_condicion+'-'+i}><small>{condition}</small><ul className="pdx-spawn-biome-items"><BiomeEntry id={b.biome} label={b.nombre||b.nombre_espanol} original={b.nombre_original}/></ul></div>:
            <details className="pdx-biome pdx-spawn-biome-group" key={b.ruta_condicion+'-'+i} open>
                <summary><strong>{lang==='en'&&b.nombre_original?b.nombre_original:b.nombre&&b.nombre!==b.tag?b.nombre:friendly(b.tag||b.nombre)}</strong><span>{b.biomas_disponibles?.length||0} biomas · {condition}</span></summary>
                <ul className="pdx-spawn-biome-items">{(b.biomas_disponibles||[]).map(x=><BiomeEntry key={x.registry_id} id={x.registry_id} label={x.nombre||x.nombre_espanol} original={x.nombre_original}/>)}</ul>
            </details>;
    })}</div>;
}
function SpawnCard({s,initialOpen}) {
    const lang=useGameLanguage();
    const rarity=spawnRarity(s.peso_relativo,lang);
    const biomes=(s.biomas||[]).filter(b=>!b.ruta_condicion?.includes('/rarityMultipliers/'));
    const dimensions=(s.dimensiones||[]).filter(d=>!d.ruta_condicion?.includes('/rarityMultipliers/'));
    const loc=lang==='en'&&Array.isArray(s.tipos_ubicacion)?s.tipos_ubicacion.join(', ')||'—':spawnLocationLabel(s.tipos_ubicacion);
    const title=lang==='en'?(s.categoria_origen==='standard'&&loc!=='—'?loc:({grass:'Pixelmon Grass',curry:'Curry',fishing:'Fishing',headbutt:'Headbutt',sweetscent:'Sweet Scent',legendaries:'Legendary',megas:'Mega Evolution',caverock:'Cave Rock',rocksmash:'Rock Smash',forage:'Forage'}[s.categoria_origen]||friendly(s.categoria_origen))):s.categoria_origen==='standard'&&loc==='Tierra firme'?'Terrestre':SPAWNS[s.categoria_origen]||friendly(s.categoria_origen);
    return <details className="pdx-row pdx-spawn-card" open={initialOpen}>
        <summary className="pdx-spawn-summary">
            <span className="pdx-spawn-title"><strong>{title}</strong><small>{Array.isArray(s.condiciones?.times)&&s.condiciones.times.length?s.condiciones.times.map(t=>gameTerms.get('pixelmon.time.'+String(t).toLowerCase(),lang,friendly(t))).join(', '):'Sin restricción horaria explícita'}</small></span>
            <span className="pdx-spawn-summary-meta"><span>Nivel {value(s.min_nivel)} – {value(s.max_nivel)}</span><span className={'pdx-rarity pdx-rarity-'+rarity.code} title={'Rareza orientativa · Valor base: '+spawnWeightLabel(s.peso_relativo)}>{rarity.label}</span><span className="pdx-spawn-chevron" aria-hidden="true">⌄</span></span>
        </summary>
        <div className="pdx-spawn-body">
            {loc!=='—'&&loc!==title&&!(title==='Terrestre'&&loc==='Tierra firme')&&<Facts entries={ [['Ubicación',loc]]}/>}
            <ExtraFacts title="Condiciones" entries={spawnFacts(s.condiciones,true).filter(([k])=>k!=='Horario')}/>
            <ExtraFacts title="Condiciones excluyentes" entries={spawnFacts(s.anticondiciones,true)}/>
            {biomes.length>0&&<><h4>Biomas de aparición</h4><BiomeList biomes={biomes}/></>}
            {dimensions.length>0&&<ExtraFacts title="Dimensiones" entries={dimensions.map((d,i)=>['Dimensión '+(i+1),(gameTerms.name(d,lang,'dimension')||friendly(d.registry_id))+(d.ruta_condicion?.includes('anticondition')?' (excluida)':'')])}/>}
            {s.objetos_equipados?.length>0&&<ExtraFacts title="Objetos equipados" entries={s.objetos_equipados.map(o=>[gameTerms.name(o,lang),percent(o.probabilidad)])}/>}
            {s.multiplicadores?.length>0&&<details className="pdx-expand"><summary>Modificadores de aparición ({s.multiplicadores.length})</summary>{s.multiplicadores.map((m,i)=><div className="pdx-condition" key={i}><strong>×{spawnWeightLabel(m.multiplier)}</strong><ExtraFacts title="Cuando se cumple" entries={spawnFacts(m.condition,true)}/><ExtraFacts title="Excepto cuando" entries={spawnFacts(m.anticondition,true)}/><BiomeList biomes={(s.biomas||[]).filter(b=>b.ruta_condicion?.startsWith('/rarityMultipliers/'+i+'/'))}/><ExtraFacts title="Dimensiones" entries={(s.dimensiones||[]).filter(d=>d.ruta_condicion?.startsWith('/rarityMultipliers/'+i+'/')).map((d,j)=>['Dimensión '+(j+1),(gameTerms.name(d,lang,'dimension')||friendly(d.registry_id))+(d.ruta_condicion?.includes('anticondition')?' (excluida)':'')])}/></div>)}</details>}
            {s.grupo?.length>0&&<details className="pdx-expand"><summary>Aparición en grupo</summary>{s.grupo.map((g,i)=><div className="pdx-condition" key={i}><strong>{friendly(g.spec)}</strong><Facts entries={ [['Cantidad',g.amount?value(g.amount.min_value)+' – '+value(g.amount.max_value):'—'],['Probabilidad',percent(g.chance)],...recordFacts(g,['spec','amount','chance'])]}/></div>)}</details>}
        </div>
    </details>;
}
function Spawns({pokemon,form}) {
    const [page,setPage]=useState(1),[category,setCategory]=useState('');
    const state=useData(path('/pokemon/'+pokemon.id+'/spawns',{formId:form.id,category,page,limit:10}));
    return <><div className="pdx-spawn-language-row"><GameLanguageSwitch/></div><p className="pdx-notice">Reglas originales de Pixelmon 9.4.3 para los biomas disponibles. La categoría de rareza es orientativa según el valor base de Pixelmon; no es una probabilidad exacta.</p><div className="pdx-filters"><Select label="Categoría de aparición" options={SPAWNS} selected={category} onChange={v=>{setCategory(v);setPage(1);}} all="Todas"/></div><Status state={state}>{data=><><div className="pdx-spawn-grid">{data.data.map((s,i)=><SpawnCard key={s.id} s={s} initialOpen={i===0}/>)}</div>{!data.data.length&&<p className="pdx-notice">Sin reglas de aparición disponibles para esta selección.</p>}<Pager pagination={data.pagination} onChange={setPage}/></>}</Status></>;
}
function Drops({pokemon,form}) {
    const [page,setPage]=useState(1);
    const state=useData(path('/pokemon/'+pokemon.id+'/drops',{formId:form.id,page,limit:30}));
    return <Status state={state}>{data=><>{data.data.length?<table className="pdx-mini-table"><thead><tr><th>Objeto</th><th>Prob.</th><th>Cantidad</th></tr></thead><tbody>{data.data.map(d=><tr key={d.id}><td><GameName row={d}/></td><td>{percent(d.probabilidad)}</td><td>{d.min_cantidad===d.max_cantidad?value(d.min_cantidad):value(d.min_cantidad)+' – '+value(d.max_cantidad)}</td></tr>)}</tbody></table>:<p className="pdx-notice">Sin objetos de caída registrados.</p>}{data.pagination.pages>1&&<Pager pagination={data.pagination} onChange={setPage}/>}</>}</Status>;
}
function Breeding({form}) {
    const state=useData('/forms/'+form.id+'/breeding');
    return <Status state={state}>{data=>{
        const groups=Array.from(data.data.reduce((map,row)=>{if(!map.has(row.id))map.set(row.id,{...row,items:[]});if(row.variante_id!=null)map.get(row.id).items.push(row);return map;},new Map()).values());
        return <><p className="pdx-notice">{data.nota}</p><div className="pdx-evolution-grid">{groups.map(g=><article className="pdx-row" key={g.id}><div className="pdx-row-top"><strong>Requisitos de crianza</strong><span>Tipo: {ruleType(g.selector)}</span></div><Facts entries={(g.regla?.durations||[]).map(durationLabel)}/><h4>Materiales necesarios</h4><ul className="pdx-materials">{g.items.map((d,i)=><li key={d.variante_id+'-'+i}><span><GameName row={d}/></span><b>×{value(d.cantidad)}</b></li>)}</ul>{!g.items.length&&<p>No hay materiales registrados.</p>}</article>)}</div>{!groups.length&&<p>No hay reglas de crianza registradas.</p>}</>;
    }}</Status>;
}
const DETAIL_TABS={overview:'Información',evolutions:'Evoluciones',drops:'Objetos',breeding:'Crianza',spawns:'Apariciones',moves:'Movimientos'};
// Identificadores comprobados en la importación de Pixelmon 9.4.3.
const DEX_IDS=[...Array.from({length:1027},(_,i)=>i),1029,1032];
function DetailContent({pokemon:p,form,tab,change,shiny,setShiny}) {
    const lang=useGameLanguage();
    const pos=DEX_IDS.indexOf(Number(p.id));
    const previous=pos>0?DEX_IDS[pos-1]:null, next=pos>=0&&pos<DEX_IDS.length-1?DEX_IDS[pos+1]:null;
    const hasMega=p.formas?.some(f=>/^mega(?:$|[_ -]|[xy]$)/i.test(f.clave||''));
    const activeTab=tab||'overview';
    const titleRef=useRef(null);
    useLayoutEffect(()=>{animatePokemonTitle(titleRef.current,p.id);},[p.id]);
    return <>
        <nav className="pdx-detail-nav" aria-label="Navegación de Pokémon">
            <Link className="pdx-button pdx-back" to="/Pokedex"><FaArrowLeft/> Volver a la Pokédex</Link>
            <div className="pdx-neighbors">{previous!=null&&<Link className="pdx-button" to={'/Pokedex/'+previous}><FaArrowLeft/> {dex(previous)}</Link>}{next!=null&&<Link className="pdx-button" to={'/Pokedex/'+next}>{dex(next)} <FaArrowRight/></Link>}</div>
        </nav>
        <div className="pdx-hero pdx-hero-new"><div className="pdx-hero-art"><Sprite resource={shiny?form.sprite_shiny:form.sprite} name={p.nombre} shiny={shiny}/></div>
            <div className="pdx-hero-identity"><span className="pdx-number">{dex(p.id)} · Generación {value(p.generacion)}</span><h2 ref={titleRef}>{p.nombre}</h2><div className="pdx-types"><Type type={form.tipo1}/><Type type={form.tipo2}/>{hasMega&&<span className="pdx-mega">✦ Mega disponible</span>}</div><div className="pdx-hero-facts"><span>Altura modelo: <b>{decimal(form.altura_modelo)}</b></span><span>Peso: <b>{form.peso!=null?decimal(form.peso)+' kg':'—'}</b></span><span>Captura: <b>{value(form.catch_rate)}</b></span></div><GenderRatio form={form}/></div>
            <div className="pdx-form-controls"><label className="pdx-field">Forma<select value={form.id} onChange={e=>change({formId:e.target.value})}>{p.formas.map(f=><option key={f.id} value={f.id}>{f.es_predeterminada?(lang==='en'?'Default':'Predeterminada'):gameTerms.get('pixelmon.generic.form.'+f.clave,lang,f.nombre||f.clave)}</option>)}</select></label><label className="pdx-switch"><input type="checkbox" checked={shiny} onChange={e=>setShiny(e.target.checked)}/> ✦ Variocolor</label></div>
        </div>
        {form.herencia?.requiere_revision&&<p className="pdx-notice">Algunos datos proceden de una forma base y están pendientes de revisión.</p>}
        <div className="pdx-section-nav" aria-label="Secciones de la ficha">{Object.entries(DETAIL_TABS).map(([key,label])=><button type="button" key={key} className={'pdx-button '+(activeTab===key?'is-active':'')} aria-pressed={activeTab===key} aria-controls="pdx-detail-panel" onClick={()=>change({tab:key})}>{label}</button>)}</div>
        <div id="pdx-detail-panel" className="pdx-tab-content chronicles-panel-entry" role="region" aria-label={DETAIL_TABS[activeTab]} key={form.id+'-'+activeTab}>
            {activeTab==='overview'?<Overview pokemon={p} form={form}/>:
                <section className="pdx-panel pdx-sheet-section"><h3>{activeTab==='evolutions'?'Evoluciones':activeTab==='drops'?'Objetos que suelta':activeTab==='breeding'?'Requisitos de crianza':activeTab==='spawns'?'Localizaciones y objetos equipados':'Movimientos'}</h3>
                    {activeTab==='evolutions'?<Evolutions form={form}/>:activeTab==='drops'?<Drops pokemon={p} form={form}/>:activeTab==='breeding'?<Breeding form={form}/>:activeTab==='spawns'?<Spawns pokemon={p} form={form}/>:<FormMoves form={form}/>}
                </section>}
        </div>
    </>;
}
function Detail({id}) {
    const [params,setParams]=useSearchParams();
    useEffect(()=>{window.scrollTo(0,0);},[id]);
    const selected=params.get('formId')||'', tab=Object.prototype.hasOwnProperty.call(DETAIL_TABS,params.get('tab'))?params.get('tab'):'overview';
    const [shiny,setShiny]=useState(false);
    const state=useData(path('/pokemon/'+encodeURIComponent(id),{formId:selected}));
    function change(next) {
        const p=new URLSearchParams(params);Object.entries(next).forEach(([k,v])=>v?p.set(k,v):p.delete(k));setParams(p,{preventScrollReset:true});
    }
    return <Status state={state}>{p=>p.forma?<DetailContent key={p.forma.id} pokemon={p} form={p.forma} tab={tab} change={change} shiny={shiny} setShiny={setShiny}/>:<><Link className="pdx-button" to="/Pokedex"><FaArrowLeft/> Volver a la Pokédex</Link><p className="pdx-notice">{p.nombre}: sin formas registradas.</p></>}</Status>;
}
const ITEM_USES={evolution:'Evolución',combat:'Combate',equipment:'Equipable',capture:'Captura',medicine:'Medicina',training:'Entrenamiento',berry:'Bayas',fossil:'Fósiles',utility:'Utilidad Pokémon',machine:'MT / MO / DT',breeding:'Crianza',drop:'Drops',wild_held:'Equipado en salvajes',crafting:'Fabricación',block:'Bloque'};
const ITEM_SOURCES={pixelmon:'Pixelmon',minecraft:'Minecraft',biomesoplenty:'Biomes O’ Plenty',tcg:'TCG'};
function ItemTags({uses=[]}) {
    return <div className="pdx-item-tags">{Object.entries(ITEM_USES).filter(([k])=>uses.includes(k)).map(([k,label])=><span className={'pdx-item-tag pdx-use-'+k} key={k}>{label}</span>)}</div>;
}
function ItemSection({title,entries,render}) {
    const [limit,setLimit]=useState(12);
    if(!entries?.length)return null;
    return <section className="pdx-item-section"><h4>{title} <small>({entries.length} registros)</small></h4><div className="pdx-item-relations">{entries.slice(0,limit).map((entry,i)=><div className="pdx-item-relation" key={i}>{render(entry)}</div>)}</div>{entries.length>limit&&<button type="button" className="pdx-button" onClick={()=>setLimit(n=>n+24)}>Ver más ({entries.length-limit})</button>}</section>;
}
function ItemPokemonLink({id,formId,name,form}) {
    return <Link className="pdx-item-link" to={path('/Pokedex/'+id,{formId})}>{name}{form&&form!=='base'?' · '+friendly(form):''} <FaArrowRight aria-hidden="true"/></Link>;
}
function ItemGuide({id}) {
    const state=useData('/items/'+id);
    return <Status state={state}>{d=><div className="pdx-item-guide">
        {d.descripcion_es&&<p className="pdx-item-description">{d.descripcion_es}</p>}
        {d.captura_base!=null&&<p><b>Multiplicador base de captura:</b> ×{decimal(d.captura_base)}</p>}
        <ItemSection title="Evoluciones relacionadas" entries={d.evoluciones} render={e=><><div className="pdx-item-evo-line"><ItemPokemonLink id={e.pokemon_id} formId={e.form_id} name={e.nombre} form={e.forma}/><span>→</span><ItemPokemonLink id={e.destino_pokemon_id} formId={e.destino_form_id} name={e.destino}/></div><div className="pdx-item-meta">{friendly(e.metodo)}{e.nivel!=null?' · Nivel '+e.nivel:''}{e.objeto_uso&&e.objeto_uso!==d.registry_id?' · Objeto adicional: '+friendly(e.objeto_uso):''}</div>{e.condiciones?.conditions?.map((c,i)=><div className="pdx-item-meta" key={i}>{evolutionTitle(c)}: {evolutionFacts(c).map(([k,v])=>k+': '+v).join(' · ')}</div>)}{e.destino_selector?.includes('palette:')&&<small>Variante: {friendly(e.destino_selector.split('palette:')[1])}</small>}</>}/>
        <ItemSection title="Pokémon que lo sueltan" entries={d.drops} render={r=><><ItemPokemonLink id={r.pokemon_id} formId={r.form_id} name={r.nombre} form={r.forma}/><span className="pdx-item-meta">Probabilidad: {percent(r.probabilidad)} · Cantidad: {r.min_cantidad===r.max_cantidad?value(r.min_cantidad):value(r.min_cantidad)+' – '+value(r.max_cantidad)}</span>{r.variante&&r.variante!==d.nombre&&<small>{r.variante}</small>}</>}/>
        <ItemSection title="Pokémon salvajes que pueden llevarlo" entries={d.equipados} render={r=><><ItemPokemonLink id={r.pokemon_id} formId={r.form_id} name={r.nombre} form={r.forma}/><span className="pdx-item-meta">Probabilidad según aparición: {percent(r.probabilidad)}</span>{r.variante&&r.variante!==d.nombre&&<small>{r.variante}</small>}</>}/>
        <ItemSection title="Requisitos de crianza por tipo" entries={d.crianza} render={r=><><strong>{ruleType(r.selector)}</strong><span> ×{value(r.cantidad)}</span></>}/>
        <ItemSection title="Movimientos que enseña" entries={d.maquinas} render={m=><><strong><GameName row={m} kind="move"/></strong> <Type type={m.tipo}/><span className="pdx-item-meta">{m.clase} {m.numero} · Gen. {m.generacion} {m.region||''}</span>{m.descripcion_es&&<small>{m.descripcion_es}</small>}</>}/>
        <ItemSection title="Recetas y materiales" entries={d.recetas} render={r=><><strong>{r.metodo} · Resultado ×{r.cantidad}{r.condicional?' (condicional)':''}</strong><ul className="pdx-materials">{r.materiales.map((m,i)=><li key={i}><span><GameName row={m}/></span><b>×{m.cantidad}</b></li>)}</ul></>}/>
        <ItemSection title="Se utiliza para fabricar" entries={d.ingrediente_de} render={r=><span><GameName row={r}/></span>}/>
        <ItemSection title="Variantes" entries={(d.variantes||[]).length>1?d.variantes:[]} render={v=><><strong><GameName row={v}/></strong><ExtraFacts title="Características" entries={recordFacts(v.componentes)}/></>}/>
        {!d.descripcion_es&&!d.evoluciones?.length&&!d.drops?.length&&!d.equipados?.length&&!d.crianza?.length&&!d.maquinas?.length&&!d.recetas?.length&&!d.ingrediente_de?.length&&<p>No hay otros usos documentados para este objeto.</p>}
    </div>}</Status>;
}
function ItemsCatalog() {
    const f=useFilters(),[use,setUse]=useState(''),[namespace,setNamespace]=useState(''),[open,setOpen]=useState(null);
    const state=useData(path('/items',{q:f.committed,use,namespace,page:f.page,limit:30}));
    function reset(){f.reset();setUse('');setNamespace('');setOpen(null);}
    return <><div className="pdx-filters pdx-item-filters"><Search query={f.q} onChange={v=>{f.setQ(v);setOpen(null);}} placeholder="Buscar objeto (ES/EN)…"/><Select label="Uso" options={{related:"Relacionados con Pokémon",...ITEM_USES}} selected={use} onChange={v=>{setUse(v);f.setPage(1);setOpen(null);}} all="Todos los usos"/><Select label="Origen" options={ITEM_SOURCES} selected={namespace} onChange={v=>{setNamespace(v);f.setPage(1);setOpen(null);}}/><button className="pdx-button pdx-reset" type="button" onClick={reset}><FaUndo aria-hidden="true"/> Restablecer</button></div>
        <Status state={state}>{data=><><div className="pdx-results">{data.pagination.total.toLocaleString('es-ES')} objetos encontrados</div><div className="pdx-rows pdx-item-catalog">{data.data.map(item=><article className="pdx-row pdx-item-card" key={item.id}><div className="pdx-item-header"><div className="pdx-item-title"><strong><GameName row={item}/></strong><small>{ITEM_SOURCES[item.registry_id.split(':')[0]]||friendly(item.registry_id.split(':')[0])}{item.variantes>1?' · '+item.variantes+' variantes':''}</small><ItemTags uses={item.usos}/></div><button type="button" className="pdx-button" aria-expanded={open===item.id} onClick={()=>setOpen(open===item.id?null:item.id)}>{open===item.id?'Ocultar':'Ver usos'}</button></div>{open!==item.id&&item.descripcion_es&&<p className="pdx-item-description pdx-item-preview">{item.descripcion_es}</p>}{open===item.id&&<ItemGuide key={item.id} id={item.id}/>}</article>)}</div>{!data.data.length&&<p className="pdx-notice">Sin resultados.</p>}<Pager pagination={data.pagination} onChange={v=>{f.setPage(v);setOpen(null);}}/></>}</Status>
    </>;
}

function CatalogDetail({kind,id}) {
    const [page,setPage]=useState(1);
    const state=useData(kind==='moves'?'/moves/'+id:path('/items/'+id+'/variants',{page,limit:30}));
    return <Status state={state}>{d=>kind==='moves'?<><p>{d.descripcion_es||'Sin descripción en español.'}</p><h4>Máquinas asociadas</h4>{d.maquinas?.length?d.maquinas.map(m=><p key={m.id}>{m.clase} {m.numero} · Gen. {m.generacion} {m.region||''}</p>):<p>No tiene máquinas registradas.</p>}</>:<><div className="pdx-rows">{d.data.map(v=><div className="pdx-row" key={v.variante_id}><strong><GameName row={v}/></strong><ExtraFacts title="Características" entries={recordFacts(v.componentes)}/></div>)}</div><Pager pagination={d.pagination} onChange={setPage}/></>}</Status>;
}
function Catalog({kind}) {
    const lang=useGameLanguage();
    const typeLabels=Object.fromEntries(Object.entries(TYPES).map(([k,v])=>[k,gameTerms.get('type.'+k.toLowerCase(),lang,v)]));
    const f=useFilters(),[type,setType]=useState(''),[category,setCategory]=useState(''),[open,setOpen]=useState(null);
    const state=useData(path('/'+kind,{q:f.committed,page:f.page,limit:30,...(kind==='moves'?{type,category}:{})}));
    return <><div className="pdx-filters"><Search query={f.q} onChange={v=>{f.setQ(v);setOpen(null);}} placeholder={kind==='items'?'Buscar objeto (ES/EN)…':'Buscar movimiento (ES/EN)…'}/>{kind==='moves'&&<><Select label="Tipo" options={typeLabels} selected={type} onChange={v=>{setType(v);f.setPage(1);setOpen(null);}}/><Select label="Categoría" options={CATEGORIES} selected={category} onChange={v=>{setCategory(v);f.setPage(1);setOpen(null);}}/></>}</div><Status state={state}>{data=><><div className={"pdx-rows "+(kind==='moves'?'pdx-catalog-moves':'')}>{data.data.map(m=><article className="pdx-row" key={m.id}><div className="pdx-row-top"><strong><GameName row={m} kind={kind==='moves'?'move':'item'}/></strong><button className="pdx-button" aria-expanded={open===m.id} onClick={()=>setOpen(open===m.id?null:m.id)}>{open===m.id?'Ocultar':'Ver detalles'}</button></div>{kind==='moves'?<MoveStats m={m}/>:<p>{m.variantes} variantes</p>}{open===m.id&&<CatalogDetail key={m.id} kind={kind} id={m.id}/>}</article>)}</div>{!data.data.length&&<p className="pdx-notice">Sin resultados.</p>}<Pager pagination={data.pagination} onChange={v=>{f.setPage(v);setOpen(null);}}/></>}</Status></>;
}
export default function Pokedex() {
    const revision=useSeasonRevision();
    const {id}=useParams();
    const [params,setParams]=useSearchParams();
    const kind=['moves','items'].includes(params.get('catalog'))?params.get('catalog'):'pokemon';
    return <SeasonRevision.Provider value={revision}><div className={'pokedex-page'+(id==null&&kind==='pokemon'?' pdx-full-list':'')}><div className="pdx-shell"><header className="pdx-heading"><FaBookOpen aria-hidden="true"/><div><h1>Pokédex</h1><p>Pixelmon Chronicles 2 · Pixelmon 9.4.3</p></div><GameLanguageSwitch/></header>{id!=null?<Detail key={id} id={id}/>:<><div className="pdx-tabs" aria-label="Catálogos">{Object.entries({pokemon:'Pokémon',moves:'Movimientos',items:'Objetos'}).map(([key,label])=><button key={key} className={'pdx-button '+(kind===key?'is-active':'')} aria-pressed={kind===key} onClick={()=>setParams(key==='pokemon'?{}:{catalog:key})}>{label}</button>)}</div>{kind==='pokemon'?<PokemonList/>:kind==='items'?<ItemsCatalog/>:<Catalog key={kind} kind={kind}/>}</>}</div></div></SeasonRevision.Provider>;
}
