import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { login, logout, me } from '../controllers/auth.controller.js';
import { getAccount, changePassword } from '../controllers/account.controller.js';
import { verifyToken } from '../middlewares/auth.middleware.js';

const router = Router();

const passwordLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 8,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => String(req.user.id),
    message: { message: 'Demasiados intentos de cambio de contraseña. Espera 15 minutos.' }
});

router.post('/login', login);
router.post('/logout', logout);
router.get('/me', verifyToken, me);
router.get('/account', verifyToken, getAccount);
router.put('/password', verifyToken, passwordLimiter, changePassword);

export default router;
