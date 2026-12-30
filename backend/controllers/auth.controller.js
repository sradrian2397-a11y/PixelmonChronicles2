import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { credentialTag } from '../services/sessionCredentials.js';
import {passwordBytesOk,checkLoginPassword,upgradeLegacyPassword} from '../services/passwordPolicy.js';
import {createWebSession,revokeWebSession} from '../services/webSessions.js';
import {cookieOptions} from '../middlewares/security.middleware.js';
import { pool } from '../config/db.js';
import { checkAndUpdateStreak } from '../utils/streakHelper.js';

export const login = async (req, res) => {
    const { usuario, password } = req.body || {};

    if (!usuario || !password) {
        return res.status(400).json({ message: 'Usuario y contraseña son requeridos.' });
    }

    if (typeof usuario !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ message: 'Datos no válidos.' });
    }

    if (usuario.length > 100 || !passwordBytesOk(password)) {
        return res.status(400).json({ message: 'Datos no válidos.' });
    }

    try {
        const [rows] = await pool.query(
            'SELECT id, username, passwd, rol, minecraftuser, minecraftuuid, discordid FROM users WHERE username = ?',
            [usuario]
        );

        const user = rows.length===1?rows[0]:null;
        const checked=await checkLoginPassword(bcrypt,password,user?.passwd);
        if(!user||!checked.valid)return res.status(401).json({message:'Usuario o contraseña incorrectos.'});
        let dbPassword=String(user.passwd);
        if(checked.legacy){
            dbPassword=await upgradeLegacyPassword(pool,bcrypt,user,password);
            if(!dbPassword)return res.status(401).json({message:'Inicia sesión de nuevo.'});
        }

        await checkAndUpdateStreak(user.id);

        if (!process.env.JWT_SECRET) {
            console.error('❌ JWT_SECRET no está definido en el .env');
            return res.status(500).json({ message: 'Configuración del servidor incompleta' });
        }

        const {jti,seconds}=await createWebSession(pool,user.id,user.rol);
        const token = jwt.sign(
            {id:user.id,username:user.username,rol:user.rol,jti,
             credential:credentialTag(process.env.JWT_SECRET,user.id,dbPassword)},
            process.env.JWT_SECRET,
            {algorithm:'HS256',expiresIn:seconds}
        );
        res.cookie('pixelmon_token',token,{...cookieOptions(),maxAge:seconds*1000});

        // Ya no devolvemos el token en el cuerpo
        res.json({
            message: 'Login exitoso',
            user: {
                id: user.id,
                username: user.username,
                rol: user.rol,
                discordid: user.discordid,
                minecraftuser: user.minecraftuser,
                minecraftuuid: user.minecraftuuid
            }
        });

    } catch (error) {
        console.error('web-login-failed',error.code||error.name);
        res.status(500).json({ message: 'Error de conexión con el servidor.' });
    }
};

export const logout = async (req, res) => {
    let decoded;
    try{if(req.cookies?.pixelmon_token)decoded=jwt.verify(req.cookies.pixelmon_token,process.env.JWT_SECRET,{algorithms:['HS256']});}catch{}
    try{if(decoded)await revokeWebSession(pool,decoded.id,decoded.jti);}
    catch{console.warn('web-session-revocation-failed');return res.status(503).json({message:'No se pudo cerrar la sesión. Reintenta.'});}
    res.clearCookie('pixelmon_token',cookieOptions());
    res.json({message:'Sesión cerrada'});
};

export const me = async (req, res) => {
    try {
        const [rows] = await pool.query(
            'SELECT id, username, rol, minecraftuser, minecraftuuid, discordid FROM users WHERE id = ?',
            [req.user.id]
        );

        if (rows.length === 0) {
            return res.status(404).json({ message: 'Usuario no encontrado' });
        }

        res.json({ user: rows[0] });
    } catch (error) {
        console.error('web-profile-failed',error.code||error.name);
        res.status(500).json({ message: 'Error interno del servidor' });
    }
};
