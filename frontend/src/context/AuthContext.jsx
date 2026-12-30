import React, { createContext, useState, useContext, useEffect } from 'react';
import axios from 'axios';
import { ENV } from '../utils/env.js';

const AuthContext = createContext();

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth debe usarse dentro de AuthProvider');
    }
    return context;
};

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [isAuthenticated, setIsAuthenticated] = useState(false);

    // Al arrancar, preguntamos al backend si hay sesión válida
    useEffect(() => {
        axios.get(`${ENV.REACT_APP_BACKEND_URL}/api/auth/me`, { withCredentials: true })
            .then((response) => {
                setUser(response.data.user);
                setIsAuthenticated(true);
                localStorage.setItem('user', JSON.stringify({id:response.data.user.id,username:response.data.user.username,rol:response.data.user.rol}));
            })
            .catch(() => {
                setUser(null);
                setIsAuthenticated(false);
                localStorage.removeItem('user');
            })
            .finally(() => setLoading(false));
    }, []);

    const login = (userData) => {
        setUser(userData);
        setIsAuthenticated(true);
        localStorage.setItem('user', JSON.stringify({id:userData.id,username:userData.username,rol:userData.rol}));
    };

    const logout = async () => {
        try {
            await axios.post(`${ENV.REACT_APP_BACKEND_URL}/api/auth/logout`, {}, { withCredentials: true });
        } catch (e) {
            window.alert('No se pudo cerrar la sesión en el servidor. Inténtalo de nuevo.');
            return;
        }
        setUser(null);
        setIsAuthenticated(false);
        localStorage.removeItem('user');
        window.location.href = '/login';
    };

    const hasRole = (role) => {
        return user?.rol === role;
    };

    const value = {
        user,
        loading,
        isAuthenticated,
        login,
        logout,
        hasRole
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};
