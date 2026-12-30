import { HOME_SECTIONS, homeError, validateHomeSection, validateHomeUpdate, homePublicContent, homeCalendar } from './homeContentRules.js';

function userId(id) {
    if (!/^[1-9]\d{0,19}$/.test(String(id))) throw homeError(403, 'Acceso denegado.');
    return String(id);
}
async function assertAdmin(db, id, lock = false) {
    const [rows] = await db.execute('SELECT rol FROM users WHERE id = ?' + (lock ? ' FOR UPDATE' : ''), [userId(id)]);
    if (rows[0]?.rol !== 'administrador') throw homeError(403, 'Acceso denegado.');
}
function readRows(rows) {
    const result = {};
    for (const row of rows) {
        if (!HOME_SECTIONS.includes(row.section_key)) continue;
        const revision = Number(row.revision);
        if (!Number.isSafeInteger(revision) || revision < 1) throw new Error('Invalid content revision');
        const parsed = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
        result[row.section_key] = { revision, content: validateHomeSection(row.section_key, parsed, { allowLegacyMods: true }) };
    }
    if (HOME_SECTIONS.some(k => !result[k])) throw homeError(503, 'El contenido de inicio aún no está instalado.');
    return result;
}

export function createHomeContent({ pool, getSeason }) {
    const selectAll = 'SELECT section_key, payload, revision FROM chronicles_home_content';
    return {
        async publicHome() {
            const [[rows], {state}] = await Promise.all([pool.execute(selectAll), getSeason()]);
            const sections = readRows(rows);
            return { season: homeCalendar(state), content: homePublicContent(Object.fromEntries(HOME_SECTIONS.map(k => [k, sections[k].content]))) };
        },
        async getAdmin(id) {
            await assertAdmin(pool, id);
            const [rows] = await pool.execute(selectAll);
            return { sections: readRows(rows) };
        },
        async updateAdmin(id, section, body) {
            const input = validateHomeUpdate(section, body);
            const db = await pool.getConnection();
            try {
                await db.beginTransaction();
                // Use the current database role, not just the signed token's cached role.
                // Keep the user row locked until the mutation is committed.
                await assertAdmin(db, id, true);
                const [result] = await db.execute(
                    'UPDATE chronicles_home_content SET payload = ?, revision = revision + 1 WHERE section_key = ? AND revision = ?',
                    [JSON.stringify(input.content), section, input.revision]
                );
                if (result.affectedRows !== 1) throw homeError(409, 'El apartado ha cambiado. Recarga antes de guardar; tus cambios no se han aplicado.');
                await db.commit();
                return { section, revision: input.revision + 1, content: input.content };
            } catch (error) {
                await db.rollback();
                throw error;
            } finally { db.release(); }
        }
    };
}
