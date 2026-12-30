import { useEffect, useState } from 'react';
import MinecraftAvatar from '../components/MinecraftAvatar.jsx';
import { Link } from 'react-router-dom';
import axios from 'axios';
import {
    FaUser, FaDiscord, FaWallet, FaCoins, FaKey, FaShieldAlt,
    FaEye, FaEyeSlash, FaSyncAlt, FaCheckCircle
} from 'react-icons/fa';
import { TbBrandMinecraft } from 'react-icons/tb';
import { ENV } from '../utils/env.js';
import '../styles/Account.scss';
import '../styles/AccountShiny.scss';

const authUrl = `${ENV.REACT_APP_BACKEND_URL}/api/auth`;
const keyTypes = [
    { field: 'Key1', name: 'Poke Ball', color: 'poke' },
    { field: 'Key2', name: 'Super Ball', color: 'super' },
    { field: 'Key3', name: 'Ultra Ball', color: 'ultra' },
    { field: 'Key4', name: 'Master Ball', color: 'master' },
    { field: 'Key5', name: 'Llaves shiny', color: 'shiny' },
    { field: 'Key6', name: 'Medallones Oníricos', color: 'weekly' }
];
const walletMessages = {
    unlinked: 'Vincula tu cuenta de Discord para consultar el monedero.',
    missing: 'Todavía no hay un monedero asociado a tu cuenta.',
    ambiguous: 'No se pudo identificar tu monedero. Contacta con un administrador.'
};
const emptyPasswords = { currentPassword: '', newPassword: '', confirmPassword: '' };

const formatAmount = (value) => {
    if (value === null || value === undefined || !/^-?\d+$/.test(String(value))) return '—';
    return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};

const formatDate = (value) => {
    if (!value) return 'Sin registro';
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : 'Sin registro';
};

function PasswordField({ name, label, value, onChange, autoComplete, disabled }) {
    const [visible, setVisible] = useState(false);
    return (
        <div className="account-password-field">
            <label htmlFor={`account-${name}`}>{label}</label>
            <div className="account-password-input">
                <input
                    id={`account-${name}`}
                    name={name}
                    type={visible ? 'text' : 'password'}
                    autoComplete={autoComplete}
                    value={value}
                    onChange={onChange}
                    disabled={disabled}
                    required
                    maxLength={200}
                />
                <button
                    type="button"
                    className="account-password-toggle"
                    aria-label={`${visible ? 'Ocultar' : 'Mostrar'} ${label.toLowerCase()}`}
                    aria-pressed={visible}
                    disabled={disabled}
                    onClick={() => setVisible((previous) => !previous)}
                >
                    {visible ? <FaEyeSlash aria-hidden="true" /> : <FaEye aria-hidden="true" />}
                </button>
            </div>
        </div>
    );
}

