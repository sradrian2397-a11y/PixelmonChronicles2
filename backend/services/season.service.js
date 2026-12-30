import { pool } from '../config/db.js';
import { SEASON_CODE, localDate, validateSchedule } from './seasonCalendar.js';
import {calendarWithDemo,demoProjection,demoEnvironment,gameplayState,validateDemoWeek} from './demoWeek.js';

export async function getSeason(db = pool, lock = false, today = localDate()) {
    const [rows] = await db.execute(
        `SELECT s.id, s.code, s.name, DATE_FORMAT(s.start_date, '%Y-%m-%d') AS start_date,
                s.duration_days, ${demoProjection()}, w.week_number, w.max_level
           FROM chronicles_seasons s
           JOIN chronicles_season_weeks w ON w.season_id = s.id
          WHERE s.code = ? ORDER BY w.week_number` + (lock ? ' FOR UPDATE' : ''), [SEASON_CODE]);
    if (rows.length !== 6) throw new Error('Calendario incompleto');
    const season = rows[0];
    const weeks = rows.map(({week_number, max_level}) => ({week_number, max_level}));
    return { id: season.id, state: calendarWithDemo(season, weeks, today) };
}
export async function updateSchedule(userId, body) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        // Revisar el rol real, además del middleware de sesión. No confiar solo en el JWT.
        const [users] = await connection.execute('SELECT rol FROM users WHERE id = ?', [userId]);
        if (users[0]?.rol !== 'administrador') {
            const error = new Error('Acceso denegado.');
            error.status = 403;
            throw error;
        }
        const { id, state } = await getSeason(connection, true);
        if (!state.can_edit) {
            const error = new Error('La temporada ya ha comenzado y su calendario está bloqueado.');
            error.status = 409;
            throw error;
        }
        let input;
        try { input = validateSchedule(body, localDate()); }
        catch (error) { error.status = 400; throw error; }
        // Impedir que una edición concurrente o el paso de medianoche revierta una temporada activa.
        if (state.start_date && state.start_date <= localDate()) {
            const error = new Error('La temporada ya ha comenzado.');
            error.status = 409;
            throw error;
        }
        if (input.start_date) {
            const [types] = await connection.execute('SELECT COUNT(*) AS count FROM chronicles_pokedex_type_weeks WHERE season_id=? AND week_number=1',[id]);
            if (Number(types[0].count)===0) {
                const error=new Error('Guarda al menos un tipo de la semana 1 en la configuración privada de la Pokédex antes de programar la temporada.');error.status=400;throw error;
            }
            const [counts] = await connection.execute(
                'SELECT COUNT(*) AS count FROM chronicles_streak_rewards WHERE season_id = ? AND day_number BETWEEN 1 AND ?',
                [id, input.duration_days]);
            if (Number(counts[0].count) !== input.duration_days) {
                const error = new Error('Configura todas las recompensas diarias de la duración elegida antes de programar la temporada.');
                error.status = 400;
                throw error;
            }
        }
        await connection.execute('UPDATE chronicles_seasons SET start_date = ?, duration_days = ?'+(demoEnvironment()&&(input.start_date||state.demo_week>Math.ceil(input.duration_days/7))?', demo_week=0':'')+' WHERE id = ?',
            [input.start_date, input.duration_days, id]);
        for (let i = 0; i < input.max_levels.length; i++) {
            await connection.execute('UPDATE chronicles_season_weeks SET max_level = ? WHERE season_id = ? AND week_number = ?',
                [input.max_levels[i], id, i + 1]);
        }
        const {state: result} = await getSeason(connection);
        await connection.commit();
        return result;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally { connection.release(); }
}

export async function getGameplaySeason(db=pool,lock=false,today=localDate()) {
 const {id,state}=await getSeason(db,lock,today);
 return {id,state:gameplayState(state)};
}
export async function updateDemoWeek(userId,body) {
 const c=await pool.getConnection();
 try {
  await c.beginTransaction();
  const [users]=await c.execute('SELECT rol FROM users WHERE id=? FOR UPDATE',[userId]);
  if(users.length!==1||users[0].rol!=='administrador')throw Object.assign(Error('Acceso denegado.'),{status:403});
  const {id,state}=await getSeason(c,true);
  const week=validateDemoWeek(state,body);
  await c.execute('UPDATE chronicles_seasons SET demo_week=? WHERE id=? AND start_date IS NULL',[week,id]);
  const result=(await getSeason(c)).state;
  await c.commit();return result;
 } catch(e){await c.rollback();throw e;}finally{c.release();}
}
