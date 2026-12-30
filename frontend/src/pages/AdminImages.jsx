import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import axios from 'axios';
import ChroniclesModal from '../components/ChroniclesModal.jsx';
import { ENV } from '../utils/env.js';
import '../styles/AdminPages.scss';
import '../styles/AdminChronicles.scss';
import '../styles/AdminDashboard.scss';
import {PanelPagination,usePanelPagination} from '../components/PanelPagination.jsx'; 
import { FaEdit, FaTrash, FaUpload, FaMagic, FaCheck, FaTimes, FaSearch } from 'react-icons/fa';

// Comparación por nombre de archivo, ignorando mayúsculas, tildes y espacios.
const normalizeImageName = (value) => value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
const categoryLabels={pixelmon:'Pixelmon',minecraft:'Minecraft',chronicles:'Chronicles',backpacks:'Sophisticated Backpacks',waystones:'Waystones',framedblocks:'FramedBlocks',elevator:'Elevator',ui:'Interfaz',revision:'Por clasificar'};
const imageSrc=(image)=>image.path.split('/').map(encodeURIComponent).join('/');
const PAGE=36;

export default function AdminImages() {
    const [category, setCategory] = useState('all');
    const [subtype,setSubtype]=useState('all'),[view,setView]=useState('active'),[mergeTarget,setMergeTarget]=useState(null),[mergeError,setMergeError]=useState('');
    const [images, setImages] = useState([]);
    const [imageError, setImageError] = useState('');
    const [loadingImages, setLoadingImages] = useState(false);
    const requestId = useRef(0);
    const invalidateRequests = useCallback(() => {
    requestId.current++;
}, []);
    const [searchQuery, setSearchQuery] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [message, setMessage] = useState('');

    // Modal Subir
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [addFile, setAddFile] = useState(null);
    const [addCategory, setAddCategory] = useState('pixelmon');
    const [customName, setCustomName] = useState('');

    // 🔥 Modal Editar
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [editTarget, setEditTarget] = useState(null);
    const [editName, setEditName] = useState('');
    const [editFile, setEditFile] = useState(null);

    // Modales Custom
    const [convertTarget, setConvertTarget] = useState(null);
    const [convertError, setConvertError] = useState('');
    const [deleteTarget, setDeleteTarget] = useState(null);

    const fetchImages = useCallback(async () => {
        const id=++requestId.current;
        setLoadingImages(true); setImageError('');
        try {
            const res = await axios.get(`${ENV.REACT_APP_BACKEND_URL}/api/upload/catalog`, {
                withCredentials: true
            });
            if(id===requestId.current)setImages(Array.isArray(res.data)?res.data:[]);
        } catch (error) {
            if(id===requestId.current){setImages([]);setImageError('No se pudieron cargar las imágenes.');}
        } finally {
            if(id===requestId.current)setLoadingImages(false);
        }
    }, []);

    useEffect(() => {
        fetchImages();
        return invalidateRequests;
    }, [fetchImages, invalidateRequests]);

    const subtypes=useMemo(()=>[...new Set(images.filter(i=>!i.aliasOf&&(category==='all'||i.origin===category)).map(i=>i.subtype))].sort((a,b)=>a.localeCompare(b,'es')),[images,category]);
    const filteredImages=useMemo(()=>{
        const q=normalizeImageName(searchQuery);
        return images.filter(i=>(category==='all'||i.origin===category)&&(subtype==='all'||i.subtype===subtype)&&
          (view==='archived'?Boolean(i.aliasOf):!i.aliasOf&&(view!=='duplicates'||i.duplicates.length>0))&&
          (!q||[i.name,i.displayName,i.subtype,...i.productNames].some(v=>normalizeImageName(v).includes(q))));
    },[images,category,subtype,view,searchQuery]);
    const paging=usePanelPagination(filteredImages,PAGE,[category,subtype,view,searchQuery].join('|'));
    async function confirmMerge(){
        if(isLoading||!mergeTarget?.destination)return;
        setIsLoading(true);setMergeError('');
        try{
            const r=await axios.post(ENV.REACT_APP_BACKEND_URL+'/api/upload/merge',{source:mergeTarget.source.path,destination:mergeTarget.destination},{withCredentials:true});
            setMessage(r.data.message);setMergeTarget(null);fetchImages();
        }catch(e){setMergeError(e.response?.data?.message||'No se pudo unificar.');}
        finally{setIsLoading(false);}
    }

    // SUBIR
    const handleAddSubmit = async (e) => {
        e.preventDefault();
        if (!addFile) return;
        setMessage('');
        setIsLoading(true);
        const formData = new FormData();
        formData.append('image', addFile);
        formData.append('category', addCategory);
        if (customName) formData.append('customName', customName);

        try {
            await axios.post(`${ENV.REACT_APP_BACKEND_URL}/api/upload`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }, withCredentials: true
            });
            setMessage('¡Imagen agregada!');
            setIsAddModalOpen(false);
            setAddFile(null);
            setCustomName('');
            fetchImages();
        } catch (error) {
            setMessage(error.response?.data?.message || 'Error al subir');
        } finally {
            setIsLoading(false);
            setTimeout(() => setMessage(''), 3000); 
        }
    };

    // 🔥 ABRIR MODAL EDITAR
    const openEditModal = (image) => {
        const filename=image.name;
        setMessage('');
        setEditTarget(image);
        // Rellenamos el input quitando el .webp (o .png, etc.)
        setEditName(filename.split('.').slice(0, -1).join('.'));
        setEditFile(null);
        setIsEditModalOpen(true);
    };

    // 🔥 GUARDAR CAMBIOS DE EDICIÓN
    const handleEditSubmit = async (e) => {
        e.preventDefault();
        setMessage('');
        setIsLoading(true);
        const formData = new FormData();
        formData.append('category', editTarget.category);
        formData.append('customName', editName);
        
        // Si el usuario ha seleccionado una nueva imagen, la enviamos
        if (editFile) {
            formData.append('image', editFile);
        }

        try {
            await axios.put(`${ENV.REACT_APP_BACKEND_URL}/api/upload/replace/${editTarget.category}/${encodeURIComponent(editTarget.name)}`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }, withCredentials: true
            });
            setMessage('¡Imagen actualizada!');
            setIsEditModalOpen(false);
            fetchImages();
        } catch (error) {
            setMessage(error.response?.data?.message || 'Error al actualizar');
        } finally {
            setIsLoading(false);
            setTimeout(() => setMessage(''), 3000); 
        }
    };

    // CONVERTIR
    const confirmConvert = async () => {
        setIsLoading(true);
        setConvertError('');
        try {
            await axios.put(`${ENV.REACT_APP_BACKEND_URL}/api/upload/convert/${convertTarget.category}/${encodeURIComponent(convertTarget.name)}`, {}, {
                withCredentials: true
            });
            setMessage('¡Imagen convertida a WebP!');
            setConvertTarget(null);
            fetchImages();
        } catch (error) {
            setConvertError(error.response?.data?.message || 'Error al convertir');
        } finally {
            setIsLoading(false);
            setTimeout(() => setMessage(''), 3000); 
        }
    };

    // BORRAR
    const confirmDelete = async () => {
        setMessage('');
        setIsLoading(true);
        try {
            await axios.delete(`${ENV.REACT_APP_BACKEND_URL}/api/upload/${deleteTarget.category}/${encodeURIComponent(deleteTarget.name)}`, {
                withCredentials: true
            });
            setDeleteTarget(null);
            fetchImages();
        } catch (error) {
            setMessage(error.response?.data?.message || "Error al eliminar la imagen");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="home-ct admin-chronicles-page admin-responsive admin-images-page chron-panel-scroll-page d-flex flex-column align-items-center mt-4">
            <div className="home-menu chron-panel-wide p-2 p-sm-3 p-lg-4 admin-streak-ct">
                <header className="ac-header"><div><h2>GESTOR DE IMÁGENES</h2><p>{images.filter(i=>!i.aliasOf).length} imágenes activas · {images.filter(i=>i.aliasOf).length} archivadas</p></div><div className="ac-header-actions"><button className="ac-button" onClick={fetchImages}>Actualizar</button><button className="ac-primary" onClick={()=>{setMessage('');setAddCategory(category==='all'?'pixelmon':category);setIsAddModalOpen(true);}}><FaUpload/> Añadir imagen</button></div></header>
                {message&&<p role="status" className="chron-panel-message">{message}</p>}
                <div className="chron-panel-gallery-layout">
                    <main className="chron-panel-gallery-main">
                        <div className="chron-panel-gallery-summary"><strong>{filteredImages.length} resultados</strong><small>Página {paging.current} de {paging.pages}</small></div>
                        <div className="chron-panel-panel-scroll" ref={paging.ref} role="region" aria-label="Listado de imágenes" tabIndex={0}>{loadingImages?<p role="status" className="ac-empty">Cargando imágenes…</p>:imageError?<p role="alert" className="ac-empty">{imageError}</p>:!filteredImages.length?<p className="ac-empty">No se han encontrado imágenes con estos filtros.</p>:<>
                         <div className="chron-panel-image-grid">
                            {paging.visible.map(img=><article key={img.path} className="chron-panel-image-card">
                                <div className="chron-panel-image-art"><img src={imageSrc(img)+'?v='+requestId.current} alt="" loading="lazy" decoding="async"/></div>
                                <div className="chron-panel-image-details"><strong title={img.name}>{img.displayName||img.name}</strong><small>{categoryLabels[img.origin]} · {img.subtype}</small>
                                {img.aliasOf?<small className="chron-panel-archived" title={img.aliasOf}>Archivada hacia {img.aliasOf.split('/').pop()}</small>:<>
                                    <div className="chron-panel-image-actions"><button type="button" className="ac-button" onClick={()=>openEditModal(img)} title="Editar"><FaEdit/></button><button type="button" className="ac-button" title="Borrar" onClick={()=>{setMessage('');setDeleteTarget(img);}}><FaTrash/></button>{!img.name.toLowerCase().endsWith('.webp')&&<button className="ac-button" title="Convertir a WebP" onClick={()=>{setConvertError('');setConvertTarget(img);}}><FaMagic/></button>}</div>
                                    {img.duplicates.length>0&&<button className="chron-panel-duplicate" onClick={()=>{setMergeError('');setMergeTarget({source:img,destination:img.duplicates[0]});}}>Comparar duplicados ({img.duplicates.length})</button>}
                                </>}
                                </div>
                            </article>)}
                         </div>
                        </>}</div>
                        <PanelPagination paging={paging} total={filteredImages.length} label="imágenes"/>
                    </main>
                    <aside className="chron-panel-gallery-filters">
                        <div className="chron-panel-filter-heading"><h3>Filtros</h3><button className="ac-button" onClick={()=>{setCategory('all');setSubtype('all');setView('active');setSearchQuery('');}}>Restablecer</button></div>
                        <label htmlFor="admin-images-search">Buscar por nombre o producto</label>
                        <div className="chron-panel-search"><FaSearch aria-hidden="true"/><input id="admin-images-search" type="search" placeholder="Ej. Ultra Ball, poción…" value={searchQuery} onChange={e=>setSearchQuery(e.target.value)}/></div>
                        <label htmlFor="admin-images-filter">Carpeta de origen</label>
                        <select id="admin-images-filter" value={category} onChange={e=>{setCategory(e.target.value);setSubtype('all');}}><option value="all">Todas las carpetas</option>{Object.entries(categoryLabels).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select>
                        <label htmlFor="admin-images-subtype">Subtipo de objeto</label>
                        <select id="admin-images-subtype" value={subtype} onChange={e=>setSubtype(e.target.value)}><option value="all">Todos los subtipos</option>{subtypes.map(t=><option key={t} value={t}>{t}</option>)}</select>
                        <label htmlFor="admin-images-view">Estado de imágenes</label>
                        <select id="admin-images-view" value={view} onChange={e=>setView(e.target.value)}><option value="active">Activas</option><option value="duplicates">Posibles duplicados ({images.filter(i=>!i.aliasOf&&i.duplicates.length).length})</option><option value="archived">Archivadas</option></select>
                        
                    </aside>
                </div>
            </div>
            {mergeTarget&&<ChroniclesModal title="Unificar imágenes" size="wide" busy={isLoading} onClose={()=>setMergeTarget(null)} footer={<><button className="btn-cancel" disabled={isLoading} onClick={()=>setMergeTarget(null)}>Cancelar</button><button className="btn-confirm" disabled={isLoading} onClick={confirmMerge}>Conservar imagen seleccionada</button></>}>
                <p>Compara las imágenes antes de unificarlas. La primera quedará archivada; la seleccionada será la imagen del catálogo. No se borrarán los archivos antiguos para no romper el historial.</p>
                <div className="chron-panel-merge-preview"><div><img src={imageSrc(mergeTarget.source)} alt=""/><strong>{mergeTarget.source.name}</strong><small>Archivar · {categoryLabels[mergeTarget.source.origin]}</small></div><div>{images.find(i=>i.path===mergeTarget.destination)&&<img src={imageSrc(images.find(i=>i.path===mergeTarget.destination))} alt=""/>}<strong>Conservar</strong><select value={mergeTarget.destination} onChange={e=>setMergeTarget(t=>({...t,destination:e.target.value}))}>{mergeTarget.source.duplicates.map(path=><option key={path} value={path}>{path.replace('/img/','')}</option>)}</select></div></div>
                {mergeError&&<p role="alert" className="chronicles-modal-error">{mergeError}</p>}
            </ChroniclesModal>}

            {/* MODAL EDITAR */}
            {isEditModalOpen && (
                <ChroniclesModal title="Editar Imagen" onClose={() => setIsEditModalOpen(false)} size="normal" busy={isLoading} onSubmit={handleEditSubmit}
                    footer={<>
<button disabled={isLoading} type="button" className="btn-cancel" onClick={() => setIsEditModalOpen(false)}>Cancelar</button>
                                <button type="submit" className="btn-confirm" disabled={isLoading}>
                                    {isLoading ? 'Guardando...' : 'Guardar Cambios'}
                                </button>
                    </>}>
{message && <p className="chronicles-modal-error" role="alert">{message}</p>}
<div className="form-group">
                                <label htmlFor="admin-images-old-name">Nombre actual</label>
                                <input id="admin-images-old-name" type="text" className="form-control bg-dark text-white border-secondary" value={editTarget?.name||''} disabled />
                            </div>
                            <div className="form-group mt-3">
                                <label htmlFor="admin-images-edit-name">Nuevo Nombre (sin extensión)</label>
                                <input id="admin-images-edit-name" type="text" className="form-control bg-dark text-white border-secondary" value={editName} onChange={(e) => setEditName(e.target.value)} required />
                                <small style={{color: '#a0aec0', display:'block', marginTop: '5px'}}>El sistema añadirá el .webp automáticamente.</small>
                            </div>
                            <div className="form-group mt-3">
                                <label htmlFor="admin-images-edit-file">Reemplazar Archivo (Opcional)</label>
                                <input id="admin-images-edit-file" type="file" className="chronicles-file-input" accept="image/*" onChange={(e) => setEditFile(e.target.files[0])} />
                                {editFile && <small className="selected-image-filename">{editFile.name}</small>}
                                <small style={{color: '#a0aec0', display:'block', marginTop: '5px'}}>Si no seleccionas nada, solo se cambiará el nombre.</small>
                            </div>
                </ChroniclesModal>
            )}

            {/* MODAL AGREGAR */}
            {isAddModalOpen && (
                <ChroniclesModal title="Agregar Imagen" onClose={() => setIsAddModalOpen(false)} size="normal" busy={isLoading} onSubmit={handleAddSubmit}
                    footer={<>
<button disabled={isLoading} type="button" className="btn-cancel" onClick={() => setIsAddModalOpen(false)}>Cancelar</button>
                                <button type="submit" className="btn-confirm" disabled={isLoading}>{isLoading ? 'Subiendo...' : 'Subir'}</button>
                    </>}>
{message && <p className="chronicles-modal-error" role="alert">{message}</p>}
<div className="form-group">
                                <label htmlFor="admin-images-add-category">Categoría de destino</label>
                                <select id="admin-images-add-category" className="form-select bg-dark text-white border-secondary" value={addCategory} onChange={(e) => setAddCategory(e.target.value)}>
                                    {Object.entries(categoryLabels).map(([v,label])=><option key={v} value={v}>{label}</option>)}
                                </select>
                            </div>
                            <div className="form-group mt-3">
                                <label htmlFor="admin-images-add-name">Nombre de la imagen (sin extensión)</label>
                                <input id="admin-images-add-name" type="text" className="form-control bg-dark text-white border-secondary" placeholder="Ej: pokeball" value={customName} onChange={(e) => setCustomName(e.target.value)} />
                            </div>
                            <div className="form-group mt-3">
                                <label htmlFor="admin-images-add-file">Seleccionar Archivo</label>
                                <input id="admin-images-add-file" type="file" className="chronicles-file-input" accept="image/*" onChange={(e) => setAddFile(e.target.files[0])} required />
                                {addFile && <small className="selected-image-filename">{addFile.name}</small>}
                            </div>
                </ChroniclesModal>
            )}

            {/* MODAL CONVERTIR */}
            {convertTarget && (
                <ChroniclesModal title="Convertir a WebP" onClose={() => { setConvertTarget(null); setConvertError(''); }} size="small" busy={isLoading}
                    footer={<>
<button disabled={isLoading} className="btn-cancel" onClick={() => { setConvertTarget(null); setConvertError(''); }}><FaTimes /> Cancelar</button>
                            <button className="btn-confirm" onClick={confirmConvert} disabled={isLoading}><FaCheck /> Aceptar</button>
                    </>}>
<p className="mt-3">¿Quieres convertir <strong>{convertTarget.name}</strong> a formato WebP?</p>
                        {convertError && <p className="mt-2" style={{ color: '#f56565', fontSize: '0.9rem' }}>{convertError}</p>}
                </ChroniclesModal>
            )}

            {/* MODAL BORRAR */}
            {deleteTarget && (
                <ChroniclesModal title="Eliminar Imagen" onClose={() => setDeleteTarget(null)} size="small" busy={isLoading}
                    footer={<>
<button disabled={isLoading} className="btn-cancel" onClick={() => setDeleteTarget(null)}><FaTimes /> Cancelar</button>
                            <button className="btn-confirm-delete" onClick={confirmDelete} disabled={isLoading}><FaCheck /> Sí, borrar</button>
                    </>}>
<p className="mt-3">¿Seguro que quieres borrar <strong>{deleteTarget.name}</strong>?</p>
                        {message && <p className="chronicles-modal-error" role="alert">{message}</p>}
                </ChroniclesModal>
            )}
        </div>
    );
}