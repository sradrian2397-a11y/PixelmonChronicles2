import { Router } from 'express';
import { pool } from '../config/db.js';
import { getGameplaySeason as getSeason } from '../services/season.service.js';
import { verifyToken, verifyAdmin } from '../middlewares/auth.middleware.js';
import { createHomeContent } from '../services/homeContent.service.js';
import { createSupportPacks } from '../services/supportPacks.js';

const router = Router();
const content = createHomeContent({ pool, getSeason });
const support = createSupportPacks(pool);
router.use((req,res,next)=>{
    res.set('Cache-Control', 'private, no-store');
    res.set('CDN-Cache-Control', 'no-store');
    res.set('Cloudflare-CDN-Cache-Control', 'no-store');
    res.vary('Cookie');
    next();
});
router.use(verifyToken);
const run = fn => async (req,res) => {
    try { res.json(await fn(req)); }
    catch (error) {
        if ([400,403,409,503].includes(error.status)) return res.status(error.status).json({message:error.message});
        // Don't expose SQL, credentials, or saved content in error messages.
        console.error('[home-content]', error.code || error.name);
        res.status(500).json({message:'No se pudo consultar o guardar el contenido del inicio.'});
    }
};
router.get('/', run(()=>content.publicHome()));
router.get('/admin', verifyAdmin, run(req=>content.getAdmin(req.user.id)));
router.get('/support-packs', run(()=>support.read()));
router.get('/admin/support-packs', verifyAdmin, run(()=>support.read()));
router.get('/admin/support-packs/items', verifyAdmin, run(req=>support.search(req.query.q)));
router.put('/admin/support-packs', verifyAdmin, (req,res,next)=>{
    if(!req.is('application/json'))return res.status(415).json({message:'Formato no aceptado.'});
    next();
}, run(async req=>{
    const result=await support.save(req.user.id,req.body);
    console.info(JSON.stringify({event:'support-catalog-updated',actor:String(req.user.id),revision:result.revision}));
    return result;
}));
router.put('/admin/:section', verifyAdmin, (req,res,next)=>{
    if (!req.is('application/json')) return res.status(415).json({message:'Formato no aceptado.'});
    next();
}, run(req=>content.updateAdmin(req.user.id, req.params.section, req.body)));
export default router;
