import { Router } from 'express';
import multer from 'multer';
import { uploadImage, getImages, deleteImage, replaceImage, convertImage } from '../controllers/upload.controller.js';
import { verifyToken, verifyAdmin } from '../middlewares/auth.middleware.js';

const router = Router();
const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

router.use(verifyToken, verifyAdmin);

router.post('/', upload.single('image'), uploadImage);
router.get('/:category', getImages);
router.delete('/:category/:filename', deleteImage);

// 🔥 ESTA LÍNEA ES LA QUE FALTA O ESTÁ MAL:
router.put('/replace/:category/:filename', upload.single('image'), replaceImage); 
router.put('/convert/:category/:filename', convertImage); 

export default router;