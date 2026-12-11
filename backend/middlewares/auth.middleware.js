import jwt from 'jsonwebtoken';

export const verifyToken = (req, res, next) => {
    const secret = process.env.JWT_SECRET;

    if (!secret) {
        console.error('❌ JWT_SECRET no está definido en el .env');
        return res.status(500).json({ message: 'Configuración del servidor incompleta' });
    }

    // El token viaja en la cookie httpOnly, no en el header
    const token = req.cookies['pixelmon_token'];

    if (!token) {
        return res.status(401).json({ message: 'No hay sesión activa' });
    }

    try {
        const decoded = jwt.verify(token, secret);
        req.user = decoded;
        next();
    } catch (error) {
        return res.status(401).json({ message: 'Sesión inválida o expirada' });
    }
};

export const verifyAdmin = (req, res, next) => {
    if (req.user && req.user.rol === 'administrador') {
        next();
    } else {
        return res.status(403).json({ message: 'Acceso denegado. Se requieren permisos de administrador.' });
    }
};
