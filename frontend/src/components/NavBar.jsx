import MinecraftAvatar from './MinecraftAvatar.jsx';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import '../styles/Navbar.scss';
import '../styles/AdminChronicles.scss';
import { useState, useEffect, useRef } from 'react';
import { FaUser, FaShoppingBag, FaShoppingCart, FaImage, FaGift, FaMapMarkerAlt, FaThLarge, FaArrowsAltV, FaBookOpen, FaHistory, FaChevronDown } from "react-icons/fa";
import { MdOutlineCatchingPokemon } from "react-icons/md";
import { GiBackpack } from "react-icons/gi";
import { CgPokemon } from "react-icons/cg";
import { TbBrandMinecraft } from "react-icons/tb";
import { RiAdminFill } from "react-icons/ri";
import { FiLogOut } from "react-icons/fi";
import axios from 'axios';
import { ENV } from '../utils/env.js';
import { SUPPORT_STORE } from '../utils/supportPacks.mjs';

const STORE_LINKS = [
    { code: 'server', name: 'Chronicles', Icon: FaBookOpen },
    { ...SUPPORT_STORE, Icon: FaGift },
    { code: 'pixelmon', name: 'Pixelmon', Icon: CgPokemon },
    { code: 'minecraft', name: 'Minecraft', Icon: TbBrandMinecraft },
    { code: 'backpacks', name: 'Sophisticated Backpacks', Icon: GiBackpack },
    { code: 'waystones', name: 'Waystones', Icon: FaMapMarkerAlt },
    { code: 'framedblocks', name: 'FramedBlocks', Icon: FaThLarge },
    { code: 'elevator', name: 'Elevator', Icon: FaArrowsAltV },
    { code: 'naturescompass', name: 'Nature’s Compass', Icon: FaMapMarkerAlt },
    { code: 'artifacts', name: 'Artifacts', Icon: FaGift }
];


