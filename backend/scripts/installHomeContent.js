import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { pool } from '../config/db.js';
import { HOME_SECTIONS, validateHomeSection } from '../services/homeContentRules.js';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const host = process.env.DB_HOST || 'localhost';
const name = process.env.DB_NAME;
const seed = JSON.parse(readFileSync(new URL('../data/home-content-v11.json', import.meta.url), 'utf8'));
try {
    if (args.some(arg=>arg!=='--apply') || args.length>1) throw new Error('Uso: node scripts/installHomeContent.js [--apply]');
    // V11 is a development migration only. Production will receive its own reviewed migration.
    if (!['localhost','127.0.0.1','::1'].includes(host) || !/^s1_bot_pruebas_[0-9_]+$/.test(name || ''))
        throw new Error('Por seguridad, esta instalación solo admite la base local s1_bot_pruebas_…');
    const [[db]] = await pool.query('SELECT DATABASE() AS db');
    if (db.db !== name) throw new Error('La base conectada no coincide con DB_NAME.');
    const [season] = await pool.execute('SELECT id FROM chronicles_seasons WHERE code = ?', ['chronicles-2']);
    if (season.length !== 1) throw new Error('No se encontró la temporada Chronicles 2.');
    const payloads = HOME_SECTIONS.map(section=>[section, JSON.stringify(validateHomeSection(section, seed[section]))]);
    const [tables] = await pool.query("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chronicles_home_content'");
    if (tables.length && tables[0].ENGINE !== 'InnoDB') throw new Error('La tabla de contenido existente debe ser InnoDB.');
    const [existing] = tables.length ? await pool.query('SELECT section_key FROM chronicles_home_content') : [[]];
    const missing = payloads.filter(([key])=>!existing.some(row=>row.section_key===key));
    console.log('Base de pruebas:', name, '· Local');
    console.log('Apartados existentes:', existing.length, '· Nuevos:', missing.length);
    for (const [k] of missing) console.log('  Se añadirá:', k);
    if (!apply) {
        console.log('Simulación: no se ha modificado la base de datos. Repite con --apply si es correcto.');
    } else {
        // Additive DDL; existing content is never replaced by seed data.
        await pool.query(`CREATE TABLE IF NOT EXISTS chronicles_home_content (
            section_key VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
            payload LONGTEXT NOT NULL CHECK (JSON_VALID(payload)),
            revision INT UNSIGNED NOT NULL DEFAULT 1,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
        const connection = await pool.getConnection();
        try {
            await connection.beginTransaction();
            for (const [key, payload] of missing) {
                await connection.execute('INSERT INTO chronicles_home_content(section_key,payload) VALUES (?,?) ON DUPLICATE KEY UPDATE section_key=VALUES(section_key)', [key,payload]);
            }
            await connection.commit();
        } catch (e) { await connection.rollback(); throw e; }
        finally {connection.release();}
        console.log('Contenido instalado. No se han modificado otras tablas, saldos ni recompensas.');
    }
} catch (error) {
    console.error('Instalación cancelada:', error.code || error.message);
    process.exitCode = 1;
} finally { await pool.end(); }
