import { Router } from 'express';
import { pool } from '../config/db.js';
import { adminTypeWeeks } from '../services/pokedexUnlocks.js';
import { verifyToken, verifyAdmin } from '../middlewares/auth.middleware.js';
import { getSeason, updateSchedule, updateDemoWeek } from '../services/season.service.js';
import {createSeasonAdmin} from '../services/seasonAdmin.js';

const router = Router();
router.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    res.set('CDN-Cache-Control', 'no-store');
    res.set('Cloudflare-CDN-Cache-Control', 'no-store');
    res.vary('Cookie');
    next();
});
router.use(verifyToken);
router.get('/', async (req, res) => {
    try {
        const {state} = await getSeason();
        res.json(state);
    } catch (error) {
        console.error('[season] Error de consulta:', error.code || error.name);
        res.status(500).json({message: 'No se pudo consultar la temporada.'});
    }
});
router.put('/admin/schedule', verifyAdmin, async (req, res) => {
    // Solo JSON; el CORS estricto existente limita los orígenes permitidos.
    if (!req.is('application/json')) return res.status(415).json({message: 'Formato no aceptado.'});
    try {
        res.json(await updateSchedule(req.user.id, req.body));
    } catch (error) {
        if ([400, 403, 409].includes(error.status)) return res.status(error.status).json({message: error.message});
        console.error('[season] Error de guardado:', error.code || error.name);
        res.status(500).json({message: 'No se pudo guardar la temporada.'});
    }
});
async function typeWeeks(req,res){
    try { res.json(await adminTypeWeeks(pool,req.user.id,req.method==='PUT'?req.body:undefined)); }
    catch(error){
        if([400,403,409].includes(error.status))return res.status(error.status).json({message:error.message});
        console.error('[season] Error de configuración privada:',error.code||error.name);
        res.status(500).json({message:'No se pudo consultar la configuración privada.'});
    }
}
router.get('/admin/pokedex-types',verifyAdmin,typeWeeks);
router.put('/admin/pokedex-types',verifyAdmin,(req,res,next)=>{
    if(!req.is('application/json')||!req.body)return res.status(415).json({message:'Formato no aceptado.'});
    next();
},typeWeeks);
const admin=createSeasonAdmin({pool,getSeason});
const jsonOnly=(req,res,next)=>req.is('application/json')?next():res.status(415).json({message:'Formato no aceptado.'});
const run=fn=>async(req,res)=>{
 try{res.json(await fn(req));}catch(e){if([400,403,409].includes(e.status))return res.status(e.status).json({message:e.message});console.error('[season admin]',e.code||e.name);res.status(500).json({message:'No se pudo completar la operación.'});}
};
router.put('/admin/demo-week',verifyAdmin,jsonOnly,run(req=>updateDemoWeek(req.user.id,req.body)));
router.post('/admin/finish',verifyAdmin,jsonOnly,run(req=>admin.finish(req.user.id,req.body)));
router.get('/admin/ultraspace',verifyAdmin,run(req=>admin.ultra(req.user.id)));
router.put('/admin/ultraspace',verifyAdmin,jsonOnly,run(req=>admin.ultra(req.user.id,req.body)));
export default router;
