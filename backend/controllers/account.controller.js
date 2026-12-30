import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { pool } from '../config/db.js';
import { readVisitProgress } from '../services/streak.service.js';
import {cookieOptions} from '../middlewares/security.middleware.js';

const MIN_PASSWORD_LENGTH = 15;
const MAX_PASSWORD_BYTES = 72;

// Mantiene la compatibilidad con los formatos de contraseña usados por el login.
const matchesPassword = async (password, storedPassword) => {
    if (storedPassword == null) return false;
    const hash = String(storedPassword);
    if (/^\$2[aby]\$/.test(hash)) {
        const compatibleHash = hash.replace(/^\$2y\$/, '$2a$');
        return bcrypt.compare(password, compatibleHash);
    }
    if (/^[0-9a-f]{64}$/.test(hash)) {
        const candidate = crypto.createHash('sha256').update(password).digest('hex');
        return crypto.timingSafeEqual(Buffer.from(candidate, 'hex'), Buffer.from(hash, 'hex'));
    }
    return false;
};

export const getAccount = async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
        const [rows] = await pool.query(
            `SELECT u.id, u.username, u.rol, u.minecraftuser, u.minecraftuuid,
                    u.discordid,
                    (SELECT COUNT(*) FROM users other_user
                     WHERE other_user.discordid = u.discordid) AS discord_matches
             FROM users u WHERE u.id = ?`,
            [req.user.id]
        );
        if (!rows.length) {
            return res.status(404).json({ message: 'Usuario no encontrado.' });
        }

        const { discord_matches, ...user } = rows[0];
        const streak = await readVisitProgress(req.user.id);
        user.current_streak = Number(streak.days_count);
        user.last_login_date = streak.last_visit;
        let wallet = null;
        let walletStatus = 'unlinked';

        if (user.discordid && String(user.discordid).trim()) {
            if (Number(discord_matches) !== 1) {
                walletStatus = 'ambiguous';
            } else {
                // Se consulta por el Discord ID de la BBDD, no por datos del cliente.
                // CAST evita perder precisión con los BIGINT de las monedas.
                const [walletRows] = await pool.query(
                    `SELECT CAST(pokedolares AS CHAR) AS pokedolares,
                            CAST(pokecoins AS CHAR) AS pokecoins,
                            Key1, Key2, Key3, Key4, CAST(COALESCE(t.quantity,0) AS CHAR) AS Key5, CAST(COALESCE(w.quantity,0) AS CHAR) AS Key6
                     FROM coins c LEFT JOIN chronicles_shiny_tickets t ON BINARY t.discord_id=BINARY c.id LEFT JOIN chronicles_weekly_tickets w ON BINARY w.discord_id=BINARY c.id WHERE c.id = ? LIMIT 2`,
                    [user.discordid]
                );
                if (walletRows.length === 1) {
                    wallet = walletRows[0];
                    walletStatus = 'available';
                } else {
                    walletStatus = walletRows.length > 1 ? 'ambiguous' : 'missing';
                }
            }
        }

        return res.json({ user, wallet, walletStatus });
    } catch (error) {
        console.error('Error al consultar Mi cuenta:', error.code || error.name);
        return res.status(500).json({ message: 'No se pudieron cargar los datos de la cuenta.' });
    }
};

export const changePassword = async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { currentPassword, newPassword, confirmPassword } = req.body || {};

    if ([currentPassword, newPassword, confirmPassword].some(value => typeof value !== 'string')) {
        return res.status(400).json({ message: 'Completa todos los campos de contraseña.' });
    }
    if (!currentPassword || currentPassword.length > 200) {
        return res.status(400).json({ message: 'Contraseña actual no válida.' });
    }
    if (Array.from(newPassword).length < MIN_PASSWORD_LENGTH ||
        Buffer.byteLength(newPassword, 'utf8') > MAX_PASSWORD_BYTES) {
        return res.status(400).json({ message: 'La nueva contraseña debe tener al menos 15 caracteres y no superar los 72 bytes.' });
    }
    if (newPassword !== confirmPassword) {
        return res.status(400).json({ message: 'Las nuevas contraseñas no coinciden.' });
    }

    try {
        const [rows] = await pool.query('SELECT passwd FROM users WHERE id = ?', [req.user.id]);
        if (!rows.length) {
            return res.status(404).json({ message: 'Usuario no encontrado.' });
        }
        const previousHash = rows[0].passwd;
        if (!(await matchesPassword(currentPassword, previousHash))) {
            return res.status(400).json({ message: 'La contraseña actual no es correcta.' });
        }
        if (await matchesPassword(newPassword, previousHash)) {
            return res.status(400).json({ message: 'La nueva contraseña debe ser diferente de la actual.' });
        }

        const newHash = await bcrypt.hash(newPassword, 12);
        // Evita sobrescribir un cambio de contraseña concurrente.
        const [result] = await pool.query(
            'UPDATE users SET passwd = ? WHERE id = ? AND BINARY passwd = BINARY ?',
            [newHash, req.user.id, previousHash]
        );
        if (result.affectedRows !== 1) {
            return res.status(409).json({ message: 'La contraseña ha cambiado. Vuelve a iniciar sesión.' });
        }

        res.clearCookie('pixelmon_token', cookieOptions());
        return res.json({ message: 'Contraseña actualizada. Inicia sesión de nuevo.' });
    } catch (error) {
        console.error('Error al cambiar contraseña:', error.code || error.name);
        return res.status(500).json({ message: 'No se pudo cambiar la contraseña. Inténtalo más tarde.' });
    }
};
