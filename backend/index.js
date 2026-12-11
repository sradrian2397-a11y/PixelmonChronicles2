import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import http from 'http';
import helmet from 'helmet';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import { Server } from 'socket.io';
import authRoutes from './routes/auth.routes.js';
import streakRoutes from './routes/streak.routes.js';
import gachaRoutes from './routes/gacha.routes.js';
import adminUserRoutes from './routes/adminUser.routes.js';
import uploadRoutes from './routes/upload.routes.js';

dotenv.config();

const app = express();
const server = http.createServer(app);

// No revelar que usamos Express
app.disable('x-powered-by');

// Confiar en el proxy (nginx + Cloudflare) para leer la IP real
app.set('trust proxy', 1);

// Cabeceras de seguridad
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false
}));

// CORS: solo los orígenes permitidos
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:5173',
  'https://pixelmonchronicles.holehosting.net'
];

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origen no permitido por CORS'));
  },
  methods: ["GET", "POST", "PUT", "DELETE"],
  credentials: true
};

const io = new Server(server, { cors: corsOptions });
app.use(cors(corsOptions));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// IP real del cliente (Cloudflare la envía en esta cabecera)
const clientIp = (req) => ipKeyGenerator(req.headers['cf-connecting-ip'] || req.ip);

// Límite general de la API
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: clientIp,
  message: { message: 'Demasiadas peticiones. Inténtalo más tarde.' }
});
app.use('/api', apiLimiter);

// Límite estricto para el login (anti fuerza bruta)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: clientIp,
  message: { message: 'Demasiados intentos de login. Espera 15 minutos.' }
});
app.use('/api/auth/login', loginLimiter);

// Ruta de prueba base para verificar el estado de la API
app.get('/api/status', (req, res) => {
  res.json({ status: "online", message: "🚀 Ecosistema Pixelmon Chronicles 2 listo y conectado" });
});

// RUTAS
app.use('/api/auth', authRoutes);
app.use('/api/streak', streakRoutes);
app.use('/api/gacha', gachaRoutes);
app.use('/api/admin/users', adminUserRoutes);
app.use('/api/upload', uploadRoutes);

io.on('connection', (socket) => {
  console.log('⚡ Cliente conectado por Socket al nuevo backend:', socket.id);
});

const PORT = process.env.PORT || 3020;
server.listen(PORT, () => {
  console.log(`🚀 Backend running securely on port ${PORT}`);
});
