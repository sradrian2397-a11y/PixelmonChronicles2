import { Router } from 'express';
import multer from 'multer';
import { uploadImage, getImages, deleteImage, replaceImage, convertImage } from '../controllers/upload.controller.js';
import { verifyToken, verifyAdmin } from '../middlewares/auth.middleware.js';
import { validateText } from '../middlewares/validate.middleware.js';

const router = Router();
const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

router.use(verifyToken, verifyAdmin);

router.post('/', upload.single('image'), uploadImage);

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