export default function Navbar() {
    const navigate = useNavigate();
    const location = useLocation();
    const [scrolled, setScrolled] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const [desktopOpen, setDesktopOpen] = useState(null);
    const navRef = useRef(null);
    const [wallet, setWallet] = useState(null);
    const [account,setAccount]=useState(null);

    const userString = localStorage.getItem('user');
    let user = null;
    try {
        if (userString) user = JSON.parse(userString);
    } catch (e) {
        console.error("Error al leer el usuario", e);
    }

    const userId=user?.id;
    useEffect(()=>{
        if(!userId){setWallet(null);setAccount(null);return;}
        setAccount(null);
        let active=true,controller;
        const refresh=()=>{
            if(document.hidden)return;
            controller?.abort();
            controller=new AbortController();
            axios.get(`${ENV.REACT_APP_BACKEND_URL}/api/auth/account`,{withCredentials:true,signal:controller.signal})
                .then(r=>{if(active){setWallet(r.data?.wallet??null);setAccount(r.data?.user??null);}})
                .catch(e=>{if(active&&e.code!=='ERR_CANCELED'){setWallet(null);setAccount(null);}});
        };
        refresh();
        const timer=setInterval(refresh,60000);
        window.addEventListener('focus',refresh);
        window.addEventListener('chronicles:wallet-changed',refresh);
        return()=>{active=false;controller?.abort();clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('chronicles:wallet-changed',refresh);};
    },[userId]);
    const nickname=account?.username||user?.username||'Mi cuenta';
    const avatarUuid=account?.minecraftuuid;
    const amount=v=>v==null||!/^\d+$/.test(String(v))?'—':String(v).replace(/\B(?=(\d{3})+(?!\d))/g,'.');

    useEffect(() => {
        const handleScroll = () => {
            if (window.scrollY > 50) setScrolled(true);
            else setScrolled(false);
        };
        handleScroll();
        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    // Cerrar los menús al cambiar de ruta, pulsar Escape o salir del menú.
    useEffect(() => {
        setMenuOpen(false);
        setDesktopOpen(null);
    }, [location.pathname]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (navRef.current && !navRef.current.contains(event.target)) {
                setMenuOpen(false);
                setDesktopOpen(null);
            }
        };
        const handleEscape = (event) => {
            if (event.key === 'Escape') {
                const trigger=navRef.current?.querySelector('.dropdown.is-open .dropbtn');
                if(trigger?.closest('.dropdown')?.contains(document.activeElement))trigger.focus();
                setMenuOpen(false);
                setDesktopOpen(null);
            }
        };
        const desktopBreakpoint = window.matchMedia('(min-width: 1200px)');
        const handleBreakpoint = () => {
            setMenuOpen(false);
            setDesktopOpen(null);
        };
        document.addEventListener('pointerdown', handleClickOutside);
        document.addEventListener('keydown', handleEscape);
        desktopBreakpoint.addEventListener('change', handleBreakpoint);

        return () => {
            document.removeEventListener('pointerdown', handleClickOutside);
            document.removeEventListener('keydown', handleEscape);
            desktopBreakpoint.removeEventListener('change', handleBreakpoint);
        };
    }, []);

    // Evita que la página se desplace debajo del menú móvil.
    useEffect(() => {
        if (!menuOpen) return;

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        return () => {
            document.body.style.overflow = previousOverflow;
        };
    }, [menuOpen]);

    const handleLogout = async () => {
        try {
            await axios.post(`${ENV.REACT_APP_BACKEND_URL}/api/auth/logout`, {}, { withCredentials: true });
        } catch (e) {
            window.alert('No se pudo cerrar la sesión en el servidor. Inténtalo de nuevo.');
            return;
        }
        localStorage.removeItem('user');
        navigate('/login');
    };


    const toggleMenu = () => setMenuOpen(prev => !prev);
    const closeMenu = () => setMenuOpen(false);

    return (
        <>
        <nav ref={navRef} aria-label="Navegación principal" className={`navbar container-fluid px-3 px-md-4 ${scrolled ? 'scrolled' : ''} d-flex flex-row justify-content-center`}>
            <div className="navbar-inner d-flex col-12 col-xxl-10 justify-content-between align-items-center">
                
                {/* Logo - izquierda */}
                <div className="d-flex align-items-center flex-shrink-0">
                    <Link to="/" onClick={closeMenu} className="nav-brand"><img className="logo p-1" src="/img/ui/logo.webp" alt="Pixelmon Chronicles 2" title="Inicio"/><span className="nav-brand-type"><small>PIXELMON</small><strong>CHRONICLES <span>II</span></strong></span></Link>
                </div>

                <Link to="/Account" className="nav-wallet mobile-wallet" aria-label="Consultar monedero"><span><small>PD</small><b>{amount(wallet?.pokedolares)}</b></span><span><small>PC</small><b>{amount(wallet?.pokecoins)}</b></span></Link>
                {/* Hamburguesa - Móvil y tablet */}
                <div className="mobile-menu-toggle d-flex d-xl-none align-items-center">
                    <button
                        type="button"
                        className={`toggle-button ${menuOpen ? 'is-open' : ''}`}
                        onClick={toggleMenu}
                        aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
                        aria-expanded={menuOpen}
                        aria-controls="pixelmon-mobile-menu"
                    >
                        <span className="toggle" aria-hidden="true">
                            <span id="bar1" className="bars"></span>
                            <span id="bar2" className="bars"></span>
                            <span id="bar3" className="bars"></span>
                        </span>
                    </button>
                </div>

                {/* Menú de escritorio */}
                <div className="desktop-menu d-none d-xl-flex flex-nowrap align-items-center justify-content-end">

                    <Link to="/" className={'menubtn nav-text-link'+(location.pathname==='/'?' current':'')} aria-current={location.pathname==='/'?'page':undefined}>Inicio</Link>

                    <Link to="/Pokedex" className={'menubtn nav-text-link'+(location.pathname.toLowerCase().startsWith('/pokedex')?' current':'')}>Pokédex</Link>

                    <div
                        className={`dropdown p-2 ${desktopOpen === 'stores' ? 'is-open' : ''}`}
                        onPointerEnter={e => {if(e.pointerType==='mouse')setDesktopOpen('stores');}}
                        onPointerLeave={e => {if(e.pointerType==='mouse')setDesktopOpen(null);}}
                        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDesktopOpen(null); }}
                    >
                        <button type="button" className="dropbtn d-flex flex-row px-3 align-items-center" onClick={e => setDesktopOpen(prev=>e.detail!==0&&e.nativeEvent.pointerType==='mouse'?'stores':prev==='stores'?null:'stores')} aria-expanded={desktopOpen === 'stores'} aria-controls="pixelmon-desktop-stores">
                            <FaShoppingBag aria-hidden="true"/><span>Tiendas</span><FaChevronDown className="nav-chevron" aria-hidden="true"/>
                        </button>
                        <div id="pixelmon-desktop-stores" className="dropdown-content">
                            {STORE_LINKS.map(({code, name, Icon}) => (
                                <Link key={code} to={'/tiendas/' + code} onClick={() => setDesktopOpen(null)} className="d-flex px-3 align-items-center">
                                    <Icon/><h5 className="m-0 ms-2">{name}</h5>
                                </Link>
                            ))}
                        </div>
                    </div>

                    {account?.rol === 'administrador' && (
                        <div
                            className={`dropdown p-2 ${desktopOpen === 'admin' ? 'is-open' : ''}`}
                            onPointerEnter={e => {if(e.pointerType==='mouse')setDesktopOpen('admin');}}
                            onPointerLeave={e => {if(e.pointerType==='mouse')setDesktopOpen(null);}}
                            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDesktopOpen(null); }}
                        >
                                <button type="button" className="dropbtn d-flex flex-row px-3 align-items-center" onClick={e => setDesktopOpen(prev=>e.detail!==0&&e.nativeEvent.pointerType==='mouse'?'admin':prev==='admin'?null:'admin')} aria-expanded={desktopOpen === 'admin'} aria-controls="pixelmon-desktop-admin">
                                    <RiAdminFill aria-hidden="true"/><span>Admin</span><FaChevronDown className="nav-chevron" aria-hidden="true"/>
                                </button>
                                <div id="pixelmon-desktop-admin" className="dropdown-content">
                                    <Link to="/admin/images" onClick={() => setDesktopOpen(null)} className="d-flex px-3 align-items-center ">
                                        <FaImage />
                                        <h5 className="m-0 ms-2">IMAGENES</h5>
                                    </Link>
                                    <Link to="/admin/users" onClick={() => setDesktopOpen(null)} className="d-flex px-3 align-items-center ">
                                        <FaUser />
                                        <h5 className="m-0 ms-2">USUARIOS</h5>
                                    </Link>
                                    <Link to="/admin/season" onClick={() => setDesktopOpen(null)} className="d-flex px-3 align-items-center">
                                        <RiAdminFill />
                                        <h5 className="m-0 ms-2">TEMPORADA</h5>
                                    </Link>
                                    <Link to="/admin/content" onClick={() => setDesktopOpen(null)} className="d-flex px-3 align-items-center">
                                        <FaBookOpen />
                                        <h5 className="m-0 ms-2">CONTENIDO</h5>
                                    </Link>
                                    <Link to="/admin/streak" onClick={() => setDesktopOpen(null)} className="d-flex px-3 align-items-center">
                                        <FaGift /> 
                                        <h5 className="m-0 ms-2">LOGIN DIARIO</h5>
                                    </Link>
                                    <Link to="/admin/shops" onClick={() => setDesktopOpen(null)} className="d-flex px-3 align-items-center">
                                        <FaShoppingBag /><h5 className="m-0 ms-2">TIENDAS</h5>
                                    </Link>
                                    <Link to="/admin/support-packs" onClick={() => setDesktopOpen(null)} className="d-flex px-3 align-items-center"><FaGift/><h5 className="m-0 ms-2">PACKS DE APOYO</h5></Link>
                                    <Link to="/admin/gacha" onClick={() => setDesktopOpen(null)} className="d-flex px-3 align-items-center">
                                        <FaGift /> 
                                        <h5 className="m-0 ms-2">GACHAPÓN</h5>
                                    </Link>
                                    <Link to="/admin/gacha?tab=history" onClick={()=>setDesktopOpen(null)} className="d-flex px-3 align-items-center"><FaHistory/><h5 className="m-0 ms-2">HISTORIAL GACHA</h5></Link>
                                </div>
                        </div>
                    )}

                    <Link to="/Account" className="nav-wallet desktop-wallet" aria-label="Consultar monedero"><span><small>PokéDólares</small><b>{amount(wallet?.pokedolares)} PD</b></span><span><small>PokéCoins</small><b>{amount(wallet?.pokecoins)} PC</b></span></Link>
                    <Link to="/carrito" className="menubtn d-flex px-3 p-3 align-items-center" aria-label="Carrito" title="Carrito"><FaShoppingCart/></Link>
                    <Link to="/Account" className="nav-account menubtn" title={nickname}><MinecraftAvatar uuid={avatarUuid} className="nav-avatar"/><span><strong>{nickname}</strong><small>{account?.rol==='administrador'?'Administrador':'Entrenador'}</small></span></Link>
                    <button type="button" onClick={handleLogout} className='menubtn d-flex px-3 p-3 align-items-center' title='Cerrar Sesión' aria-label='Cerrar sesión'>
                        <FiLogOut/>
                    </button>
                </div>

                {/* Menú Móvil */}
                <div id="pixelmon-mobile-menu" className={`mobile-menu ${menuOpen ? 'open' : ''}`}>
                    {/* NUEVO ENVOLTORIO AQUÍ */}
                    <div className="mobile-menu-content d-flex flex-column">
                        <Link to="/" className="mobile-item" onClick={closeMenu}>Inicio</Link>
                        <Link to="/Account" className="mobile-item" onClick={closeMenu}>
                            <MinecraftAvatar uuid={avatarUuid} className="nav-avatar"/> <span className="nav-mobile-name">{nickname}</span>
                        </Link>
                        <Link to="/Pokedex" className="mobile-item" onClick={closeMenu}>
                            <MdOutlineCatchingPokemon /> <span>POKÉDEX</span>
                        </Link>
                        
                        <div className="mobile-item-header">
                            <FaShoppingBag /> <span>TIENDAS</span>
                        </div>
                        <div className="mobile-submenu">
                            {STORE_LINKS.map(({code, name, Icon}) => (
                                <Link key={code} to={'/tiendas/' + code} onClick={closeMenu}><Icon aria-hidden="true"/> {name}</Link>
                            ))}
                        </div>

                        {account?.rol === 'administrador' && (
                            <>
                                <div className="mobile-item-header">
                                    <RiAdminFill /> <span>ADMIN</span>
                                </div>
                                <div className="mobile-submenu">
                                    <Link to="/admin/images" onClick={closeMenu}>Imágenes</Link>
                                    <Link to="/admin/users" onClick={closeMenu}>Usuarios</Link>
                                    <Link to="/admin/season" onClick={closeMenu}>Temporada</Link>
                                    <Link to="/admin/content" onClick={closeMenu}>Contenido</Link>
                                    <Link to="/admin/streak" onClick={closeMenu}>Login Diario</Link>
                                    <Link to="/admin/shops" onClick={closeMenu}>Tiendas</Link>
                                    <Link to="/admin/support-packs" onClick={closeMenu}>Packs de apoyo</Link>
                                    <Link to="/admin/gacha" onClick={closeMenu}>Gachapón</Link><Link to="/admin/gacha?tab=history" onClick={closeMenu}>Historial gacha</Link>
                                </div>
                            </>
                        )}

                        <div className="mobile-cart-session"><Link to="/carrito" onClick={closeMenu} className="mobile-item mobile-cart-icon" aria-label="Carrito" title="Carrito"><FaShoppingCart/></Link>
                        <button onClick={handleLogout} className='mobile-item btn-logout'>
                            <FiLogOut /> <span>CERRAR SESIÓN</span>
                        </button></div>
                    </div>
                    {/* FIN DEL ENVOLTORIO */}
                </div>

            </div>
        </nav>
        {/* Fondo fuera del navbar para ocupar toda la pantalla. */}
        {menuOpen && <div className="mobile-overlay" aria-hidden="true" onClick={closeMenu}></div>}
        </>
    );
}
