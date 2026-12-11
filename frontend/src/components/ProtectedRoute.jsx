import { Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import axios from 'axios';
import { ENV } from '../utils/env.js';

export default function ProtectedRoute({ children }) {
    const [status, setStatus] = useState('checking');

    useEffect(() => {
        // La cookie httpOnly viaja sola; el backend valida la sesión
        axios.get(`${ENV.REACT_APP_BACKEND_URL}/api/auth/me`, { withCredentials: true })
            .then(() => setStatus('ok'))
            .catch(() => setStatus('denied'));
    }, []);

    if (status === 'checking') {
        return <div className="App layout-ct"><p>Cargando...</p></div>;
    }

    if (status === 'denied') {
        return <Navigate to="/login" replace />;
    }

    return children;
}
