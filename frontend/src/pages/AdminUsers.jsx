import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import ChroniclesModal from '../components/ChroniclesModal.jsx';
import { ENV } from '../utils/env.js';
import '../styles/AdminPages.scss';
import '../styles/AdminChronicles.scss';
import '../styles/AdminDashboard.scss';
import {PanelPagination,usePanelPagination} from '../components/PanelPagination.jsx';
import {FaSearch,FaUser,FaHistory} from 'react-icons/fa';
import {Link} from 'react-router-dom'; 

function MinecraftAvatar({uuid}) {
    const normalized = typeof uuid === 'string' ? uuid.trim().replace(/-/g, '') : '';
    const [failedUuid, setFailedUuid] = useState(null);
    const valid = /^[a-f0-9]{32}$/i.test(normalized);
    return <span className="ac-avatar" aria-hidden="true">
        {valid && failedUuid !== normalized
            ? <img src={`https://mc-heads.net/avatar/${normalized}/64`} alt="" loading="lazy"
                decoding="async" referrerPolicy="no-referrer" onError={() => setFailedUuid(normalized)}/>
            : <FaUser/>}
    </span>;
}

const fmt=v=>v==null?'—':String(v).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
const tokens=[
 ['Key1','Poké Ball','chronicles_key_poke.webp'],
 ['Key2','Super Ball','chronicles_key_super.webp'],
 ['Key3','Ultra Ball','chronicles_key_ultra.webp'],
 ['Key4','Master Ball','chronicles_key_master.webp'],
 ['Key6','Medallones','chronicles_medallion_weekly.webp'],
 ['Key5','Variocolor','chronicles_service_shiny-random.webp']
];
const guaranteeLimits={UC:5,R:10,UR:25,S:50,SR:100};
function guaranteeCounters(value){
    try{return typeof value==='string'?JSON.parse(value)||{}:value||{};}catch{return {};}
}
function PasswordReveal({account,saved,onSaved}) {
    const field=useRef(null);
    const [copyStatus,setCopyStatus]=useState('');
    async function copyPassword(){
        try {
            if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');
            await navigator.clipboard.writeText(account.initialPassword);
            setCopyStatus('Contraseña copiada. Guárdala en privado antes de cerrar.');
        } catch {
            field.current?.focus();field.current?.select();
            setCopyStatus('Contraseña seleccionada. Usa Ctrl+C o la opción de copiar de tu dispositivo.');
        }
    }
    return <div className="row g-3">
        <p>Usuario: <strong>{account.username}</strong></p>
        <div className="form-group"><label htmlFor="initial-account-password">Contraseña inicial (solo se muestra ahora)</label>
        <input ref={field} id="initial-account-password" readOnly value={account.initialPassword} autoComplete="off" onFocus={e=>e.target.select()}/></div>
        <div><button type="button" className="btn-confirm" onClick={copyPassword}>Copiar contraseña</button></div>
        {copyStatus&&<p role="status">{copyStatus}</p>}
        <p>Entrégala en privado y cámbiala al iniciar sesión.</p>
        <label className="d-flex align-items-center gap-2"><input type="checkbox" style={{width:'auto',flexShrink:0}} checked={saved} onChange={e=>onSaved(e.target.checked)}/> He guardado la contraseña.</label>
    </div>;
}
export default function AdminUsers() {
    const [search,setSearch]=useState(''),[role,setRole]=useState('all'),[loadError,setLoadError]=useState('');
    const [users, setUsers] = useState([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [modalBusy, setModalBusy] = useState(false);
    const [modalError, setModalError] = useState('');
    const [discordTarget,setDiscordTarget]=useState(null),[discordId,setDiscordId]=useState(''),[discordConfirm,setDiscordConfirm]=useState('');
    const [createOpen,setCreateOpen]=useState(false),[newAccount,setNewAccount]=useState({username:'',rol:'entrenador',discordid:''}),[created,setCreated]=useState(null);
    const [minecraftTarget,setMinecraftTarget]=useState(null),[minecraftName,setMinecraftName]=useState(''),[minecraftUuid,setMinecraftUuid]=useState(''),[minecraftConfirm,setMinecraftConfirm]=useState(''),[minecraftReason,setMinecraftReason]=useState('');
    const [passwordTarget,setPasswordTarget]=useState(null),[passwordResult,setPasswordResult]=useState(null),[passwordConfirm,setPasswordConfirm]=useState(''),[passwordReason,setPasswordReason]=useState(''),[passwordSaved,setPasswordSaved]=useState(false);
    const [resetTarget,setResetTarget]=useState(null),[resetPreview,setResetPreview]=useState(null),[resetConfirm,setResetConfirm]=useState(''),[resetReason,setResetReason]=useState(''),[notice,setNotice]=useState('');
    const adminUrl=ENV.REACT_APP_BACKEND_URL+'/api/admin/users';
    const credentials={withCredentials:true};
    useEffect(() => { setModalError(''); }, [isModalOpen, deleteTarget]);
    
    const originalForm=useRef(null);
    const [formData, setFormData] = useState({
        id: null, username: '', rol: 'entrenador', pokedolares: 0, pokecoins: 0,
        Key1: 0, Key2: 0, Key3: 0, Key4: 0, Key5: '0', Key6: '0'
    });

    const fetchUsers = async () => {
        try {
            const res = await axios.get(`${ENV.REACT_APP_BACKEND_URL}/api/admin/users`, {
                withCredentials: true
            });
            setUsers(res.data);setLoadError('');
        } catch (error) {
            setLoadError(error.response?.data?.message||'No se pudo cargar usuarios.');
        }
    };

    useEffect(() => {
        fetchUsers();
    }, []);

    const openEditModal = (user) => {
        const original={...user,rol:user.rol==='usuario'?'entrenador':user.rol,...Object.fromEntries(['pokedolares','pokecoins','Key1','Key2','Key3','Key4','Key5','Key6'].map(k=>[k,String(user[k]??'0')]))};
        originalForm.current=original;
        setFormData(original);
        setIsModalOpen(true);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (modalBusy) return;
        setModalBusy(true); setModalError('');
        try {
            const expected=Object.fromEntries(['rol','pokedolares','pokecoins','Key1','Key2','Key3','Key4'].map(k=>[k,originalForm.current[k]]));
            const tokenChanges=Object.fromEntries(['Key5','Key6'].filter(k=>String(formData[k])!==String(originalForm.current[k])).map(k=>[k,{expected:String(originalForm.current[k]),value:String(formData[k])}]));
            await axios.post(`${ENV.REACT_APP_BACKEND_URL}/api/admin/users/update`, {...formData,expected,tokenChanges}, {
                withCredentials: true
            });
            setIsModalOpen(false);
            fetchUsers();
        } catch (error) {
            setModalError(error.response?.data?.message || 'Error al guardar');
        } finally { setModalBusy(false); }
    };

    const confirmDelete = async () => {
        if (modalBusy) return;
        setModalBusy(true); setModalError('');
        try {
            await axios.delete(`${ENV.REACT_APP_BACKEND_URL}/api/admin/users/${deleteTarget.id}/${deleteTarget.username}`, {
                withCredentials: true
            });
            setDeleteTarget(null);
            fetchUsers();
        } catch (error) {
            setModalError(error.response?.data?.message || 'Error al eliminar');
        } finally { setModalBusy(false); }
    };

    function openCreate(){
        setModalError('');setCreated(null);setPasswordSaved(false);setNewAccount({username:'',rol:'entrenador',discordid:''});setCreateOpen(true);
    }
    function closeCreate(){if(created&&!passwordSaved)return;setCreateOpen(false);setCreated(null);setPasswordSaved(false);setModalError('');}
    async function submitCreate(e){
        e.preventDefault();if(modalBusy||created)return;
        setModalBusy(true);setModalError('');
        try{const r=await axios.post(adminUrl+'/create',{...newAccount,discordid:newAccount.rol==='administrador'?null:newAccount.discordid.trim()||null},credentials);
          setCreated(r.data);fetchUsers();}
        catch(e){setModalError(e.response?.data?.message||'No se pudo crear. Comprueba la lista antes de repetir.');}
        finally{setModalBusy(false);}
    }
    function openMinecraft(u){
        setMinecraftTarget(u);setMinecraftName(u.minecraftuser??'');setMinecraftUuid(u.minecraftuuid??'');setMinecraftConfirm('');setMinecraftReason('');setModalError('');
    }
    async function submitMinecraft(e){
        e.preventDefault();if(modalBusy||minecraftConfirm!==minecraftTarget.username||minecraftReason.trim().length<5)return;
        setModalBusy(true);setModalError('');
        try{
            const r=await axios.post(adminUrl+'/'+minecraftTarget.id+'/minecraft',{minecraftuser:minecraftName,minecraftuuid:minecraftUuid,confirm:minecraftConfirm,reason:minecraftReason.trim(),expected:{minecraftuser:minecraftTarget.minecraftuser??null,minecraftuuid:minecraftTarget.minecraftuuid??null}},credentials);
            setNotice('Minecraft actualizado: '+r.data.username+'. Nueva vinculación pendiente de verificar. '+r.data.pendingLines+' premios o líneas de pedido pendientes conservados.');setMinecraftTarget(null);fetchUsers();
        }catch(e){setModalError(e.response?.data?.message||'No se pudo confirmar el cambio. Actualiza la lista antes de repetir.');}
        finally{setModalBusy(false);}
    }
    function openPasswordReset(u){
        setPasswordTarget(u);setPasswordResult(null);setPasswordConfirm('');setPasswordReason('');setPasswordSaved(false);setModalError('');
    }
    function closePasswordReset(){
        if(passwordResult&&!passwordSaved)return;
        setPasswordTarget(null);setPasswordResult(null);setPasswordSaved(false);setPasswordConfirm('');setPasswordReason('');setModalError('');
    }
    async function submitPasswordReset(e){
        e.preventDefault();if(modalBusy||passwordResult||passwordConfirm!==passwordTarget.username||passwordReason.trim().length<5)return;
        setModalBusy(true);setModalError('');
        try{
            const r=await axios.post(adminUrl+'/'+passwordTarget.id+'/password-reset',{confirm:passwordConfirm,reason:passwordReason.trim()},credentials);
            setPasswordResult(r.data);setPasswordSaved(false);
            setNotice('Contraseña restablecida: '+r.data.username+'.');
        } catch(e){setModalError(e.response?.data?.message||'No se recibió la contraseña. Si se aplicó el cambio, puedes restablecerla otra vez.');}
        finally{setModalBusy(false);}
    }
    function openDiscord(u){setDiscordTarget(u);setDiscordId('');setDiscordConfirm('');setModalError('');}
    async function submitDiscord(e){
      e.preventDefault();if(modalBusy)return;setModalBusy(true);setModalError('');
      try{await axios.post(adminUrl+'/'+discordTarget.id+'/discord',{discordid:discordId.trim(),confirm:discordConfirm},credentials);setDiscordTarget(null);fetchUsers();}
      catch(e){setModalError(e.response?.data?.message||'No se pudo asociar Discord.');}
      finally{setModalBusy(false);}
    }
    async function openReset(u){
        setResetTarget(u);setResetPreview(null);setResetConfirm('');setResetReason('');setModalError('');setModalBusy(true);
        try{const r=await axios.get(adminUrl+'/'+u.id+'/reset',credentials);setResetPreview(r.data);}
        catch(e){setModalError(e.response?.data?.message||'No se pudo preparar el reinicio.');}
        finally{setModalBusy(false);}
    }
    async function submitReset(e){
        e.preventDefault();if(!resetPreview||modalBusy||resetConfirm!==resetPreview.username)return;
        setModalBusy(true);setModalError('');
        try{const r=await axios.post(adminUrl+'/'+resetTarget.id+'/reset',{confirm:resetConfirm,reason:resetReason,fingerprint:resetPreview.fingerprint},credentials);
          setNotice('Progreso reiniciado: '+r.data.username+'. Registro '+r.data.resetId);setResetTarget(null);setResetPreview(null);fetchUsers();}
        catch(e){setModalError(e.response?.data?.message||'Resultado no confirmado. Actualiza la lista antes de repetir.');setResetPreview(null);}
        finally{setModalBusy(false);}
    }
    const filtered=users.filter(u=>(role==='all'||(u.rol==='usuario'?'entrenador':u.rol)===role)&&(!search||[u.username,u.minecraftuser,u.discordid,u.id].some(v=>String(v??'').toLowerCase().includes(search.toLowerCase()))));
    const paging=usePanelPagination(filtered,20,search+'|'+role);
    return (
        <div className="home-ct admin-chronicles-page admin-responsive admin-users-page chron-panel-scroll-page d-flex flex-column align-items-center mt-4">
            <div className="home-menu chron-panel-wide p-2 p-sm-3 p-lg-4 admin-streak-ct">
                <header className="ac-header"><div><h2>ADMINISTRACIÓN DE USUARIOS</h2><p>{users.length} cuentas registradas</p></div><div className="ac-header-actions d-flex flex-wrap gap-2"><Link to="/admin/gacha?tab=history" className="ac-button"><FaHistory/> Historial de jugadores</Link><button type="button" className="ac-button" onClick={openCreate}>＋ Añadir usuario</button></div></header>
                {loadError&&<p role="alert" className="ac-error">{loadError}</p>}{notice&&<p role="status">{notice}</p>}
                <div className="ac-filters"><label>Buscar usuario<div className="chron-panel-search"><FaSearch aria-hidden="true"/><input placeholder="Usuario, Minecraft o Discord" value={search} onChange={e=>setSearch(e.target.value)}/></div></label><label>Rol<select value={role} onChange={e=>setRole(e.target.value)}><option value="all">Todos</option><option value="administrador">Administrador</option><option value="entrenador">Entrenador</option></select></label><span className="ac-muted">{filtered.length} resultados</span></div>
                <p className="admin-table-hint">
                    Desliza la tabla horizontalmente para ver todos los datos.
                </p>
                <div className="table-container chron-panel-panel-scroll" ref={paging.ref} role="region" aria-label="Tabla de usuarios, desplazable horizontalmente" tabIndex={0}>
                    <table className="admin-users-table">
                        <thead>
                            <tr>
                                <th scope="col">Usuario / Minecraft</th>
                                <th scope="col">Rol</th>
                                <th scope="col">Monedero</th>
                                <th scope="col">Llaves y medallones</th>
                                <th scope="col">Login diario</th>
                                <th scope="col">Gachapones</th>
                                <th scope="col">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {paging.visible.map((u) => (
                                <tr key={u.id}>
                                    <td><div className="ac-item"><MinecraftAvatar uuid={u.minecraftuuid}/><div><strong>{u.username}</strong><small>MC: {u.minecraftuser||'Sin vincular'}{u.minecraftuser&&(' · '+(Number(u.minecraft_verified)?'Verificado':'Pendiente de verificar'))}</small><small title={u.discordid||''}>ID {u.id} · Discord {u.discordid||'—'}</small></div></div></td>
                                    <td><span className={"ac-role "+(u.rol==="administrador"?"ac-role-admin":"")}>{u.rol==='usuario'?'entrenador':u.rol}</span></td>
                                    <td><div className="chron-panel-wallet"><span className="ac-pd">{fmt(u.pokedolares)} PD</span><span className="ac-pc">{fmt(u.pokecoins)} PC</span>{!Number(u.wallet_linked)&&<small>Sin monedero vinculado</small>}</div></td>
                                    <td><div className="chron-panel-token-grid">{tokens.map(([key,label,art])=><span className="chron-panel-token" key={key} title={label}><img src={'/img/shops/artwork/'+art} alt="" loading="lazy"/><span><small>{label}</small><strong>{fmt(u[key])}</strong></span></span>)}</div></td>
                                    <td><div className="chron-panel-user-streak"><strong>{fmt(u.streak_days)} días</strong><small>Reclamados: {fmt(u.streak_claimed)}</small><small>Sin reclamar: {fmt(Math.max(0,Number(u.streak_days)-Number(u.streak_claimed)))}</small><small>Último acceso: {u.last_visit||'—'}</small></div></td>
                                    <td><div className="chron-panel-user-streak"><strong>{fmt(u.weekly_total)} tiradas</strong><small>Garantía SSR: {fmt(u.weekly_progress)}/80</small><progress max={80} value={Math.min(80,Number(u.weekly_progress)||0)} aria-label="Garantía SSR"/><small>{fmt(u.item_openings)} aperturas de objetos</small><details><summary>Otras garantías</summary>{Object.entries(guaranteeLimits).map(([rank,max])=><small key={rank}>{rank}: {fmt(guaranteeCounters(u.weekly_counters)[rank]??0)}/{max}</small>)}</details></div></td>
                                    <td>
                                        <div className="actions">
                                            <button className="btn-edit" onClick={() => openEditModal(u)}>Editar</button>
                                            {u.rol!=='administrador'&&!u.discordid&&!u.minecraftuuid&&<button type="button" className="btn-edit" onClick={()=>openDiscord(u)}>Asignar Discord</button>}
                                            {u.rol!=='administrador'&&<button type="button" className="btn-edit" title={u.reset_enabled?'Reiniciar toda la actividad del entrenador':u.reset_reason||'Reinicio no disponible'} disabled={!u.reset_enabled} onClick={()=>openReset(u)}>Reiniciar progreso</button>}
                                            {u.rol!=='administrador'&&u.discordid&&<button type="button" className="btn-edit" title={u.relink_enabled?'Cambiar nombre y UUID de Minecraft':u.relink_reason||'Cambio de Minecraft no disponible'} disabled={!u.relink_enabled} onClick={()=>openMinecraft(u)}>Minecraft</button>}
                                            {u.rol!=='administrador'&&<button type="button" className="btn-edit" title={u.password_reason||"Restablecer contraseña sin tocar el progreso"} disabled={u.password_enabled!==true} onClick={()=>openPasswordReset(u)}>Contraseña</button>}
                                            <button className="btn-delete" disabled={u.delete_enabled!==true} title={u.delete_reason||'Eliminar cuenta sin historial ni vínculos'} onClick={() => setDeleteTarget(u)}>Eliminar</button>
                                        </div>
                                        {((u.rol!=='administrador'&&!u.reset_enabled)||(u.rol!=='administrador'&&u.discordid&&!u.relink_enabled)||(u.rol!=='administrador'&&!u.password_enabled)||!u.delete_enabled)&&
                                          <details className="chron-panel-action-restrictions">
                                            <summary>¿Por qué hay acciones bloqueadas?</summary>
                                            <ul>
                                              {u.rol!=='administrador'&&!u.reset_enabled&&<li><strong>Reiniciar progreso:</strong> {u.reset_reason||'No disponible.'}</li>}
                                              {u.rol!=='administrador'&&u.discordid&&!u.relink_enabled&&<li><strong>Minecraft:</strong> {u.relink_reason||'No disponible.'}</li>}
                                              {u.rol!=='administrador'&&!u.password_enabled&&<li><strong>Contraseña:</strong> {u.password_reason||'No disponible.'}</li>}
                                              {!u.delete_enabled&&<li><strong>Eliminar:</strong> {u.delete_reason||'No disponible.'}</li>}
                                            </ul>
                                          </details>}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <PanelPagination paging={paging} total={filtered.length} label="usuarios"/>
            </div>

            {/* MODAL DE EDICIÓN */}
            {isModalOpen && (
                <ChroniclesModal title={`Editar Usuario: ${formData.username}`} onClose={() => setIsModalOpen(false)} size="wide" busy={modalBusy} onSubmit={handleSave}
                    footer={<>
<button disabled={modalBusy} type="button" className="btn-cancel" onClick={() => setIsModalOpen(false)}>Cancelar</button>
                                <button disabled={modalBusy} type="submit" className="btn-confirm">Guardar Cambios</button>
                    </>}>
<div className="row g-2 g-md-3">
<p className="col-12 chron-panel-readonly-note">{Number(formData.wallet_linked)?'Edita el saldo disponible de llaves, medallones y tickets. No se modifican las compras semanales, la racha ni las garantías.':'Cuenta sin monedero: solo se puede modificar el rol.'}</p>
{modalError && <p className="chronicles-modal-error" role="alert">{modalError}</p>}
<div className="col-12 col-sm-6 form-group">
                                <label htmlFor="admin-users-username">Usuario (No editable)</label>
                                <input id="admin-users-username" type="text" value={formData.username} readOnly style={{ opacity: 0.6, cursor: 'not-allowed' }} />
                            </div>

                            <div className="col-12 col-sm-6 form-group">
                                <label htmlFor="admin-users-role">Rol</label>
                                <select id="admin-users-role" className="form-select bg-dark text-white border-secondary" disabled={formData.role_edit_enabled===false} value={formData.rol} onChange={(e) => setFormData({...formData, rol: e.target.value})}>
                                    <option value="entrenador">Entrenador</option>
                                    <option value="administrador">Administrador</option>
                                </select>
                                {formData.role_edit_enabled===false&&<small className="ac-muted">No puedes cambiar tu propio rol.</small>}
                            </div>

                            <div className="col-12 col-sm-6 form-group">
                                <label htmlFor="admin-users-pokedolares">PokéDólares</label>
                                <input id="admin-users-pokedolares" type="number" disabled={!Number(formData.wallet_linked)} value={formData.pokedolares} onChange={(e) => setFormData({...formData, pokedolares: e.target.value})} />
                            </div>

                            <div className="col-12 col-sm-6 form-group">
                                <label htmlFor="admin-users-pokecoins">PokéCoins</label>
                                <input id="admin-users-pokecoins" type="number" disabled={!Number(formData.wallet_linked)} value={formData.pokecoins} onChange={(e) => setFormData({...formData, pokecoins: e.target.value})} />
                            </div>

                            <div className="col-6 col-lg-3 form-group">
                                <label htmlFor="admin-users-key1">Llave PokeBall</label>
                                <input id="admin-users-key1" type="number" disabled={!Number(formData.wallet_linked)} value={formData.Key1} onChange={(e) => setFormData({...formData, Key1: e.target.value})} />
                            </div>
                            <div className="col-6 col-lg-3 form-group">
                                <label htmlFor="admin-users-key2">Llave Super Ball</label>
                                <input id="admin-users-key2" type="number" disabled={!Number(formData.wallet_linked)} value={formData.Key2} onChange={(e) => setFormData({...formData, Key2: e.target.value})} />
                            </div>
                            <div className="col-6 col-lg-3 form-group">
                                <label htmlFor="admin-users-key3">Llave Ultra Ball</label>
                                <input id="admin-users-key3" type="number" disabled={!Number(formData.wallet_linked)} value={formData.Key3} onChange={(e) => setFormData({...formData, Key3: e.target.value})} />
                            </div>
                            <div className="col-6 col-lg-3 form-group">
                                <label htmlFor="admin-users-key4">Llave Master Ball</label>
                                <input id="admin-users-key4" type="number" disabled={!Number(formData.wallet_linked)} value={formData.Key4} onChange={(e) => setFormData({...formData, Key4: e.target.value})} />
                            </div>
                            {[['Key6','Medallones oníricos'],['Key5','Tickets variocolor']].map(([key,label])=><div key={key} className="col-12 col-sm-6 form-group">
                                <label htmlFor={'admin-users-'+key}>{label}</label>
                                <input id={'admin-users-'+key} type="text" inputMode="numeric" pattern="[0-9]+" maxLength={20} required disabled={!Number(formData.wallet_linked)} value={formData[key]} onChange={e=>setFormData({...formData,[key]:e.target.value})}/>
                            </div>)}
</div>
                </ChroniclesModal>
            )}

            {createOpen&&<ChroniclesModal title={created?'Cuenta creada':'Añadir usuario'} size="normal" busy={modalBusy} dismissible={!created} onClose={closeCreate} onSubmit={created?undefined:submitCreate}
              footer={created?<button type="button" className="btn-confirm" disabled={!passwordSaved||modalBusy} onClick={closeCreate}>Cerrar</button>:<><button type="button" className="btn-cancel" disabled={modalBusy} onClick={closeCreate}>Cancelar</button><button type="submit" className="btn-confirm" disabled={modalBusy}>Crear cuenta</button></>}>
              {modalError&&<p role="alert" className="chronicles-modal-error">{modalError}</p>}
              {created?<PasswordReveal account={created} saved={passwordSaved} onSaved={setPasswordSaved}/>:<div className="row g-3">
                <div className="form-group"><label htmlFor="new-account-name">Usuario</label><input id="new-account-name" value={newAccount.username} minLength={3} maxLength={50} required autoComplete="off" onChange={e=>setNewAccount({...newAccount,username:e.target.value})}/></div>
                <div className="form-group"><label htmlFor="new-account-role">Rol</label><select id="new-account-role" value={newAccount.rol} onChange={e=>setNewAccount({...newAccount,rol:e.target.value,discordid:e.target.value==='administrador'?'':newAccount.discordid})}><option value="entrenador">Entrenador</option><option value="administrador">Administrador</option></select></div>
                {newAccount.rol==='entrenador'&&<div className="form-group"><label htmlFor="new-account-discord">Discord ID (opcional)</label><input id="new-account-discord" inputMode="numeric" pattern="[0-9]{15,22}" value={newAccount.discordid} onChange={e=>setNewAccount({...newAccount,discordid:e.target.value})}/><small>Usa únicamente el ID del jugador confirmado por administración. Esto no verifica Minecraft.</small></div>}
                <p className="chron-panel-readonly-note">Minecraft quedará sin vincular. La contraseña inicial será aleatoria y privada.</p>
              </div>}
            </ChroniclesModal>}
            {minecraftTarget&&<ChroniclesModal title={'Cambiar Minecraft: '+minecraftTarget.username} size="normal" busy={modalBusy} onClose={()=>setMinecraftTarget(null)} onSubmit={submitMinecraft}
                footer={<><button type="button" className="btn-cancel" disabled={modalBusy} onClick={()=>setMinecraftTarget(null)}>Cancelar</button><button type="submit" className="btn-confirm" disabled={modalBusy||minecraftConfirm!==minecraftTarget.username||minecraftReason.trim().length<5}>Guardar y desvincular</button></>}>
                {modalError&&<p role="alert" className="chronicles-modal-error">{modalError}</p>}
                <div className="row g-3">
                    <p>La verificación anterior quedará revocada. El jugador debe verificar la nueva cuenta en Minecraft. Su Discord, contraseña web, saldos, historial y límites se conservan; las entregas pendientes esperan la nueva verificación.</p>
                    <div className="form-group"><label htmlFor="relink-name">Nuevo nombre de Minecraft</label><input id="relink-name" autoComplete="off" required minLength={3} maxLength={16} pattern="[A-Za-z0-9_]{3,16}" value={minecraftName} onChange={e=>setMinecraftName(e.target.value)}/></div>
                    <div className="form-group"><label htmlFor="relink-uuid">Nuevo UUID de Minecraft</label><input id="relink-uuid" autoComplete="off" required minLength={32} maxLength={36} value={minecraftUuid} onChange={e=>setMinecraftUuid(e.target.value)}/></div>
                    <div className="form-group"><label htmlFor="relink-confirm">Escribe {minecraftTarget.username} para confirmar</label><input id="relink-confirm" required autoComplete="off" value={minecraftConfirm} onChange={e=>setMinecraftConfirm(e.target.value)}/></div>
                    <div className="form-group"><label htmlFor="relink-reason">Motivo del cambio</label><input id="relink-reason" required minLength={5} maxLength={200} value={minecraftReason} onChange={e=>setMinecraftReason(e.target.value)}/></div>
                    <p className="chron-panel-readonly-note">Si hay entregas en curso o en revisión, resuélvelas antes de cambiar la cuenta. Las entregas ya realizadas en Minecraft no se trasladan.</p>
                </div>
            </ChroniclesModal>}
            {passwordTarget&&<ChroniclesModal title={passwordResult?'Contraseña restablecida':'Restablecer contraseña: '+passwordTarget.username} size="normal" busy={modalBusy} dismissible={!passwordResult} onClose={closePasswordReset} onSubmit={passwordResult?undefined:submitPasswordReset}
                footer={passwordResult?<button type="button" className="btn-confirm" disabled={!passwordSaved||modalBusy} onClick={closePasswordReset}>Cerrar</button>:<><button type="button" className="btn-cancel" disabled={modalBusy} onClick={closePasswordReset}>Cancelar</button><button type="submit" className="btn-confirm" disabled={modalBusy||passwordConfirm!==passwordTarget.username||passwordReason.trim().length<5}>Restablecer contraseña</button></>}>
                {modalError&&<p role="alert" className="chronicles-modal-error">{modalError}</p>}
                {passwordResult?<PasswordReveal account={passwordResult} saved={passwordSaved} onSaved={setPasswordSaved}/>:<div className="row g-3">
                    <p>La contraseña anterior y las sesiones existentes dejarán de ser válidas. El progreso, los saldos y las vinculaciones se conservan.</p>
                    <div className="form-group"><label htmlFor="password-reset-confirm">Escribe {passwordTarget.username} para confirmar</label><input id="password-reset-confirm" autoComplete="off" required value={passwordConfirm} onChange={e=>setPasswordConfirm(e.target.value)}/></div>
                    <div className="form-group"><label htmlFor="password-reset-reason">Motivo</label><input id="password-reset-reason" required minLength={5} maxLength={200} value={passwordReason} onChange={e=>setPasswordReason(e.target.value)}/></div>
                </div>}
            </ChroniclesModal>}
            {discordTarget&&<ChroniclesModal title={'Asignar Discord: '+discordTarget.username} size="normal" busy={modalBusy} onClose={()=>setDiscordTarget(null)} onSubmit={submitDiscord}
                footer={<><button type="button" className="btn-cancel" onClick={()=>setDiscordTarget(null)} disabled={modalBusy}>Cancelar</button><button type="submit" className="btn-confirm" disabled={modalBusy||discordConfirm!==discordTarget.username}>Asignar</button></>}>
                {modalError&&<p role="alert" className="chronicles-modal-error">{modalError}</p>}
                <div className="row g-3"><p>Comprueba primero que este ID pertenece al jugador. Solo se crea su monedero a cero; Minecraft seguirá sin verificar.</p>
                  <label htmlFor="assign-discord-id">Discord ID</label><input id="assign-discord-id" inputMode="numeric" pattern="[0-9]{15,22}" required value={discordId} onChange={e=>setDiscordId(e.target.value)}/>
                  <label htmlFor="assign-discord-confirm">Escribe {discordTarget.username}</label><input id="assign-discord-confirm" required value={discordConfirm} onChange={e=>setDiscordConfirm(e.target.value)}/>
                </div>
            </ChroniclesModal>}
            {resetTarget&&<ChroniclesModal title={'Reiniciar progreso: '+resetTarget.username} size="normal" busy={modalBusy} onClose={()=>setResetTarget(null)} onSubmit={submitReset}
              footer={<><button type="button" className="btn-cancel" disabled={modalBusy} onClick={()=>setResetTarget(null)}>Cancelar</button><button type="submit" className="btn-confirm-delete" disabled={modalBusy||!resetPreview||resetConfirm!==resetPreview.username||resetReason.trim().length<5}>Reiniciar jugador</button></>}>
              {modalError&&<p role="alert" className="chronicles-modal-error">{modalError}</p>}
              {!resetPreview&&!modalError&&<p>Comprobando monedero, historial y entregas…</p>}
              {resetPreview&&<div className="row g-3">
                 <p>Los saldos, garantías, recompensas, racha, favoritos y límites quedarán a cero. La cuenta, contraseña y vinculaciones se conservan. Se archivan pedidos; <strong>las entregas de Minecraft ya realizadas no se deshacen.</strong> Comprueba que tienes un respaldo y que el bot y los procesos de entrega están detenidos antes de confirmar.</p>
                 <p>{resetPreview.summary.orders} pedidos · {resetPreview.summary.rolls} lotes de tiradas · {resetPreview.summary.claims} recompensas diarias · {resetPreview.summary.cart} filas de carrito.</p>
                 <label htmlFor="reset-name">Escribe {resetPreview.username} para confirmar</label><input id="reset-name" autoComplete="off" value={resetConfirm} required onChange={e=>setResetConfirm(e.target.value)}/>
                 <label htmlFor="reset-reason">Motivo</label><input id="reset-reason" minLength={5} maxLength={200} required value={resetReason} onChange={e=>setResetReason(e.target.value)}/>
              </div>}
            </ChroniclesModal>}
            {/* MODAL DE ELIMINAR */}
            {deleteTarget !== null && (
                <ChroniclesModal title="¿Eliminar Usuario?" onClose={() => setDeleteTarget(null)} size="small" busy={modalBusy}
                    footer={<>
<button disabled={modalBusy} className="btn-cancel" onClick={() => setDeleteTarget(null)}>Cancelar</button>
                            <button disabled={modalBusy} className="btn-confirm-delete" onClick={confirmDelete}>Sí, eliminar</button>
                    </>}>
{modalError && <p className="chronicles-modal-error" role="alert">{modalError}</p>}
<p>¿Estás seguro de que quieres borrar a <strong>{deleteTarget.username}</strong>? Solo se admite para cuentas sin vincular y sin historial; quedará registrada en auditoría.</p>
                </ChroniclesModal>
            )}
        </div>
    );
}