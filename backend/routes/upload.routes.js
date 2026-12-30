import { Router } from 'express';
import {pool} from '../config/db.js';
import multer from 'multer';
import {uploadMimeTypes} from '../services/imageUploadPolicy.js';
import { uploadImage, getImages, deleteImage, replaceImage, convertImage, mergeImages } from '../controllers/upload.controller.js';
import { verifyToken, verifyAdmin } from '../middlewares/auth.middleware.js';
import { validateText } from '../middlewares/validate.middleware.js';

const router = Router();
const storage = multer.memoryStorage();
const upload = multer({storage,limits:{fileSize:5*1024*1024,files:1,fields:8,parts:10,fieldSize:4096,fieldNameSize:64,headerPairs:64},
    fileFilter:(req,file,cb)=>uploadMimeTypes.has(file.mimetype)?cb(null,true):cb(Object.assign(Error('Tipo de archivo no permitido'),{status:415}))});

router.use(verifyToken, verifyAdmin,async(req,res,next)=>{
    try{
        const [rows]=await pool.execute('SELECT rol FROM users WHERE id=?',[req.user.id]);
        if(rows[0]?.rol!=='administrador')return res.status(403).json({message:'Acceso denegado.'});
        next();
    }catch(e){res.status(500).json({message:'No se pudo comprobar el permiso.'});}
});

router.post('/', upload.single('image'), uploadImage);
router.post('/merge', mergeImages);

router.get('/:category',
    validateText('category', 50),
    getImages
);

router.delete('/:category/:filename',
    validateText('category', 50),
    validateText('filename', 100),
    deleteImage
);

router.put('/replace/:category/:filename',
    validateText('category', 50),
    validateText('filename', 100),
    upload.single('image'),
    replaceImage
);

router.put('/convert/:category/:filename',
    validateText('category', 50),
    validateText('filename', 100),
    convertImage
);

export default router;
