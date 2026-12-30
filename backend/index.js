import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import http from 'http';
import helmet from 'helmet';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import {allowedWebOrigins,assertRuntimeSecurity,browserWrites,loginAccountKey,securityEvents,apiPrivate,errorResponse} from './middlewares/security.middleware.js';
import authRoutes from './routes/auth.routes.js';
import streakRoutes from './routes/streak.routes.js';
import gachaRoutes from './routes/gacha.routes.js';
import adminUserRoutes from './routes/adminUser.routes.js';
import uploadRoutes from './routes/upload.routes.js';
import pokedexRoutes from './routes/pokedex.routes.js';
import seasonRoutes from './routes/season.routes.js';
import shopRoutes from './routes/shop.routes.js';
import deliveryRoutes from './routes/delivery.routes.js';
import homeContentRoutes from './routes/homeContent.routes.js';

dotenv.config();
assertRuntimeSecurity();

const app = express();
const server = http.createServer(app);

// No revelar que usamos Express
app.disable('x-powered-by');

// Confiar en el proxy (nginx + Cloudflare) para leer la IP real
app.set('trust proxy', process.env.NODE_ENV==='production'?1:false);

// Cabeceras de seguridad
app.use(helmet({
  crossOriginResourcePolicy: { policy: process.env.NODE_ENV==='production'?'same-origin':'cross-origin' }
}));

// CORS exacto. Los cambios de estado requieren Origin y cabecera de la propia SPA.
const allowedOrigins = allowedWebOrigins();
const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(Object.assign(new Error('Origen no permitido'),{status:403}));
  },
  methods: ['GET','HEAD','POST','PUT','DELETE','PATCH','OPTIONS'],
  allowedHeaders: ['Content-Type','X-Chronicles-Request'],
  credentials: true
};
app.use('/api',apiPrivate,securityEvents);
app.use(cors(corsOptions));
app.use('/api',browserWrites(allowedOrigins));
// La entrega valida el cuerpo original firmado, antes del parser JSON y los límites de la web.
app.use('/internal/shop-delivery',deliveryRoutes);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Use only the IP resolved by Express (configure trust proxy for actual deployment).
const clientIp = req => ipKeyGenerator(req.ip);
function verifiedUser(req){
  if(!process.env.JWT_SECRET||!req.cookies?.pixelmon_token)return null;
  try{
    const token=jwt.verify(req.cookies.pixelmon_token,process.env.JWT_SECRET,{algorithms:['HS256']});
    return /^[1-9]\d{0,19}$/.test(String(token.id))?String(token.id):null;
  }catch{return null;}
}
// Login has its own budget; normal navigation cannot exhaust it.
app.use('/api', (req,res,next)=>{req.rateLimitUser=verifiedUser(req);next();});
const apiLimiter = rateLimit({
  windowMs:15*60*1000,
  limit:req=>req.rateLimitUser?1200:300,
  skip:req=>req.path.replace(/\/+$/,'').toLowerCase()==='/auth/login'&&req.method==='POST',
  standardHeaders:true,legacyHeaders:false,
  keyGenerator:req=>req.rateLimitUser?'user:'+req.rateLimitUser:'ip:'+clientIp(req),
  message:{message:'Demasiadas peticiones. Espera un momento antes de reintentar.'}
});
app.use('/api',apiLimiter);
const loginLimiter = rateLimit({
  windowMs:15*60*1000,limit:10,skipSuccessfulRequests:true,
  standardHeaders:true,legacyHeaders:false,keyGenerator:clientIp,
  message:{message:'Demasiados intentos fallidos de inicio de sesión. Espera 15 minutos.'}
});
const loginVolumeLimiter=rateLimit({
  windowMs:15*60*1000,limit:60,standardHeaders:true,legacyHeaders:false,keyGenerator:clientIp,
  message:{message:'Demasiados intentos de inicio de sesión. Espera 15 minutos.'}
});
const loginAccountLimiter=rateLimit({
  windowMs:15*60*1000,limit:15,skipSuccessfulRequests:true,
  standardHeaders:true,legacyHeaders:false,keyGenerator:req=>loginAccountKey(req,clientIp(req)),
  message:{message:'Demasiados intentos de inicio de sesión. Espera 15 minutos.'}
});
app.post('/api/auth/login',loginVolumeLimiter,loginLimiter,loginAccountLimiter);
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
app.use('/api/pokedex', pokedexRoutes);
app.use('/api/season', seasonRoutes);
app.use('/api/shops', shopRoutes);
app.use('/api/home', homeContentRoutes);

app.use('/api',(req,res)=>res.status(404).json({message:'Ruta no encontrada.'}));
app.use(errorResponse);

const PORT = process.env.PORT || 3020;
server.listen(PORT, () => {
  console.log(`🚀 Backend running securely on port ${PORT}`);
});
