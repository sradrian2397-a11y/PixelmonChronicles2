export const SEASON_TZ = 'Europe/Madrid';
export const SEASON_CODE = 'chronicles-2';
const DAY_MS = 86400000;
export function localDate(now = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: SEASON_TZ, year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(now);
    const get = type => parts.find(part => part.type === type).value;
    return [get('year'), get('month'), get('day')].join('-');
}
function dayIndex(date) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Fecha inválida');
    const ms = Date.parse(date + 'T00:00:00Z');
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== date) throw new Error('Fecha inválida');
    return ms / DAY_MS;
}
function addDays(date, days) {
    return new Date((dayIndex(date) + days) * DAY_MS).toISOString().slice(0, 10);
}
export function seasonState(season, weeks, today = localDate()) {
    const start = season.start_date;
    const duration = Number(season.duration_days);
    const base = {
        code: season.code, name: season.name, timezone: SEASON_TZ,
        today, start_date: start, duration_days: duration, weeks,
        end_date: start ? addDays(start, duration - 1) : null,
        day: null, week: null, progression_week: null, max_level: null, next_week_date: null
    };
    if (!start) return { ...base, status: 'draft', can_edit: true };
    const elapsed = dayIndex(today) - dayIndex(start);
    if (elapsed < 0) return { ...base, status: 'scheduled', can_edit: true };
    if (elapsed >= duration) return { ...base, status: 'finished', can_edit: false };
    const week = Math.floor(elapsed / 7) + 1;
    const progression = Math.min(week, 6);
    const maxLevel = weeks.find(w => Number(w.week_number) === progression)?.max_level;
    if (maxLevel == null) throw new Error('Calendario incompleto');
    return { ...base, status: 'active', can_edit: false, day: elapsed + 1, week,
        progression_week: progression, max_level: Number(maxLevel),
        next_week_date: week * 7 < duration ? addDays(start, week * 7) : null };
}
export function validateSchedule(body, today = localDate()) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Configuración inválida.');
    const { start_date, duration_days, max_levels } = body;
    if (start_date !== null) {
        try {
            if (dayIndex(start_date) < dayIndex(today) || Number(start_date.slice(0, 4)) > 2099) throw new Error();
        } catch { throw new Error('La fecha debe ser válida y no anterior a hoy.'); }
    }
    if (!Number.isInteger(duration_days) || duration_days < 42 || duration_days > 366)
        throw new Error('La duración debe estar entre 42 y 366 días.');
    if (!Array.isArray(max_levels) || max_levels.length !== 6 ||
        max_levels.some((n, i) => !Number.isInteger(n) || n < 1 || n > 100 || (i > 0 && n < max_levels[i - 1])))
        throw new Error('Introduce seis niveles válidos y no decrecientes (1 a 100).');
    return { start_date, duration_days, max_levels };
}
