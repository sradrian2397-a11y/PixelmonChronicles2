export const HOME_SECTIONS = Object.freeze(['intro', 'mods', 'general', 'weekly']);
export const RULE_WEEKS = 7;

export function homeError(status, message) {
    return Object.assign(new Error(message), { status });
}
const reject = message => { throw homeError(400, message); };
function shape(value, keys) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value, k))) {
        reject('Campos de contenido no válidos.');
    }
}
function string(value, limit, required = false) {
    if (typeof value !== 'string' || value.length > limit || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value))
        reject('Texto no válido o demasiado largo.');
    const clean = value.trim();
    if (required && !clean) reject('Completa los campos obligatorios.');
    return clean;
}
function bool(value) {
    if (typeof value !== 'boolean') reject('Estado de publicación no válido.');
    return value;
}
function link(value, pack = false) {
    const clean = string(value, 2048);
    if (!clean) return '';
    if (/[\t\r\n]/u.test(clean)) reject('Introduce una URL en una sola línea.');
    // Only the existing local download directory, with no traversal, query or fragment.
    if (pack && /^\/download\/[A-Za-z0-9][A-Za-z0-9_.-]*\.zip$/i.test(clean)) return clean;
    let url;
    try { url = new URL(clean); } catch { reject('Introduce una URL HTTPS válida.'); }
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password || url.href.length > 2048)
        reject('Solo se permiten enlaces HTTPS sin credenciales.');
    return url.href;
}
function article(input, maxLength) {
    shape(input, ['text', 'published']);
    const text = string(input.text, maxLength);
    const published = bool(input.published);
    if (published && !text) reject('No puedes publicar un apartado vacío.');
    return { text, published };
}

export function validateHomeSection(section, input, { allowLegacyMods = false } = {}) {
    if (!HOME_SECTIONS.includes(section)) reject('Apartado no válido.');
    if (section === 'intro') {
        shape(input, ['title', 'text', 'published']);
        return { title: string(input.title, 120, true), ...article({ text: input.text, published: input.published }, 16000) };
    }
    if (section === 'general') return article(input, 16000);
    if (section === 'mods') {
        // Older saved rows lack the extra key. Read them without modifying MariaDB.
        // Writes must include the field so a stale V11 client cannot silently erase it.
        const legacy = allowLegacyMods && input && !Object.hasOwn(input, 'curseforgeCode');
        shape(input, legacy ? ['items', 'packUrl'] : ['items', 'packUrl', 'curseforgeCode']);
        const curseforgeCode = legacy ? '' : string(input.curseforgeCode, 128);
        if (!/^[!-~]*$/.test(curseforgeCode)) reject('El código de CurseForge debe ser texto de una sola línea, sin espacios.');
        if (!Array.isArray(input.items) || input.items.length > 200) reject('Máximo 200 mods por listado.');
        const items = input.items.map(item => {
            shape(item, ['name', 'url', 'visible']);
            return { name: string(item.name, 120, true), url: link(item.url), visible: bool(item.visible) };
        });
        return { items, packUrl: link(input.packUrl, true), curseforgeCode };
    }
    shape(input, ['weeks']);
    if (!Array.isArray(input.weeks) || input.weeks.length !== RULE_WEEKS) reject('Configura exactamente siete semanas.');
    const weeks = input.weeks.map((entry, index) => {
        shape(entry, ['week', 'text', 'published']);
        if (entry.week !== index + 1) reject('Semana no válida o duplicada.');
        return { week: entry.week, ...article({ text: entry.text, published: entry.published }, 12000) };
    });
    return { weeks };
}
export function validateHomeUpdate(section, body) {
    shape(body, ['revision', 'content']);
    if (!Number.isSafeInteger(body.revision) || body.revision < 1 || body.revision >= 4294967295) reject('Revisión no válida.');
    return { revision: body.revision, content: validateHomeSection(section, body.content) };
}

export function homePublicContent(sections) {
    // Whitelist the public fields; no drafts, hidden mods, revisions or administrative fields.
    const { intro, mods, general, weekly } = sections;
    return {
        intro: intro.published ? { title: intro.title, text: intro.text } : null,
        mods: { items: mods.items.filter(m => m.visible).map(({name,url}) => ({name,url})), packUrl: mods.packUrl, curseforgeCode: mods.curseforgeCode },
        general: general.published ? general.text : '',
        weekly: weekly.weeks.map(w => ({ week: w.week, text: w.published ? w.text : '', published: w.published }))
    };
}
export function homeCalendar(state) {
    const status = state.status;
    const week = status === 'active' ? Number(state.week) : null;
    const lastWeek = Math.ceil(Number(state.duration_days) / 7);
    return {
        status, demo:Boolean(state.demo), start_date: state.start_date, end_date: state.end_date,
        duration_days: Number(state.duration_days), day: state.day, week,
        ruleWeek: Math.max(1, Math.min(RULE_WEEKS, week || (status === 'finished' ? lastWeek : 1))),
        progression_week: state.progression_week, max_level: state.max_level,
        next_week_date: state.next_week_date,
        weeks: state.weeks.map(w => ({ week: Number(w.week_number), max_level: Number(w.max_level) }))
    };
}
