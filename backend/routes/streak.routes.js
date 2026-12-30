import { Router } from 'express';
import { getStreak, visitStreak, claimStreak, getAdminStreak, manageReward } from '../controllers/streak.controller.js';
import { verifyToken, verifyAdmin } from '../middlewares/auth.middleware.js';
const router=Router();
router.use((req,res,next)=>{
  res.set('Cache-Control','private, no-store');
  res.set('CDN-Cache-Control','no-store');
  res.set('Cloudflare-CDN-Cache-Control','no-store');
  res.vary('Cookie');
  next();
});
router.use(verifyToken);
const jsonOnly=(req,res,next)=>req.is('application/json') ? next() : res.status(415).json({message:'Formato no aceptado.'});
router.get('/',getStreak);
router.post('/visit',jsonOnly,visitStreak);
router.post('/claim',jsonOnly,claimStreak);
router.get('/manage',verifyAdmin,getAdminStreak);
router.post('/manage',verifyAdmin,jsonOnly,manageReward);
export default router;
