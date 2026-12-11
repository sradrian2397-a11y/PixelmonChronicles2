import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { ENV } from '../utils/env.js';
import '../styles/AdminPages.scss'; 

export default function AdminUsers() {
    const [users, setUsers] = useState([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);
    
    const [formData, setFormData] = useState({
        id: null, username: '', rol: 'usuario', pokedolares: 0, pokecoins: 0,
        Key1: 0, Key2: 0, Key3: 0, Key4: 0
    });

    const fetchUsers = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${ENV.REACT_APP_BACKEND_URL}/api/admin/users`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setUsers(res.data);
        } catch (error) {
            console.error(error);
        }
    };

    useEffect(() => {
        fetchUsers();
    }, []);

    const openEditModal = (user) => {
        setFormData(user);
        setIsModalOpen(true);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        try {
            const token = localStorage.getItem('token');
            await axios.post(`${ENV.REACT_APP_BACKEND_URL}/api/admin/users/update`, formData, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setIsModalOpen(false);
            fetchUsers();
        } catch (error) {
            alert(error.response?.data?.message || 'Error al guardar');
        }
    };

    const confirmDelete = async () => {
        try {
            const token = localStorage.getItem('token');
            await axios.delete(`${ENV.REACT_APP_BACKEND_URL}/api/admin/users/${deleteTarget.id}/${deleteTarget.username}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setDeleteTarget(null);
            fetchUsers();
        } catch (error) {
            alert('Error al eliminar');
        }
    };

    return (
        <div className="home-ct d-flex flex-column align-items-center mt-4">
            <div className="home-menu p-4 col-10 admin-streak-ct">
                <h2 className="admin-title">ADMINISTRACIÓN DE USUARIOS</h2>
                <p style={{ color: '#a0aec0', textAlign: 'center', marginBottom: '20px' }}>
                    Gestiona los roles, monedas y llaves de los entrenadores.
                </p>

                <div className="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Usuario</th>
                                <th>Rol</th>
                                <th>PokéDólares</th>
                                <th>PokéCoins</th>
                                <th>PokeBall</th>
                                <th>Super Ball</th>
                                <th>Ultra Ball</th>
                                <th>Master Ball</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {users.map((u) => (
                                <tr key={u.id}>
                                    <td><strong>{u.username}</strong></td>
                                    <td>{u.rol}</td>
                                    <td>{Number(u.pokedolares || 0).toLocaleString('es-ES')}</td>
                                    <td>{Number(u.pokecoins || 0).toLocaleString('es-ES')}</td>
                                    <td>{Number(u.Key1 || 0).toLocaleString('es-ES')}</td>
                                    <td>{Number(u.Key2 || 0).toLocaleString('es-ES')}</td>
                                    <td>{Number(u.Key3 || 0).toLocaleString('es-ES')}</td>
                                    <td>{Number(u.Key4 || 0).toLocaleString('es-ES')}</td>
                                    <td>
                                        <div className="actions">
                                            <button className="btn-edit" onClick={() => openEditModal(u)}>Editar</button>
                                            <button className="btn-delete" onClick={() => setDeleteTarget(u)}>Eliminar</button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* MODAL DE EDICIÓN */}
            {isModalOpen && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: '800px' }}>
                        <h3>Editar Usuario: {formData.username}</h3>
                        <form onSubmit={handleSave} className="row">
                            
                            <div className="col-md-6 form-group">
                                <label>Usuario (No editable)</label>
                                <input type="text" value={formData.username} readOnly style={{ opacity: 0.6, cursor: 'not-allowed' }} />
                            </div>

                            <div className="col-md-6 form-group">
                                <label>Rol</label>
                                <select className="form-select bg-dark text-white border-secondary" value={formData.rol} onChange={(e) => setFormData({...formData, rol: e.target.value})}>
                                    <option value="usuario">Usuario</option>
                                    <option value="administrador">Administrador</option>
                                </select>
                            </div>

                            <div className="col-md-6 form-group">
                                <label>PokéDólares</label>
                                <input type="number" value={formData.pokedolares} onChange={(e) => setFormData({...formData, pokedolares: e.target.value})} />
                            </div>

                            <div className="col-md-6 form-group">
                                <label>PokéCoins</label>
                                <input type="number" value={formData.pokecoins} onChange={(e) => setFormData({...formData, pokecoins: e.target.value})} />
                            </div>

                            <div className="col-md-3 form-group">
                                <label>Llave PokeBall</label>
                                <input type="number" value={formData.Key1} onChange={(e) => setFormData({...formData, Key1: e.target.value})} />
                            </div>
                            <div className="col-md-3 form-group">
                                <label>Llave Super Ball</label>
                                <input type="number" value={formData.Key2} onChange={(e) => setFormData({...formData, Key2: e.target.value})} />
                            </div>
                            <div className="col-md-3 form-group">
                                <label>Llave Ultra Ball</label>
                                <input type="number" value={formData.Key3} onChange={(e) => setFormData({...formData, Key3: e.target.value})} />
                            </div>
                            <div className="col-md-3 form-group">
                                <label>Llave Master Ball</label>
                                <input type="number" value={formData.Key4} onChange={(e) => setFormData({...formData, Key4: e.target.value})} />
                            </div>

                            <div className="col-12 modal-actions">
                                <button type="button" className="btn-cancel" onClick={() => setIsModalOpen(false)}>Cancelar</button>
                                <button type="submit" className="btn-confirm">Guardar Cambios</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL DE ELIMINAR */}
            {deleteTarget !== null && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <h3 style={{ color: '#f56565 !important' }}>¿Eliminar Usuario?</h3>
                        <p>¿Estás seguro de que quieres borrar a <strong>{deleteTarget.username}</strong>? Esta acción borrará también todas sus monedas y llaves.</p>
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