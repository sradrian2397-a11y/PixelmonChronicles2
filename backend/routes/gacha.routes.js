import {Router} from 'express';
import {createGachaAdmin} from '../services/gachaAdmin.js';
import {rewardDecision} from '../controllers/gachaClaims.controller.js';
import {historyPage} from '../controllers/gachaHistory.controller.js';
import {weeklyStatus,weeklyRoll,weeklyGrant} from '../controllers/weeklyGacha.controller.js';
import {pool} from '../config/db.js';
import {rollGacha,claimGacha,getMyKeys,previewChamber,getHistory,getGachaItems,manageGachaItem,deleteGachaItem} from '../controllers/gacha.controller.js';
import {verifyToken,verifyAdmin} from '../middlewares/auth.middleware.js';
const router=Router();
router.use((req,res,next)=>{res.set('Cache-Control','private, no-store');res.vary('Cookie');next();});
router.use(verifyToken);
router.get('/weekly',weeklyStatus);
router.post('/weekly/roll',weeklyRoll);
router.post('/weekly/admin/grant',verifyAdmin,weeklyGrant);
async function animationSettings(){
 const [rows]=await pool.query('SELECT interactive_animation FROM chronicles_gacha_settings WHERE id=1');
 return {interactiveAnimation:rows[0]?Number(rows[0].interactive_animation)===1:true};
}
router.get('/settings',async(req,res)=>{
 try{res.json(await animationSettings());}catch(e){console.error('[gacha settings]',e.code);res.status(500).json({message:'No se pudo consultar la configuración.'});}
});
router.post('/admin/settings',verifyAdmin,async(req,res)=>{
 try{
  const [users]=await pool.execute('SELECT rol FROM users WHERE id=?',[req.user.id]);
  if(users[0]?.rol!=='administrador')return res.status(403).json({message:'Acceso denegado.'});
  if(!req.is('application/json')||typeof req.body?.interactiveAnimation!=='boolean')return res.status(400).json({message:'Ajuste no válido.'});
  await pool.execute('INSERT INTO chronicles_gacha_settings(id,interactive_animation) VALUES (1,?) ON DUPLICATE KEY UPDATE interactive_animation=VALUES(interactive_animation)',[req.body.interactiveAnimation?1:0]);
  res.json(await animationSettings());
 }catch(e){console.error('[gacha settings]',e.code);res.status(500).json({message:'No se pudo guardar la configuración.'});}
});
router.get('/keys',getMyKeys);
router.get('/chambers/:keyType/preview',previewChamber);
router.get('/history',getHistory);
router.get('/history/page',historyPage);
router.post('/rewards/decision',rewardDecision);
router.post('/roll',rollGacha);
router.post('/claim',claimGacha);
router.use('/manage',verifyAdmin,async(req,res,next)=>{
 try{
  const [r]=await pool.execute('SELECT rol FROM users WHERE id=?',[req.user.id]);
  if(r[0]?.rol!=='administrador')return res.status(403).json({message:'Acceso denegado.'});
  next();
 }catch(e){res.status(500).json({message:'No se pudo comprobar el permiso.'});}
});
router.get('/manage',getGachaItems);
router.post('/manage',manageGachaItem);
router.delete('/manage/:id',deleteGachaItem);
const admin=createGachaAdmin(pool);
const adminRun=fn=>async(req,res)=>{
 try{res.json(await fn(req));}catch(e){if([400,403,404,409].includes(e.status))return res.status(e.status).json({message:e.message});console.error('[gacha admin]',e.code||e.name);res.status(500).json({message:'No se pudo completar la gestión del premio.'});}
};
router.get('/admin/users',verifyAdmin,adminRun(req=>admin.users(req.user.id,req.query.q??'')));
router.get('/admin/history',verifyAdmin,adminRun(req=>admin.history(req.user.id,req.query.userId,req.query)));
router.post('/admin/rewards/decision',verifyAdmin,(req,res,next)=>req.is('application/json')?next():res.status(415).json({message:'Formato no aceptado.'}),adminRun(req=>admin.change(req.user.id,req.body)));
export default router;