export default function Account() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [sessionExpired, setSessionExpired] = useState(false);
    const [refresh, setRefresh] = useState(0);
    const [passwords, setPasswords] = useState(emptyPasswords);
    const [saving, setSaving] = useState(false);
    const [passwordError, setPasswordError] = useState('');
    const [passwordChanged, setPasswordChanged] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setLoadError('');
        setSessionExpired(false);

        axios.get(`${authUrl}/account`, { withCredentials: true, signal: controller.signal })
            .then(({ data: response }) => {
                if (!controller.signal.aborted) setData(response);
            })
            .catch((error) => {
                if (controller.signal.aborted) return;
                setData(null);
                setSessionExpired(error.response?.status === 401);
                setLoadError(error.response?.data?.message || 'No se pudieron cargar los datos de tu cuenta.');
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [refresh]);

    const updatePassword = (event) => {
        const { name, value } = event.target;
        setPasswords((previous) => ({ ...previous, [name]: value }));
        setPasswordError('');
    };

    const handlePasswordChange = async (event) => {
        event.preventDefault();
        if (saving || passwordChanged) return;
        setPasswordError('');

        const { currentPassword, newPassword, confirmPassword } = passwords;
        if (!currentPassword || !newPassword || !confirmPassword) {
            setPasswordError('Completa los tres campos.');
            return;
        }
        if (Array.from(newPassword).length < 15 || new TextEncoder().encode(newPassword).length > 72) {
            setPasswordError('La nueva contraseña debe tener al menos 15 caracteres y no superar los 72 bytes.');
            return;
        }
        if (newPassword !== confirmPassword) {
            setPasswordError('Las nuevas contraseñas no coinciden.');
            return;
        }
        if (newPassword === currentPassword) {
            setPasswordError('La nueva contraseña debe ser diferente de la actual.');
            return;
        }

        setSaving(true);
        try {
            await axios.put(`${authUrl}/password`, passwords, { withCredentials: true });
            setPasswords(emptyPasswords);
            localStorage.removeItem('user');
            setData(null);
            setPasswordChanged(true);
        } catch (error) {
            setPasswordError(error.response?.data?.message || 'No se pudo cambiar la contraseña.');
            if (error.response?.status === 401) {
                setSessionExpired(true);
                setLoadError('Tu sesión ha caducado. Inicia sesión de nuevo.');
                setData(null);
            }
        } finally {
            setSaving(false);
        }
    };

    const user = data?.user;
    const wallet = data?.wallet;

    return (
        <div className="home-ct account-page d-flex flex-column align-items-center mt-4">
            <div className="home-menu col-12 col-xl-11 col-xxl-10 p-2 p-sm-3 p-lg-4">
                <header className="account-heading">
                    <div>
                        <h2>MI CUENTA</h2>
                        <p>Consulta tus datos, monedero y seguridad.</p>
                    </div>
                    {!passwordChanged && !sessionExpired && (
                        <button
                            type="button"
                            className="account-refresh"
                            disabled={loading || saving}
                            onClick={() => setRefresh(previous => previous + 1)}
                        >
                            <FaSyncAlt aria-hidden="true" /> Actualizar
                        </button>
                    )}
                </header>

                {passwordChanged ? (
                    <section className="account-card account-feedback" aria-live="polite">
                        <FaCheckCircle className="account-success-icon" aria-hidden="true" />
                        <h3>¡Contraseña actualizada!</h3>
                        <p>Tu contraseña se ha cambiado correctamente. Inicia sesión con la nueva contraseña.</p>
                        <Link className="account-primary-button" to="/login" replace>INICIAR SESIÓN</Link>
                    </section>
                ) : loading ? (
                    <div className="account-card account-feedback" role="status">Cargando tus datos...</div>
                ) : loadError ? (
                    <section className="account-card account-feedback">
                        <p role="alert">{loadError}</p>
                        {sessionExpired ? (
                            <Link className="account-primary-button" to="/login" replace>INICIAR SESIÓN</Link>
                        ) : (
                            <button type="button" className="account-primary-button" onClick={() => setRefresh(previous => previous + 1)}>REINTENTAR</button>
                        )}
                    </section>
                ) : user && (
                    <div className="account-grid">
                        <section className="account-card">
                            <h3><FaUser aria-hidden="true" /> INFORMACIÓN PERSONAL</h3>
                            <div className="account-profile">
                                <MinecraftAvatar key={user.minecraftuuid || 'unlinked'} uuid={user.minecraftuuid} />
                                <div className="account-profile-text">
                                    <strong>{user.username || 'Usuario'}</strong>
                                    <span className={`account-role ${user.rol === 'administrador' ? 'account-role-admin' : ''}`}>
                                        {user.rol === 'administrador' ? 'Administrador' : user.rol === 'usuario' ? 'Entrenador' : user.rol || 'Sin rol'}
                                    </span>
                                </div>
                            </div>
                            <dl className="account-details">
                                <div><dt><TbBrandMinecraft aria-hidden="true" /> Usuario Minecraft</dt><dd>{user.minecraftuser || 'Sin vincular'}</dd></div>
                                <div><dt>UUID Minecraft</dt><dd className="account-identifier">{user.minecraftuuid || 'Sin vincular'}</dd></div>
                                <div><dt><FaDiscord aria-hidden="true" /> ID de Discord</dt><dd className="account-identifier">{user.discordid || 'Sin vincular'}</dd></div>
                                <div><dt>Última visita de temporada</dt><dd>{formatDate(user.last_login_date)}</dd></div>
                                <div><dt>Racha diaria</dt><dd>{formatAmount(user.current_streak)} días</dd></div>
                            </dl>
                        </section>

                        <section className="account-card">
                            <h3><FaWallet aria-hidden="true" /> MONEDERO VIRTUAL</h3>
                            {wallet ? (
                                <div className="account-wallet-grid">
                                    <div className="account-balance account-balance-dolares">
                                        <FaCoins aria-hidden="true" />
                                        <span>PokéDólares</span>
                                        <strong>{formatAmount(wallet.pokedolares)}</strong>
                                    </div>
                                    <div className="account-balance account-balance-coins">
                                        <FaCoins aria-hidden="true" />
                                        <span>PokéCoins</span>
                                        <strong>{formatAmount(wallet.pokecoins)}</strong>
                                    </div>
                                </div>
                            ) : <p className="account-notice">{walletMessages[data.walletStatus] || 'Monedero no disponible.'}</p>}
                            <p className="account-muted">Saldo vinculado a tu cuenta de Discord.</p>
                        </section>

                        <section className="account-card">
                            <h3><FaKey aria-hidden="true" /> LLAVES Y MEDALLONES</h3>
                            <div className="account-key-grid">
                                {keyTypes.map(({ field, name, color }) => (
                                    <div className={`account-key account-key-${color}`} key={field}>
                                         {field==='Key6'?<img className="account-shiny-icon" src="/img/shops/artwork/chronicles_medallion_weekly.webp" alt=""/>:field==='Key5'?<img className="account-shiny-icon" src="/img/shops/artwork/chronicles_service_shiny-random.webp" alt=""/>:<FaKey aria-hidden="true" />}
                                        <div><span>{name}</span><strong>{wallet ? formatAmount(wallet[field]) : '—'}</strong></div>
                                    </div>
                                ))}
                            </div>
                            <p className="account-muted">Utiliza tus llaves y medallones en el gachapón de la página de inicio.</p>
                        </section>

                        <section className="account-card">
                            <h3><FaShieldAlt aria-hidden="true" /> SEGURIDAD</h3>
                            <form className="account-password-form" onSubmit={handlePasswordChange}>
                                <PasswordField name="currentPassword" label="Contraseña actual" autoComplete="current-password" value={passwords.currentPassword} onChange={updatePassword} disabled={saving} />
                                <PasswordField name="newPassword" label="Nueva contraseña" autoComplete="new-password" value={passwords.newPassword} onChange={updatePassword} disabled={saving} />
                                <PasswordField name="confirmPassword" label="Confirmar nueva contraseña" autoComplete="new-password" value={passwords.confirmPassword} onChange={updatePassword} disabled={saving} />
                                <small className="account-muted">Al menos 15 caracteres y un máximo de 72 bytes. Al cambiarla tendrás que iniciar sesión de nuevo.</small>
                                {passwordError && <p className="account-error" role="alert">{passwordError}</p>}
                                <button className="account-primary-button" type="submit" disabled={saving}>
                                    {saving ? 'GUARDANDO...' : 'CAMBIAR CONTRASEÑA'}
                                </button>
                            </form>
                        </section>
                    </div>
                )}
            </div>
        </div>
    );
}
