import jwt from 'jsonwebtoken';
import {pool} from '../config/db.js';
import { sessionMatches } from '../services/sessionCredentials.js';
import {sessionHash,sessionLookupSql} from '../services/webSessions.js';

export const verifyToken = async (req, res, next) => {
    const secret = process.env.JWT_SECRET;

    if (!secret) {
        console.error('❌ JWT_SECRET no está definido en el .env');
        return res.status(500).json({ message: 'Configuración del servidor incompleta' });
    }

    // El token viaja en la cookie httpOnly, no en el header
    const token = req.cookies?.pixelmon_token;

    if (!token) {
        return res.status(401).json({ message: 'No hay sesión activa' });
    }

    let decoded;
    try { decoded = jwt.verify(token, secret, {algorithms:['HS256']}); }
    catch { return res.status(401).json({ message: 'Sesión inválida o expirada' }); }
    if (!decoded || !/^[1-9]\d{0,19}$/.test(String(decoded.id)) || typeof decoded.credential!=='string' || !sessionHash(decoded.jti)) {
        return res.status(401).json({message:'Inicia sesión de nuevo.'});
    }
    try {
        const [rows]=await pool.execute(sessionLookupSql,[decoded.id,sessionHash(decoded.jti),String(decoded.id)]);
        if(rows.length!==1||!sessionMatches(secret,decoded,rows[0]))return res.status(401).json({message:'La sesión ha cambiado. Inicia sesión de nuevo.'});
        // Refresh identity from the database, never forward password hashes or credential tags.
        const {id,username,rol,discordid,minecraftuser}=rows[0];
        req.user={id,username,rol,discordid,minecraftuser};
        next();
    } catch {return res.status(503).json({message:'No se pudo comprobar la sesión.'});}
};

export const verifyAdmin = async (req, res, next) => {
    if (req.user?.rol !== 'administrador') return res.status(403).json({message:'Acceso denegado. Se requieren permisos de administrador.'});
    try {
        const [rows]=await pool.execute('SELECT username,rol FROM users WHERE id=?',[req.user.id]);
        if(rows.length!==1||rows[0].rol!=='administrador'||rows[0].username!==req.user.username)return res.status(403).json({message:'Permisos cambiados. Inicia sesión de nuevo.'});
        next();
    } catch {return res.status(500).json({message:'No se pudieron comprobar los permisos.'});}
};
