import { useEffect } from 'react';
import {CartToastProvider} from './components/CartToasts.jsx';
import { BrowserRouter as Router, Route, Routes, useLocation, Navigate, Link } from 'react-router-dom';
import Navbar from './components/NavBar.jsx';
import Home from './pages/Home.jsx';
import GachaHistory from './pages/GachaHistory.jsx';
import Login from './pages/Login.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import './App.css';
import './styles/ChroniclesMotion.scss';
import AdminStreak from './pages/AdminStreak.jsx';
import AdminGacha from './pages/AdminGacha';
import AdminUsers from './pages/AdminUsers.jsx';
import AdminImages from './pages/AdminImages.jsx';
import Account from './pages/Account.jsx';
import Pokedex from './pages/Pokedex.jsx';
import AdminSeason from './pages/AdminSeason.jsx';
import AdminHomeContent from './pages/AdminHomeContent.jsx';
import Shops from './pages/Shops.jsx';
import AdminShops from './pages/AdminShops.jsx';
import AdminSupportPacks from './pages/AdminSupportPacks.jsx';
import { ENV } from './utils/env.js';

function Footer() {
  return <footer className="site-footer">
    <div className="chronicles-footer-inner"><Link to="/" className="footer-brand"><img src="/img/ui/logo.webp" alt=""/> <span>Pixelmon Chronicles II<small>Proyecto de la comunidad</small></span></Link>
      <nav aria-label="Enlaces del pie de página"><Link to="/#normas">Normas de la serie</Link><Link to="/#mods">Mods y descargas</Link><Link to="/Account">Mi cuenta</Link></nav>
      <small>Proyecto no oficial de Pokémon, Minecraft y Pixelmon.</small>
    </div>
  </footer>;
}

// Hook de Autenticación REAL (Lee desde el localStorage)
function useAuth() {
  const userString = localStorage.getItem('user');

  let user = null;
  try {
    if (userString) {
      user = JSON.parse(userString);
    }
  } catch (e) {
    console.error("Error al parsear el usuario", e);
  }

  return {
    isAuthenticated: !!user,
    user: user,
    loading: false
  };
}

const streakAttempts=new Map();
function AppLayout() {
  const location = useLocation();
  const hideNavAndFooter = location.pathname === '/login' || location.pathname === '/register';
  const { isAuthenticated, user, loading } = useAuth();
  const userId=user?.id;
  // Registra también el acceso directo a otras páginas de la web con sesión activa.
  useEffect(() => {
    if (!isAuthenticated || hideNavAndFooter || location.pathname === '/') return;
    const visit = () => {
      if(!userId||document.hidden)return;
      const now=Date.now();
      if(now-(streakAttempts.get(userId)??0)<60000)return;
      streakAttempts.set(userId,now);
      fetch(`${ENV.REACT_APP_BACKEND_URL}/api/streak/visit`,{
        method:'POST',credentials:'include',headers:{'Content-Type':'application/json','X-Chronicles-Request':'1'},body:'{}'
      }).catch(()=>{});
    };
    visit();
    window.addEventListener('focus', visit);
    return () => window.removeEventListener('focus', visit);
  }, [isAuthenticated, hideNavAndFooter, location.pathname, userId]);


  if (loading) {
    return <div className="App layout-ct"><p>Cargando...</p></div>;
  }

  return (
    <CartToastProvider key={isAuthenticated&&!hideNavAndFooter?String(userId):'public'}>
      {!hideNavAndFooter && <Navbar />}
      <main className={`main-ct ${hideNavAndFooter ? 'main-ct-public' : ''}`}>
        <Routes>
          {/* Ruta PÚBLICA */}
          <Route path="/login" element={<Login />} />

          <Route path="/admin/content" element={<ProtectedRoute><AdminHomeContent /></ProtectedRoute>} />

          <Route path="/admin/season" element={
            <ProtectedRoute>
              <AdminSeason />
            </ProtectedRoute>
          } />

          <Route path="/gachapon/recompensas" element={<ProtectedRoute><GachaHistory key="rewards" rewardsOnly /></ProtectedRoute>} />
          <Route path="/gachapon/historial" element={<ProtectedRoute><GachaHistory key="history" /></ProtectedRoute>} />
          <Route path="/tiendas/:shopCode?" element={<ProtectedRoute><Shops /></ProtectedRoute>} />
          <Route path="/pixelmonstore" element={<Navigate to="/tiendas/pixelmon" replace />} />
          <Route path="/minecraftstore" element={<Navigate to="/tiendas/minecraft" replace />} />
          <Route path="/carrito" element={<ProtectedRoute><Shops cartOnly /></ProtectedRoute>} />
          <Route path="/admin/shops" element={<ProtectedRoute><AdminShops /></ProtectedRoute>} />
          <Route path="/admin/support-packs" element={<ProtectedRoute><AdminSupportPacks /></ProtectedRoute>} />

          {/* Ruta PROTEGIDA (Home) */}
          <Route 
            path="/" 
            element={
              <ProtectedRoute>
                <Home />
              </ProtectedRoute>
            } 
          />

          <Route path="/Pokedex" element={<ProtectedRoute><Pokedex /></ProtectedRoute>} />
          <Route path="/Pokedex/:id" element={<ProtectedRoute><Pokedex /></ProtectedRoute>} />

          <Route
            path="/Account"
            element={
              <ProtectedRoute>
                <Account />
              </ProtectedRoute>
            }
          />

          <Route 
            path="/admin/streak" 
            element={
              <ProtectedRoute>
                <AdminStreak />
              </ProtectedRoute>
            } 
          />

          <Route 
            path="/admin/gacha" 
            element={
              <ProtectedRoute>
                <AdminGacha />
              </ProtectedRoute>} 
          />

          <Route 
            path="/admin/users" 
            element={
              <ProtectedRoute>
                <AdminUsers />
              </ProtectedRoute>} 
          />

          <Route 
            path="/admin/images" 
            element={
              <ProtectedRoute>
                <AdminImages />
              </ProtectedRoute>} 
          />

        </Routes>
      </main>
      {!hideNavAndFooter && <Footer />}
    </CartToastProvider>
  );
}

// Componente principal que envuelve AppLayout con el Router
function App() {
  return (
    <div className="App layout-ct">
      <Router>
        <AppLayout />
      </Router>
    </div>
  );
}

export default App;