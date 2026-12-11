import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { pool } from '../config/db.js';
import { checkAndUpdateStreak } from '../utils/streakHelper.js';

export const login = async (req, res) => {
    const { usuario, password } = req.body;

    if (!usuario || !password) {
        return res.status(400).json({ message: 'Usuario y contraseña son requeridos.' });
    }

    if (typeof usuario !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ message: 'Datos no válidos.' });
    }

    if (usuario.length > 100 || password.length > 200) {
        return res.status(400).json({ message: 'Datos no válidos.' });
    }

    try {
        const [rows] = await pool.query(
            'SELECT id, username, passwd, rol, minecraftuser, minecraftuuid, discordid FROM users WHERE username = ?',
            [usuario]
        );

        if (rows.length === 0) {
            return res.status(401).json({ message: 'Usuario o contraseña incorrectos.' });
        }

        const user = rows[0];
        let dbPassword = user.passwd.toString();
        let isValid = false;

        if (dbPassword.startsWith('$2y$') || dbPassword.startsWith('$2a$') || dbPassword.startsWith('$2b$')) {
            let bcryptHash = dbPassword;
            if (dbPassword.startsWith('$2y$')) bcryptHash = dbPassword.replace('$2y$', '$2a$');
            isValid = await bcrypt.compare(password, bcryptHash);
        } else if (dbPassword.length === 64) {
            const sha256Hash = crypto.createHash('sha256').update(password).digest('hex');
            isValid = (sha256Hash === dbPassword);
        }

        if (!isValid) {
            return res.status(401).json({ message: 'Usuario o contraseña incorrectos.' });
        }

        await checkAndUpdateStreak(user.id);

        if (!process.env.JWT_SECRET) {
            console.error('❌ JWT_SECRET no está definido en el .env');
            return res.status(500).json({ message: 'Configuración del servidor incompleta' });
        }

        const token = jwt.sign(
            {
                id: user.id,
                username: user.username,
                rol: user.rol,
                discordid: user.discordid,
                minecraftuser: user.minecraftuser
            },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );

        // El token va en una cookie httpOnly: el JavaScript no puede leerla
        res.cookie('pixelmon_token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/',
            maxAge: 24 * 60 * 60 * 1000
        });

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
        console.error("🔥 Error en login:", error);
        res.status(500).json({ message: 'Error de conexión con el servidor.' });
    }
};

export const logout = (req, res) => {
    res.clearCookie('pixelmon_token', { path: '/' });
    res.json({ message: 'Sesión cerrada' });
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
        console.error('Error en /me:', error);
        res.status(500).json({ message: 'Error interno del servidor' });
    }
};
