import bcrypt from 'bcryptjs';
import {createAccount,assertAdmin,attachDiscord,resetAccountPassword} from '../services/adminAccounts.js';
import {relinkMinecraft} from '../services/minecraftRelink.js';
import {accountReset} from '../services/accountReset.js';
import {getSeason} from '../services/season.service.js';
import {adminUserActions} from '../services/adminUserActions.js';
import { pool } from '../config/db.js';
import { parseAdminEdit, applyAdminEdit } from '../services/adminBalanceEdits.js';

// 1. OBTENER TODOS LOS USUARIOS (Con JOIN a coins)
export const getUsers = async (req, res) => {
    try {
        const [[database]] = await pool.query('SELECT DATABASE() AS db');
        // Invalid/unconfigured calendars disable resets without hiding the user list.
        const season=await getSeason().then(r=>r.state).catch(()=>null);
        const [rows] = await pool.query(`
            SELECT 
                u.id, u.username, u.rol, u.minecraftuuid, u.minecraftuser,
                CAST(u.discordid AS CHAR) AS discordid,
                CASE WHEN EXISTS(SELECT 1 FROM chronicles_verified_links v WHERE BINARY v.discord_id=BINARY u.discordid AND BINARY v.minecraft_uuid=BINARY u.minecraftuuid AND BINARY LOWER(v.minecraft_name)=BINARY LOWER(u.minecraftuser)) THEN 1 ELSE 0 END AS minecraft_verified,
                CAST(c.pokedolares AS CHAR) AS pokedolares, CAST(c.pokecoins AS CHAR) AS pokecoins,
                CAST(c.Key1 AS CHAR) AS Key1, CAST(c.Key2 AS CHAR) AS Key2, CAST(c.Key3 AS CHAR) AS Key3, CAST(c.Key4 AS CHAR) AS Key4,
                CASE WHEN c.id IS NULL THEN 0 ELSE 1 END AS wallet_linked,
                CAST(COALESCE(w.quantity,0) AS CHAR) AS Key6,
                CAST(COALESCE(t.quantity,0) AS CHAR) AS Key5,
                COALESCE(sp.days_count,0) AS streak_days,
                DATE_FORMAT(sp.last_visit,'%Y-%m-%d') AS last_visit,
                (SELECT COUNT(*) FROM chronicles_streak_claims sc WHERE sc.season_id=s.id AND BINARY sc.user_id=BINARY CAST(u.id AS CHAR)) AS streak_claimed,
                CAST(COALESCE(p.total,0) AS CHAR) AS weekly_total,
                COALESCE(JSON_UNQUOTE(JSON_EXTRACT(p.counters,'$.SSR')),'0') AS weekly_progress,
                p.counters AS weekly_counters,
                (SELECT COUNT(*) FROM chronicles_gacha_rolls gr WHERE BINARY gr.user_id=BINARY CAST(u.id AS CHAR)) AS item_openings,
                EXISTS(SELECT 1 FROM chronicles_shop_order_lines l JOIN chronicles_shop_orders o ON o.id=l.order_id
                  WHERE BINARY o.user_id=BINARY CAST(u.id AS CHAR) AND (l.state IN ('processing','review') OR l.attempt IS NOT NULL)) AS delivery_busy,
                EXISTS(SELECT 1 FROM chronicles_bank_operations b WHERE BINARY b.discord_id=BINARY u.discordid AND b.status='pending') AS bank_busy,
                EXISTS(SELECT 1 FROM chronicles_streak_claims cr WHERE BINARY cr.user_id=BINARY CAST(u.id AS CHAR) AND cr.status IN ('processing','error')) AS daily_busy,
                (EXISTS(SELECT 1 FROM chronicles_shop_orders o WHERE BINARY o.user_id=BINARY CAST(u.id AS CHAR))
                  OR EXISTS(SELECT 1 FROM chronicles_gacha_rolls g WHERE BINARY g.user_id=BINARY CAST(u.id AS CHAR))
                  OR EXISTS(SELECT 1 FROM chronicles_weekly_rolls g WHERE BINARY g.user_id=BINARY CAST(u.id AS CHAR))
                  OR EXISTS(SELECT 1 FROM chronicles_streak_claims c WHERE BINARY c.user_id=BINARY CAST(u.id AS CHAR))
                  OR EXISTS(SELECT 1 FROM chronicles_streak_progress p WHERE BINARY p.user_id=BINARY CAST(u.id AS CHAR))
                  OR EXISTS(SELECT 1 FROM chronicles_shop_favorites f WHERE BINARY f.user_id=BINARY CAST(u.id AS CHAR))) AS has_history
            FROM users u
            LEFT JOIN coins c ON BINARY c.id=BINARY u.discordid
            LEFT JOIN chronicles_weekly_tickets w ON BINARY w.discord_id=BINARY u.discordid
            LEFT JOIN chronicles_shiny_tickets t ON BINARY t.discord_id=BINARY u.discordid
            LEFT JOIN chronicles_seasons s ON s.code='chronicles-2'
            LEFT JOIN chronicles_streak_progress sp ON sp.season_id=s.id AND BINARY sp.user_id=BINARY CAST(u.id AS CHAR)
            LEFT JOIN chronicles_weekly_pity p ON p.season_id=s.id AND BINARY p.discord_id=BINARY u.discordid
            ORDER BY u.id ASC
        `);
        res.set('Cache-Control','no-store');
        res.json(rows.map(({delivery_busy,bank_busy,daily_busy,has_history,...r})=>({...r,...adminUserActions({...r,delivery_busy,bank_busy,daily_busy,has_history},{actor:req.user.id,db:database?.db,season})})));
    } catch (error) {
        console.error('admin-users-failed',error.code||error.name);
        res.status(500).json({ message: 'Error al obtener usuarios' });
    }
};

