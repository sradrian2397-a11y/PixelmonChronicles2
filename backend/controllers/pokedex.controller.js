import { pool } from '../config/db.js';
import { createPokedexController } from '../services/pokedex.service.js';

export const pokedex = createPokedexController(pool);
