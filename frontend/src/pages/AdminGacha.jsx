import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { ENV } from '../utils/env.js';
import '../styles/AdminPages.scss'; 
import { FaImage } from 'react-icons/fa';

export default function AdminGacha() {
    const [items, setItems] = useState([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalMode, setModalMode] = useState('add');
    const [deleteTarget, setDeleteTarget] = useState(null);
    
    const [formData, setFormData] = useState({ 
        id: null, name: '', rareza: 'Comun', peso: 10, imagen: '', comando_mc: '' 
    });

    // 🔥 NUEVOS ESTADOS PARA EL SELECTOR DE IMÁGENES
    const [imageCategory, setImageCategory] = useState('pokemon');
    const [availableImages, setAvailableImages] = useState([]);

    const fetchItems = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${ENV.REACT_APP_BACKEND_URL}/api/gacha/manage`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setItems(res.data);
        } catch (error) {
            console.error(error);
        }
    };

    useEffect(() => {
        fetchItems();
    }, []);

    // 🔥 CARGAR IMÁGENES CUANDO SE ABRE EL MODAL O CAMBIA LA CATEGORÍA
    useEffect(() => {
        const fetchImages = async () => {
            if (!isModalOpen) return;
            try {
                const token = localStorage.getItem('token');
                const res = await axios.get(`${ENV.REACT_APP_BACKEND_URL}/api/upload/${imageCategory}`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                setAvailableImages(res.data);
            } catch (error) {
                console.error("Error cargando imágenes:", error);
            }
        };
        fetchImages();
    }, [imageCategory, isModalOpen]);

    const openAddModal = () => {
        setModalMode('add');
        setFormData({ id: null, name: '', rareza: 'Comun', peso: 10, imagen: '', comando_mc: '' });
        setImageCategory('pokemon'); // Resetear a pokemon por defecto
        setIsModalOpen(true);
    };

    const openEditModal = (item) => {
        setModalMode('edit');
        setFormData(item);
        // Si la imagen actual tiene una ruta (ej: pokemon/ball.png), la limpiamos
        // Nota: Asumimos que las del gacha son de pokemon por defecto, pero el usuario puede cambiarla
        setImageCategory('pokemon'); 
        setIsModalOpen(true);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        try {
            const token = localStorage.getItem('token');
            await axios.post(`${ENV.REACT_APP_BACKEND_URL}/api/gacha/manage`, formData, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setIsModalOpen(false);
            fetchItems();
        } catch (error) {
            alert(error.response?.data?.message || 'Error al guardar');
        }
    };

    const confirmDelete = async () => {
        try {
            const token = localStorage.getItem('token');
            await axios.delete(`${ENV.REACT_APP_BACKEND_URL}/api/gacha/manage/${deleteTarget}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setDeleteTarget(null);
            fetchItems();
        } catch (error) {
            alert('Error al eliminar');
        }
    };

    return (
        <div className="home-ct d-flex flex-column align-items-center mt-4">
            <div className="home-menu p-4 col-10 admin-streak-ct">
                <h2 className="admin-title">CATÁLOGO DE GACHAPÓN</h2>
                <p style={{ color: '#a0aec0', textAlign: 'center', marginBottom: '20px' }}>
                    Los ítems se asignan automáticamente a las Keys según su rareza.
                </p>
                
                <button className="btn-add" onClick={openAddModal}>
                    + Añadir Nuevo Ítem
                </button>

                <div className="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>ID</th>
                                <th>Nombre</th>
                                <th>Rareza</th>
                                <th>Peso (%)</th>
                                <th>Imagen</th>
                                <th>Comando</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((item) => (
                                <tr key={item.id}>
                                    <td>{item.id}</td>
                                    <td>{item.name}</td>
                                    <td>{item.rareza}</td>
                                    <td>{item.peso}</td>
                                    <td>{item.imagen}</td>
                                    <td style={{ fontSize: '0.8rem', color: '#a78bfa' }}><code>{item.comando_mc}</code></td>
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
            </div>

            {/* MODAL DE AÑADIR / EDITAR (REDISEÑADO) */}
            {isModalOpen && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: '800px' }}>
                        <h3>{modalMode === 'add' ? 'Añadir Ítem al Catálogo' : `Editar Ítem: ${formData.name}`}</h3>
                        
                        <form onSubmit={handleSave}>
                            <div className="row"> {/* Usamos el Grid de Bootstrap */}
                                
                                {/* Fila 1: Nombre y Rareza */}
                                <div className="col-md-6 form-group">
                                    <label>Nombre del Ítem</label>
                                    <input type="text" className="form-control bg-dark text-white border-secondary" value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} required />
                                </div>

                                <div className="col-md-6 form-group">
                                    <label>Rareza</label>
                                    <select className="form-select bg-dark text-white border-secondary" value={formData.rareza} onChange={(e) => setFormData({...formData, rareza: e.target.value})}>
                                        <option value="Comun">Común (Gris)</option>
                                        <option value="Poco Comun">Poco Común (Verde)</option>
                                        <option value="Rara">Rara (Azul)</option>
                                        <option value="Muy Rara">Muy Rara (Morada)</option>
                                        <option value="Mitica">Mítica (Naranja)</option>
                                    </select>
                                </div>

                                {/* Fila 2: Peso y Selector de Carpeta */}
                                <div className="col-md-6 form-group mt-3">
                                    <label>Peso Interno (Probabilidad)</label>
                                    <input type="number" className="form-control bg-dark text-white border-secondary" value={formData.peso} onChange={(e) => setFormData({...formData, peso: e.target.value})} required />
                                </div>

                                <div className="col-md-6 form-group mt-3">
                                    <label>Categoría de Imagen</label>
                                    <select className="form-select bg-dark text-white border-secondary" value={imageCategory} onChange={(e) => { setImageCategory(e.target.value); setFormData({...formData, imagen: ''}); }}>
                                        <option value="pokemon">Pokémon</option>
                                        <option value="minecraft">Minecraft</option>
                                        <option value="ui">Interfaz / UI</option>
                                    </select>
                                </div>

                                {/* Fila 3: Selector de Imagen y Vista Previa */}
                                <div className="col-md-8 form-group mt-3">
                                    <label>Seleccionar Imagen</label>
                                    <select className="form-select bg-dark text-white border-secondary" value={formData.imagen} onChange={(e) => setFormData({...formData, imagen: e.target.value})} required>
                                        <option value="">-- Elige una imagen --</option>
                                        {availableImages.map(img => (
                                            <option key={img} value={img}>{img}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="col-md-4 form-group mt-3 d-flex align-items-center justify-content-center">
                                    {/* 🔥 VISTA PREVIA */}
                                    {formData.imagen ? (
                                        <img 
                                            src={`/img/${imageCategory}/${formData.imagen}`} 
                                            alt="Preview" 
                                            style={{ height: '60px', objectFit: 'contain', border: '1px solid #6d28d9', borderRadius: '8px', padding: '5px', background: '#111' }} 
                                        />
                                    ) : (
                                        <span style={{ color: '#4b5563', fontSize: '0.8rem' }}><FaImage /> Sin imagen</span>
                                    )}
                                </div>

                                {/* Fila 4: Comando */}
                                <div className="col-12 form-group mt-3">
                                    <label>Comando de Minecraft (usa %player% para el nombre)</label>
                                    <input type="text" className="form-control bg-dark text-white border-secondary" value={formData.comando_mc} onChange={(e) => setFormData({...formData, comando_mc: e.target.value})} placeholder="Ej: /give %player% pixelmon:poke_ball 5" required />
                                </div>

                                {/* Botones */}
                                <div className="col-12 modal-actions mt-4">
                                    <button type="button" className="btn-cancel" onClick={() => setIsModalOpen(false)}>Cancelar</button>
                                    <button type="submit" className="btn-confirm">Guardar Ítem</button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL DE ELIMINAR (Se mantiene igual) */}
            {deleteTarget !== null && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <h3 style={{ color: '#f56565 !important' }}>¿Eliminar Ítem del Catálogo?</h3>
                        <p>¿Estás seguro de que quieres borrar este ítem? Dejará de salir en todas las Keys automáticamente.</p>
                        <div className="modal-actions">
                            <button className="btn-cancel" onClick={() => setDeleteTarget(null)}>Cancelar</button>
                            <button className="btn-confirm-delete" onClick={confirmDelete}>Sí, eliminar</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}