// 2. ACTUALIZAR UN USUARIO
export const updateUser = async (req, res) => {
    const { id } = req.body;
    let conn;
    try {
        const edit=parseAdminEdit(req.body);
        conn=await pool.getConnection();await conn.beginTransaction();
        await assertAdmin(conn,req.user.id);
        if(String(id)===String(req.user.id)&&edit.changes.rol)throw Object.assign(Error('No puedes cambiar tu propio rol.'),{status:403});
        const audit=await applyAdminEdit(conn,id,edit);
        await conn.commit();
        if(audit.length)console.info('Admin ticket balance edit', {administrator:req.user?.id,target:id, changes:audit});
        res.json({message:'Usuario actualizado con éxito'});
    } catch (error) {
        if(conn)await conn.rollback().catch(()=>{});
        console.error(error.code||error.name);
        res.status(error.status||500).json({message:error.status?error.message:'Error al actualizar usuario'});
    } finally {if(conn)conn.release();}
};

// 3. ELIMINAR UN USUARIO
export const deleteUser = async (req, res) => {
    const { id } = req.params;
    let conn;
    try {
        conn=await pool.getConnection();await conn.beginTransaction();
        await assertAdmin(conn,req.user.id);
        if(String(id)===String(req.user.id))throw Object.assign(Error('No puedes eliminar tu propia cuenta.'),{status:403});
        const [rows]=await conn.execute('SELECT discordid,rol,minecraftuuid FROM users WHERE id=? FOR UPDATE',[id]);
        if(rows.length!==1)throw Object.assign(new Error('Usuario no encontrado.'),{status:404});
        if(rows[0].rol==='administrador')throw Object.assign(Error('No se puede eliminar directamente una cuenta administrativa.'),{status:403});
        const discord=rows[0].discordid;
        if(discord||rows[0].minecraftuuid){
            throw Object.assign(Error('Para cuentas vinculadas utiliza el reinicio de progreso; la eliminación requiere revisión de historial.'),{status:409});
        }
        for(const table of ['chronicles_shop_orders','chronicles_gacha_rolls','chronicles_weekly_rolls','chronicles_streak_claims','chronicles_streak_progress','chronicles_shop_favorites']){
            const [existing]=await conn.execute('SELECT user_id FROM '+table+' WHERE user_id=? LIMIT 1',[String(id)]);
            if(existing.length)throw Object.assign(Error('La cuenta tiene historial. Revisión manual necesaria.'),{status:409});
        }
        await conn.execute('INSERT INTO chronicles_account_admin_events(actor_id,target_id,action,detail) VALUES(?,?,?,?)',[String(req.user.id),String(id),'delete',JSON.stringify({unlinked:true})]);
        await conn.execute('DELETE FROM users WHERE id=?',[id]);
        await conn.commit();
        res.json({message:'Usuario eliminado con éxito'});
    } catch (error) {
        if(conn)await conn.rollback().catch(()=>{});
        console.error(error.code||error.name);
        res.status(error.status||500).json({message:error.status?error.message:'Error al eliminar usuario'});
    } finally {if(conn)conn.release();}
};

async function accountOperation(req,res,operation,commit=true){
 let c;
 try{
  c=await pool.getConnection();await c.beginTransaction();
  const result=await operation(c);
  if(commit)await c.commit();else await c.rollback();
  res.set('Cache-Control','no-store');res.json(result);
 }catch(e){if(c)await c.rollback().catch(()=>{});console.error('[admin account]',e.code||e.name);res.status(e.status||500).json({message:e.status?e.message:'No se pudo completar la operación. No se han confirmado cambios.'});}
 finally{if(c)c.release();}
}
export const addUser=(req,res)=>accountOperation(req,res,c=>createAccount(c,req.user.id,req.body,p=>bcrypt.hash(p,12)));
export const previewReset=(req,res)=>accountOperation(req,res,c=>accountReset(c,{actor:req.user.id,target:req.params.id,getSeason}),false);
export const resetUser=(req,res)=>accountOperation(req,res,c=>accountReset(c,{actor:req.user.id,target:req.params.id,getSeason,body:req.body,apply:true}));

export const assignDiscord=(req,res)=>accountOperation(req,res,c=>attachDiscord(c,req.user.id,req.params.id,req.body));

export const resetUserPassword=(req,res)=>accountOperation(req,res,c=>resetAccountPassword(c,req.user.id,req.params.id,req.body,p=>bcrypt.hash(p,12)));

export const changeMinecraftIdentity=(req,res)=>accountOperation(req,res,c=>relinkMinecraft(c,req.user.id,req.params.id,req.body));
