import { Router } from 'express';
import { verifyToken } from '../middlewares/auth.middleware.js';
import { pokedex } from '../controllers/pokedex.controller.js';

const router = Router();

// La raíz /api ya aplica Helmet, CORS y limitación global.
// No permitir almacenar respuestas de sesiones autenticadas en caches compartidas.
router.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    res.set('CDN-Cache-Control', 'no-store');
    res.set('Cloudflare-CDN-Cache-Control', 'no-store');
    res.vary('Cookie');
    next();
});
router.use(verifyToken);

router.get('/pokemon', pokedex.listPokemon);
router.get('/pokemon/:id', pokedex.detailPokemon);
router.get('/pokemon/:id/forms', pokedex.listForms);
router.get('/pokemon/:id/spawns', pokedex.pokemonSpawns);
router.get('/pokemon/:id/drops', pokedex.pokemonDrops);
router.get('/forms/:id', pokedex.detailForm);
router.get('/forms/:id/moves', pokedex.formMoves);
router.get('/forms/:id/evolutions', pokedex.formEvolutions);
router.get('/forms/:id/breeding', pokedex.formBreeding);
router.get('/items', pokedex.listItems);
router.get('/items/:id/variants', pokedex.itemVariants);
router.get('/items/:id', pokedex.detailItem);
router.get('/moves', pokedex.listMoves);
router.get('/moves/:id', pokedex.detailMove);

router.use((req, res) => res.status(404).json({ message: 'Ruta de Pokédex no encontrada.' }));

export default router;
