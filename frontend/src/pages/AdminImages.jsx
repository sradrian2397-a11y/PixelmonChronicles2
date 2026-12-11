import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { ENV } from '../utils/env.js';
import '../styles/AdminPages.scss'; 
import { FaEdit, FaTrash, FaUpload, FaMagic, FaCheck, FaTimes } from 'react-icons/fa';

export default function AdminImages() {
    const [category, setCategory] = useState('pokemon');
    const [images, setImages] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [message, setMessage] = useState('');

    // Modal Subir
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [addFile, setAddFile] = useState(null);
    const [addCategory, setAddCategory] = useState('pokemon');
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
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${ENV.REACT_APP_BACKEND_URL}/api/upload/${category}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setImages(res.data);
        } catch (error) {
            console.error("Error cargando imágenes:", error);
        }
    }, [category]);

    useEffect(() => { fetchImages(); }, [fetchImages]);

    // SUBIR
    const handleAddSubmit = async (e) => {
        e.preventDefault();
        if (!addFile) return;
        setIsLoading(true);
        const formData = new FormData();
        formData.append('image', addFile);
        formData.append('category', addCategory);
        if (customName) formData.append('customName', customName);

        try {
            const token = localStorage.getItem('token');
            await axios.post(`${ENV.REACT_APP_BACKEND_URL}/api/upload`, formData, {
                headers: { 'Content-Type': 'multipart/form-data', Authorization: `Bearer ${token}` }
            });
            setMessage('¡Imagen agregada!');
            setIsAddModalOpen(false);
            setAddFile(null);
            setCustomName('');
            if (addCategory === category) fetchImages();
        } catch (error) {
            setMessage(error.response?.data?.message || 'Error al subir');
        } finally {
            setIsLoading(false);
            setTimeout(() => setMessage(''), 3000); 
        }
    };

    // 🔥 ABRIR MODAL EDITAR
    const openEditModal = (filename) => {
        setEditTarget(filename);
        // Rellenamos el input quitando el .webp (o .png, etc.)
        setEditName(filename.split('.').slice(0, -1).join('.'));
        setEditFile(null);
        setIsEditModalOpen(true);
    };

    // 🔥 GUARDAR CAMBIOS DE EDICIÓN
    const handleEditSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        const formData = new FormData();
        formData.append('category', category);
        formData.append('customName', editName);
        
        // Si el usuario ha seleccionado una nueva imagen, la enviamos
        if (editFile) {
            formData.append('image', editFile);
        }

        try {
            const token = localStorage.getItem('token');
            await axios.put(`${ENV.REACT_APP_BACKEND_URL}/api/upload/replace/${category}/${editTarget}`, formData, {
                headers: { 'Content-Type': 'multipart/form-data', Authorization: `Bearer ${token}` }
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
            const token = localStorage.getItem('token');
            await axios.put(`${ENV.REACT_APP_BACKEND_URL}/api/upload/convert/${category}/${convertTarget}`, {}, {
                headers: { Authorization: `Bearer ${token}` }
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
        setIsLoading(true);
        try {
            const token = localStorage.getItem('token');
            await axios.delete(`${ENV.REACT_APP_BACKEND_URL}/api/upload/${category}/${deleteTarget}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setDeleteTarget(null);
            fetchImages();
        } catch (error) {
            alert("Error al eliminar la imagen");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="home-ct d-flex flex-column align-items-center mt-4">
            <div className="home-menu p-4 col-10 admin-streak-ct">
                <h2 className="admin-title">GESTOR DE IMÁGENES</h2>
                
                <div className="menu-row p-4 mb-4">
                    <div className="d-flex justify-content-between align-items-center flex-wrap gap-3">
                        <div className="d-flex align-items-center gap-3">
                            <label className="text-white m-0 fw-bold">Categoría:</label>
                            <select className="form-select bg-dark text-white border-secondary" value={category} onChange={(e) => setCategory(e.target.value)} style={{ width: '200px' }}>
                                <option value="pokemon">Pokémon</option>
                                <option value="minecraft">Minecraft</option>
                                <option value="ui">Interfaz / UI</option>
                            </select>
                        </div>
                        <button onClick={() => { setAddCategory(category); setIsAddModalOpen(true); }} className="btn-add m-0" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <FaUpload /> Agregar Imagen
                        </button>
                    </div>
                    {message && <div className="mt-3 text-center" style={{ color: message.includes('Error') ? '#f56565' : '#48bb78' }}>{message}</div>}
                </div>

                <div className="images-grid">
                    {images.length === 0 ? (
                        <div className="empty-state">No hay imágenes en esta categoría.</div>
                    ) : (
                        images.map((img, index) => (
                            <div key={index} className="image-card">
                                <img src={`/img/${category}/${img}`} alt={img} />
                                <div className="image-info">
                                    <span className="filename" title={img}>{img}</span>
                                    <div className="image-actions">
                                        <div className="row-buttons">
                                            <button className="btn-icon edit" onClick={() => openEditModal(img)}><FaEdit /> Editar</button>
                                            <button className="btn-icon delete" onClick={() => setDeleteTarget(img)}><FaTrash /> Borrar</button>
                                        </div>
                                        {!img.endsWith('.webp') && (
                                            <button className="btn-icon convert mt-2" onClick={() => setConvertTarget(img)}><FaMagic /> Convertir</button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* MODAL EDITAR */}
            {isEditModalOpen && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <h3>Editar Imagen</h3>
                        <form onSubmit={handleEditSubmit}>
                            <div className="form-group">
                                <label>Nombre actual</label>
                                <input type="text" className="form-control bg-dark text-white border-secondary" value={editTarget} disabled />
                            </div>
                            <div className="form-group mt-3">
                                <label>Nuevo Nombre (sin extensión)</label>
                                <input type="text" className="form-control bg-dark text-white border-secondary" value={editName} onChange={(e) => setEditName(e.target.value)} required />
                                <small style={{color: '#a0aec0', display:'block', marginTop: '5px'}}>El sistema añadirá el .webp automáticamente.</small>
                            </div>
                            <div className="form-group mt-3">
                                <label>Reemplazar Archivo (Opcional)</label>
                                <input type="file" className="form-control bg-dark text-white border-secondary" accept="image/*" onChange={(e) => setEditFile(e.target.files[0])} />
                                <small style={{color: '#a0aec0', display:'block', marginTop: '5px'}}>Si no seleccionas nada, solo se cambiará el nombre.</small>
                            </div>
                            <div className="modal-actions mt-4">
                                <button type="button" className="btn-cancel" onClick={() => setIsEditModalOpen(false)}>Cancelar</button>
                                <button type="submit" className="btn-confirm" disabled={isLoading}>
                                    {isLoading ? 'Guardando...' : 'Guardar Cambios'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL AGREGAR */}
            {isAddModalOpen && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <h3>Agregar Imagen</h3>
                        <form onSubmit={handleAddSubmit}>
                            <div className="form-group">
                                <label>Categoría de destino</label>
                                <select className="form-select bg-dark text-white border-secondary" value={addCategory} onChange={(e) => setAddCategory(e.target.value)}>
                                    <option value="pokemon">Pokémon</option>
                                    <option value="minecraft">Minecraft</option>
                                    <option value="ui">Interfaz / UI</option>
                                </select>
                            </div>
                            <div className="form-group mt-3">
                                <label>Nombre de la imagen (sin extensión)</label>
                                <input type="text" className="form-control bg-dark text-white border-secondary" placeholder="Ej: pokeball" value={customName} onChange={(e) => setCustomName(e.target.value)} />
                            </div>
                            <div className="form-group mt-3">
                                <label>Seleccionar Archivo</label>
                                <input type="file" className="form-control bg-dark text-white border-secondary" accept="image/*" onChange={(e) => setAddFile(e.target.files[0])} required />
                            </div>
                            <div className="modal-actions">
                                <button type="button" className="btn-cancel" onClick={() => setIsAddModalOpen(false)}>Cancelar</button>
                                <button type="submit" className="btn-confirm" disabled={isLoading}>{isLoading ? 'Subiendo...' : 'Subir'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL CONVERTIR */}
            {convertTarget && (
                <div className="modal-overlay">
                    <div className="modal-content text-center">
                        <h3 style={{ color: '#4299e1' }}>Convertir a WebP</h3>
                        <p className="mt-3">¿Quieres convertir <strong>{convertTarget}</strong> a formato WebP?</p>
                        {convertError && <p className="mt-2" style={{ color: '#f56565', fontSize: '0.9rem' }}>{convertError}</p>}
                        <div className="modal-actions justify-content-center">
                            <button className="btn-cancel" onClick={() => { setConvertTarget(null); setConvertError(''); }}><FaTimes /> Cancelar</button>
                            <button className="btn-confirm" style={{backgroundColor: '#4299e1'}} onClick={confirmConvert} disabled={isLoading}><FaCheck /> Aceptar</button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL BORRAR */}
            {deleteTarget && (
                <div className="modal-overlay">
                    <div className="modal-content text-center">
                        <h3 style={{ color: '#f56565' }}>Eliminar Imagen</h3>
                        <p className="mt-3">¿Seguro que quieres borrar <strong>{deleteTarget}</strong>?</p>
                        <div className="modal-actions justify-content-center">
                            <button className="btn-cancel" onClick={() => setDeleteTarget(null)}><FaTimes /> Cancelar</button>
                            <button className="btn-confirm-delete" onClick={confirmDelete} disabled={isLoading}><FaCheck /> Sí, borrar</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}