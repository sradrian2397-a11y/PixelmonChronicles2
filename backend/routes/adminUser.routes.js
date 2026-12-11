import { Router } from 'express';
import { getUsers, updateUser, deleteUser } from '../controllers/adminUser.controller.js';
import { verifyToken, verifyAdmin } from '../middlewares/auth.middleware.js';
import { validateInt, validateText } from '../middlewares/validate.middleware.js';

const router = Router();

// Todas estas rutas requieren ser administrador
router.use(verifyToken, verifyAdmin);

router.get('/', getUsers);
router.post('/update', updateUser);
router.delete('/:id/:username', validateInt('id'), validateText('username', 50), deleteUser);

export default router;
