import { Router } from 'express';
import {pool} from '../config/db.js';
import { getUsers, updateUser, deleteUser, addUser, previewReset, resetUser, assignDiscord, resetUserPassword, changeMinecraftIdentity } from '../controllers/adminUser.controller.js';
import { verifyToken, verifyAdmin } from '../middlewares/auth.middleware.js';
import { validateInt, validateText } from '../middlewares/validate.middleware.js';

const router = Router();

// Todas estas rutas requieren ser administrador
router.use(verifyToken, verifyAdmin,async(req,res,next)=>{
    try{
        const [rows]=await pool.execute('SELECT rol FROM users WHERE id=?',[req.user.id]);
        if(rows[0]?.rol!=='administrador')return res.status(403).json({message:'Acceso denegado.'});
        next();
    }catch(e){res.status(500).json({message:'No se pudo comprobar el permiso.'});}
});

router.get('/', getUsers);
const jsonOnly=(req,res,next)=>req.is('application/json')?next():res.status(415).json({message:'Formato no aceptado.'});
router.post('/update', jsonOnly, updateUser);
router.post('/create', jsonOnly, addUser);
router.post('/:id/minecraft', validateInt('id'), jsonOnly, changeMinecraftIdentity);
router.post('/:id/password-reset', validateInt('id'), jsonOnly, resetUserPassword);
router.post('/:id/discord', validateInt('id'), jsonOnly, assignDiscord);
router.get('/:id/reset', validateInt('id'), previewReset);
router.post('/:id/reset', validateInt('id'), jsonOnly, resetUser);
router.delete('/:id/:username', validateInt('id'), validateText('username', 50), deleteUser);

export default router;
