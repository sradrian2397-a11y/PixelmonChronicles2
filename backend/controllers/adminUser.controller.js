import { pool } from '../config/db.js';

// 1. OBTENER TODOS LOS USUARIOS (Con JOIN a coins)
export const getUsers = async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT 
                u.id, u.username, u.rol, 
                c.pokedolares, c.pokecoins, 
                c.Key1, c.Key2, c.Key3, c.Key4
            FROM users u
            LEFT JOIN coins c ON u.username = c.name
            ORDER BY u.id ASC
        `);
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Error al obtener usuarios' });
    }
};

// 2. ACTUALIZAR UN USUARIO
export const updateUser = async (req, res) => {
    const { id, username, rol, pokedolares, pokecoins, Key1, Key2, Key3, Key4 } = req.body;
    
    try {
        // Actualizamos el rol en la tabla users
        await pool.query('UPDATE users SET rol = ? WHERE id = ?', [rol, id]);

        // Actualizamos las monedas y llaves en la tabla coins (usando el username)
        await pool.query(
            `UPDATE coins 
             SET pokedolares = ?, pokecoins = ?, Key1 = ?, Key2 = ?, Key3 = ?, Key4 = ? 
             WHERE name = ?`,
            [pokedolares, pokecoins, Key1, Key2, Key3, Key4, username]
        );

        res.json({ message: 'Usuario actualizado con éxito' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Error al actualizar usuario' });
    }
};

// 3. ELIMINAR UN USUARIO
export const deleteUser = async (req, res) => {
    const { id, username } = req.params;
    try {
        // Borramos el usuario de users
        await pool.query('DELETE FROM users WHERE id = ?', [id]);
        // Borramos sus monedas de coins
        await pool.query('DELETE FROM coins WHERE name = ?', [username]);
        
        res.json({ message: 'Usuario eliminado con éxito' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Error al eliminar usuario' });
    }
};