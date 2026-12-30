import {chamberNames as gachaChamberNames} from '../utils/gachaChamberNames.js';
import React, { useState, useEffect, useCallback } from 'react';
import useSeasonRevision from '../hooks/useSeasonRevision.js';
import axios from 'axios';
import ChroniclesModal from '../components/ChroniclesModal.jsx';
import { ENV } from '../utils/env.js';
import '../styles/AdminPages.scss'; 
import {Link,useLocation} from 'react-router-dom';
import AdminGachaHistory from './AdminGachaHistory.jsx';
import '../styles/AdminChronicles.scss';
import '../styles/AdminDashboard.scss';
import '../styles/AdminGachaChambers.scss';
import {PanelPagination,usePanelPagination} from '../components/PanelPagination.jsx';
import { FaSearch,FaHistory,FaCog } from 'react-icons/fa';
import GachaImagePicker,{GachaItemImage,imageCategoryFor} from '../components/GachaImagePicker.jsx';

export default function AdminGacha(){
 const location=useLocation();
 return new URLSearchParams(location.search).get('tab')==='history'?<AdminGachaHistory/>:<AdminGachaCatalog/>;
}
const rareCode={Comun:'C','Poco Comun':'UC',Rara:'R','Muy Rara':'UR',Mitica:'M'};
const chamberNames=Object.fromEntries(Object.entries(gachaChamberNames).filter(([id])=>Number(id)<=4));
const rarityLabels={Comun:'Común','Poco Comun':'Poco común',Rara:'Rara','Muy Rara':'Muy rara',Mitica:'Mítica'};
const formatChance=n=>n==null?'—':(n>0&&n<0.00001?'< 0,001 %':(n*100).toLocaleString('es-ES',{maximumFractionDigits:3})+' %');
const defaultPrize=k=>({id:null,name:'',rareza:'Comun',peso:10,imagen:'',comando_mc:'',key_type:k,unlock_week:1,enabled:true});
const normalize=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function AdminGachaCatalog() {
    const [search,setSearch]=useState(''),[rarityFilter,setRarityFilter]=useState('all'),[loadError,setLoadError]=useState('');
    const [chamberFilter,setChamberFilter]=useState('all'),[statusFilter,setStatusFilter]=useState('available'),[previewWeek,setPreviewWeek]=useState('real');
    const [chambers,setChambers]=useState([]),[realWeek,setRealWeek]=useState(1);
    const revision=useSeasonRevision();
    const [animationOpen,setAnimationOpen]=useState(false);
    const [animationMode,setAnimationMode]=useState(null),[animationBusy,setAnimationBusy]=useState(false),[animationError,setAnimationError]=useState('');
    const [items, setItems] = useState([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalMode, setModalMode] = useState('add');
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [modalBusy, setModalBusy] = useState(false);
    const [modalError, setModalError] = useState('');
    useEffect(() => { setModalError(''); }, [isModalOpen, deleteTarget]);
    
    const [formData, setFormData] = useState(()=>defaultPrize(1));

    // 🔥 NUEVOS ESTADOS PARA EL SELECTOR DE IMÁGENES
    const [imageCategory, setImageCategory] = useState('all');

    const fetchItems = useCallback(async () => {
        try {
            const res = await axios.get(`${ENV.REACT_APP_BACKEND_URL}/api/gacha/manage`, {
                withCredentials: true
            });
            setItems(res.data.items||[]);setChambers(res.data.chambers||[]);setRealWeek(res.data.week||1);setLoadError('');
        } catch (error) {
            setLoadError(error.response?.data?.message||'No se pudo cargar el catálogo.');
        }
    }, []);
    useEffect(()=>{fetchItems();},[fetchItems,revision]);

    useEffect(() => {
        let active=true;
        axios.get(ENV.REACT_APP_BACKEND_URL+'/api/gacha/settings',{withCredentials:true})
         .then(r=>{if(active)setAnimationMode(r.data.interactiveAnimation);})
         .catch(()=>{if(active)setAnimationError('No se pudo cargar el modo de apertura.');});
        return()=>{active=false;};
    }, []);
    async function changeAnimation(){
        if(animationBusy||animationMode===null)return;
        setAnimationBusy(true);setAnimationError('');
        try{
            const r=await axios.post(ENV.REACT_APP_BACKEND_URL+'/api/gacha/admin/settings',{interactiveAnimation:!animationMode},{withCredentials:true});
            setAnimationMode(r.data.interactiveAnimation);
        }catch(e){setAnimationError(e.response?.data?.message||'No se pudo guardar el ajuste.');}finally{setAnimationBusy(false);}
    }

    const openAddModal = () => {
        setModalMode('add');
        setFormData(defaultPrize(chamberNames[chamberFilter]?Number(chamberFilter):1));
        setImageCategory('all');
        setIsModalOpen(true);
    };

    const openEditModal = (item) => {
        setModalMode('edit');
        setFormData({...item,key_type:item.key_type??'',enabled:Boolean(item.enabled),unlock_week:item.unlock_week<=6?item.unlock_week:1});
        setImageCategory(imageCategoryFor(item.imagen));
        setIsModalOpen(true);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (modalBusy) return;
        if(!formData.imagen){setModalError('Selecciona una imagen del catálogo.');return;}
        setModalBusy(true); setModalError('');
        try {
            await axios.post(`${ENV.REACT_APP_BACKEND_URL}/api/gacha/manage`, formData, {
                withCredentials: true
            });
            setIsModalOpen(false);
            fetchItems();
        } catch (error) {
            setModalError(error.response?.data?.message || 'Error al guardar');
        } finally { setModalBusy(false); }
    };

    const confirmDelete = async () => {
        if (modalBusy) return;
        setModalBusy(true); setModalError('');
        try {
            await axios.delete(`${ENV.REACT_APP_BACKEND_URL}/api/gacha/manage/${deleteTarget}`, {
                withCredentials: true
            });
            setDeleteTarget(null);
            fetchItems();
        } catch (error) {
            setModalError(error.response?.data?.message || 'Error al eliminar');
        } finally { setModalBusy(false); }
    };

    const week=previewWeek==='real'?realWeek:Number(previewWeek);
    const status=x=>{
      if(x.key_type==null)return 'legacy';
      if(!x.enabled)return 'disabled';
      if(x.invalid)return 'invalid';
      const chamber=chambers.find(c=>Number(c.key_type)===Number(x.key_type));
      return !chamber?.keyPublished||chamber.keyWeek>week||x.effectiveWeek>week?'locked':'available';
    };
    const filtered=items.filter(x=>((chamberFilter==='all'&&x.key_type!=null)||(chamberFilter==='legacy'?x.key_type==null:String(x.key_type)===chamberFilter))&&(rarityFilter==='all'||x.rareza===rarityFilter)&&(chamberFilter==='legacy'||statusFilter==='all'||status(x)===statusFilter)&&(!search||[x.name,x.id,x.imagen,x.comando_mc].some(v=>normalize(v).includes(normalize(search)))));
    const paging=usePanelPagination(filtered,20,[search,rarityFilter,chamberFilter,statusFilter,week].join('|'));
    const selectedChamber=chambers.find(c=>String(c.key_type)===chamberFilter);
    const weekRates=selectedChamber?.weeks?.find(w=>w.week===week);
    const statusLabels={disabled:'Desactivado',invalid:'No verificado',locked:'Bloqueado',available:'Disponible'};
    return (
        <div className="home-ct admin-chronicles-page admin-responsive admin-gacha-page chron-panel-scroll-page chron-panel-chamber-page d-flex flex-column align-items-center mt-4">
            <div className="home-menu chron-panel-wide p-2 p-sm-3 p-lg-4 admin-streak-ct">
                <header className="ac-header"><div><h2>CATÁLOGO DE GACHAPÓN</h2><p>{items.filter(p=>p.key_type!=null&&p.enabled).length} premios activos · 4 cámaras de objetos</p></div><div className="ac-header-actions"><button type="button" className="ac-button" onClick={()=>setAnimationOpen(true)} title="Configurar las aperturas"><FaCog/> Apertura predeterminada: {animationMode===null?'—':animationMode?'Manual':'Automática'}</button><Link className="ac-button" to="/admin/gacha?tab=history"><FaHistory/> Historial de jugadores</Link><button className="ac-primary" onClick={openAddModal}>+ Añadir ítem</button></div></header>
                {loadError&&<p role="alert" className="ac-error">{loadError}</p>}
                <div className="chron-panel-gallery-layout chron-panel-gacha-layout">
                  <aside className="chron-panel-gallery-filters">
                    <div className="chron-panel-filter-heading"><h3>Filtros</h3><button className="ac-button" type="button" onClick={()=>{setSearch('');setRarityFilter('all');setChamberFilter('all');setStatusFilter('available');setPreviewWeek('real');}}>Restablecer</button></div>
                    <label htmlFor="admin-gacha-search">Buscar ítem</label><div className="chron-panel-search"><FaSearch aria-hidden="true"/><input id="admin-gacha-search" value={search} placeholder="Nombre o ID" onChange={e=>setSearch(e.target.value)}/></div>
                    <label htmlFor="admin-chamber-select">Cámara</label><select id="admin-chamber-select" value={chamberFilter} onChange={e=>{setChamberFilter(e.target.value);setStatusFilter(e.target.value==='legacy'?'all':'available');}}><option value="all">Todas las cámaras</option>{Object.entries(chamberNames).map(([v,n])=><option key={v} value={v}>{n} ({items.filter(p=>String(p.key_type)===v).length})</option>)}<option value="legacy">Antiguos · sin cámara</option></select>
                    <label htmlFor="admin-gacha-rarity-filter">Rareza</label><select id="admin-gacha-rarity-filter" value={rarityFilter} onChange={e=>setRarityFilter(e.target.value)}><option value="all">Todas</option>{Object.keys(rareCode).map(r=><option key={r} value={r}>{rarityLabels[r]}</option>)}</select>
                    <label htmlFor="admin-chamber-week-preview">Semana de disponibilidad</label><select id="admin-chamber-week-preview" value={previewWeek} onChange={e=>{setPreviewWeek(e.target.value);if(chamberFilter!=='legacy')setStatusFilter('available');}}><option value="real">Temporada real · S{realWeek}</option>{[1,2,3,4,5,6].map(w=><option key={w} value={w}>Semana {w}</option>)}</select>
                    <label htmlFor="admin-chamber-status">Estado del premio</label><select id="admin-chamber-status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">Todos</option>{Object.entries(statusLabels).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select>
                    <small>Las semanas de apertura de las llaves se conservan en Tiendas. Seleccionar una semana muestra los premios disponibles en esa fecha. Cambia Estado para ver los bloqueados.</small>
                  </aside>
                  <main className="chron-panel-gallery-main">
                    <div className="chron-panel-gallery-summary"><strong>{filtered.length} premios · Semana {week}</strong>{selectedChamber?.keyWeek!=null&&<small>Llave: {selectedChamber.keyPublished?"desde semana "+selectedChamber.keyWeek:"sin publicar"}</small>}{!selectedChamber?.keyPublished&&selectedChamber&&selectedChamber.keyWeek==null&&<small>Llave no configurada</small>}<small>Página {paging.current} de {paging.pages}</small></div>
                    {selectedChamber&&<section className="chron-panel-chamber-rates" aria-label="Probabilidades por rareza">
                      {weekRates?.error?<small role="status">{weekRates.error}</small>:Object.keys(rareCode).map(r=>{
                        const base=selectedChamber.rates.find(x=>x.rareza===r);
                        const effective=weekRates?.rarities.find(x=>x.rareza===r);
                        return <div key={r} className={'chron-panel-chamber-rate ac-r-'+rareCode[r]}><small>{rarityLabels[r]}</small><strong>{effective?formatChance(effective.probabilidad/10000):'—'}</strong>{effective&&base&&Number(base.weight_bp)!==effective.probabilidad&&<small>Base {formatChance(Number(base.weight_bp)/10000)}</small>}</div>;
                      })}
                    </section>}
                <div className="table-container chron-panel-panel-scroll" ref={paging.ref} role="region" aria-label="Catálogo de gachapón, desplazable horizontalmente" tabIndex={0}>
                    <table className="admin-gacha-table">
                        <thead>
                            <tr>
                                <th scope="col">Producto</th>
                                <th scope="col">Cámara / semana</th>
                                <th scope="col">Rareza</th>
                                <th scope="col">Peso</th>
                                <th scope="col">Probabilidad</th>
                                <th scope="col">Estado</th>
                                
                                <th scope="col">Comando</th>
                                <th scope="col">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {!paging.visible.length&&<tr><td colSpan={8}>No hay premios que coincidan con los filtros de esta semana.</td></tr>}
                            {paging.visible.map((item) => (
                                <tr key={item.id}>
                                    <td className="gacha-item-name"><div className="ac-item"><GachaItemImage value={item.imagen}/><div><strong>{item.name}{item.units>1?" ×"+item.units:""}</strong><small>#{item.id}</small></div></div></td>
                                    <td><div className="chron-panel-chamber-cell"><strong>{chamberNames[item.key_type]||'Antiguo'}</strong><small>{item.effectiveWeek>6?(item.needsUltra?'Ultraespacio cerrado':'Sin desbloqueo'):'Semana '+item.effectiveWeek}</small></div></td>
                                    <td><span className={'ac-rarity ac-r-'+(rareCode[item.rareza]||'C')}>{rarityLabels[item.rareza]||item.rareza}</span></td>
                                    <td>{item.peso}</td>
                                    <td className="chron-panel-chamber-chance">{formatChance(item.odds?.[week-1])}</td>
                                    <td><span className={'chron-panel-chamber-status status-'+status(item)}>{statusLabels[status(item)]||'Antiguo'}</span></td>
                                    
                                    <td className="gacha-item-command"><code>{item.comando_mc}</code></td>
                                    <td>
                                        <div className="actions">
                                            <button className="btn-edit" onClick={() => openEditModal(item)}>Editar</button>
                                            <button className="btn-delete" onClick={() => setDeleteTarget(item.id)}>Eliminar</button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <PanelPagination paging={paging} total={filtered.length} label="productos"/>
                  </main>
                </div>
            </div>
            {animationOpen&&<ChroniclesModal title="Modo de apertura predeterminado" size="small" busy={animationBusy} onClose={()=>setAnimationOpen(false)} footer={<button className="btn-cancel" type="button" onClick={()=>setAnimationOpen(false)}>Cerrar</button>}>
                <div className="chron-panel-animation-choices">
                  <button type="button" className={'chron-panel-choice'+(animationMode===true?' selected':'')} aria-pressed={animationMode===true} disabled={animationBusy||animationMode===null} onClick={()=>{if(animationMode===false)changeAnimation();}}><strong>Manual</strong><small>El jugador activa los pasos y revela cada premio.</small></button>
                  <button type="button" className={'chron-panel-choice'+(animationMode===false?' selected':'')} aria-pressed={animationMode===false} disabled={animationBusy||animationMode===null} onClick={()=>{if(animationMode===true)changeAnimation();}}><strong>Automática</strong><small>La apertura y revelación avanzan solas.</small></button>
                </div>
                <p className="chron-panel-readonly-note">Valor inicial de las cámaras y la órbita onírica. Cada jugador puede elegir su propio modo en este navegador.</p>{animationError&&<p role="alert" className="ac-error">{animationError}</p>}
            </ChroniclesModal>}

            {/* MODAL DE AÑADIR / EDITAR (REDISEÑADO) */}
            {isModalOpen && (
                <ChroniclesModal title={modalMode === 'add' ? 'Añadir Ítem al Catálogo' : `Editar Ítem: ${formData.name}`} onClose={() => setIsModalOpen(false)} size="wide" busy={modalBusy} onSubmit={handleSave}
                    footer={<>
<button disabled={modalBusy} type="button" className="btn-cancel" onClick={() => setIsModalOpen(false)}>Cancelar</button>
                                    <button disabled={modalBusy} type="submit" className="btn-confirm">Guardar Ítem</button>
                    </>}>
<div className="row g-2 g-md-3">
{modalError && <p className="chronicles-modal-error" role="alert">{modalError}</p>}
{/* Fila 1: Nombre y Rareza */}
                                <div className="col-12 col-sm-6 form-group">
                                    <label htmlFor="admin-gacha-name">Nombre del Ítem</label>
                                    <input id="admin-gacha-name" type="text" className="form-control bg-dark text-white border-secondary" value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} required />
                                </div>

                                <div className="col-12 col-sm-6 form-group">
                                    <label htmlFor="admin-gacha-rarity">Rareza</label>
                                    <select id="admin-gacha-rarity" className="form-select bg-dark text-white border-secondary" value={formData.rareza} onChange={(e) => setFormData({...formData, rareza: e.target.value})}>
                                        <option value="Comun">Común (Gris)</option>
                                        <option value="Poco Comun">Poco Común (Verde)</option>
                                        <option value="Rara">Rara (Azul)</option>
                                        <option value="Muy Rara">Muy Rara (Morada)</option>
                                        <option value="Mitica">Mítica (Naranja)</option>
                                    </select>
                                </div>

                                <div className="col-12 col-sm-6 form-group">
                                    <label htmlFor="admin-prize-chamber">Cámara</label>
                                    <select required id="admin-prize-chamber" className="form-select bg-dark text-white border-secondary" value={formData.key_type??''} onChange={e=>setFormData({...formData,key_type:e.target.value})}><option value="" disabled>Selecciona una cámara</option>{Object.entries(chamberNames).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select>
                                </div>
                                <div className="col-12 col-sm-6 form-group">
                                    <label htmlFor="admin-prize-week">Semana mínima del premio</label>
                                    <select id="admin-prize-week" className="form-select bg-dark text-white border-secondary" value={formData.unlock_week} onChange={e=>setFormData({...formData,unlock_week:e.target.value})}>{[1,2,3,4,5,6].map(w=><option key={w} value={w}>Semana {w}</option>)}</select>
                                    <small>Se respeta también el desbloqueo exacto de la tienda y del Ultraespacio.</small>
                                </div>
                                <div className="col-12 form-group"><label className="chron-panel-chamber-enabled"><input type="checkbox" checked={formData.enabled} onChange={e=>setFormData({...formData,enabled:e.target.checked})}/> Premio activo</label></div>
                                {/* Fila 2: Peso y Selector de Carpeta */}
                                <div className="col-12 col-sm-6 form-group">
                                    <label htmlFor="admin-gacha-weight">Peso dentro de la rareza</label>
                                    <input id="admin-gacha-weight" type="number" min="1" max="1000000000" step="1" className="form-control bg-dark text-white border-secondary" value={formData.peso} onChange={(e) => setFormData({...formData, peso: e.target.value})} required />
                                </div>

                                <div className="col-12 col-sm-6 form-group">
                                    <label htmlFor="admin-gacha-category">Categoría de Imagen</label>
                                    <select id="admin-gacha-category" className="form-select bg-dark text-white border-secondary" value={imageCategory} onChange={e=>setImageCategory(e.target.value)}>
                                        <option value="all">Todas las imágenes</option>{Object.entries({pixelmon:'Pixelmon',minecraft:'Minecraft',chronicles:'Chronicles',backpacks:'Sophisticated Backpacks',waystones:'Waystones',framedblocks:'FramedBlocks',elevator:'Elevator',ui:'Interfaz',revision:'Por clasificar'}).map(([key,label])=><option key={key} value={key}>{label}</option>)}
                                    </select>
                                </div>

                                <div className="col-12 form-group">
                                    <GachaImagePicker key={imageCategory} category={imageCategory} value={formData.imagen} onSelect={imagen=>setFormData(d=>({...d,imagen}))}/>
                                </div>

                                {/* Fila 4: Comando */}
                                <div className="col-12 form-group">
                                    <label htmlFor="admin-gacha-command">Comando de Minecraft (usa %player% para el nombre)</label>
                                    <input id="admin-gacha-command" type="text" className="form-control bg-dark text-white border-secondary" value={formData.comando_mc} onChange={(e) => setFormData({...formData, comando_mc: e.target.value})} placeholder="Ej: /give %player% pixelmon:poke_ball 5" required />
                                </div>
</div>
                </ChroniclesModal>
            )}

            {/* MODAL DE ELIMINAR (Se mantiene igual) */}
            {deleteTarget !== null && (
                <ChroniclesModal title="¿Eliminar Ítem del Catálogo?" onClose={() => setDeleteTarget(null)} size="small" busy={modalBusy}
                    footer={<>
<button disabled={modalBusy} className="btn-cancel" onClick={() => setDeleteTarget(null)}>Cancelar</button>
                            <button disabled={modalBusy} className="btn-confirm-delete" onClick={confirmDelete}>Sí, eliminar</button>
                    </>}>
{modalError && <p className="chronicles-modal-error" role="alert">{modalError}</p>}
 {items.filter(item=>item.id===deleteTarget).map(item=><div className="chronicles-reward-preview" key={item.id}><GachaItemImage value={item.imagen} lazy={false}/><div className="chronicles-reward-caption"><strong>{item.name}</strong>{item.units>1&&<small>×{item.units}</small>}</div></div>)}
<p>¿Estás seguro de que quieres borrar este ítem? Dejará de salir en su cámara. Las recompensas e historiales anteriores se conservan.</p>
                </ChroniclesModal>
            )}
        </div>
    );
}