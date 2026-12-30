import React, { useEffect, useRef } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import About from './components/About';
import Services from './components/Services';
import SocialFeed from './components/SocialFeed';
import CTA from './components/CTA';
import Footer from './components/Footer';
import Admin from './pages/Admin';
import AdminLogin from './pages/AdminLogin';
import Demos from './pages/Demos';
import Informes from './pages/Informes';
import MapaIndicadores from './pages/MapaIndicadores';
import EncuestaPapaDashboard from './pages/EncuestaPapaDashboard';
import EncuestaSanLuisDashboard from './pages/EncuestaSanLuisDashboard';
import EncuestaRioTerceroDashboard from './pages/EncuestaRioTerceroDashboard';
import EncuestaIaDashboard from './pages/EncuestaIaDashboard';
import EncuestaIaMexicoDashboard from './pages/EncuestaIaMexicoDashboard';
import TermsOfService from './pages/TermsOfService';
import PrivacyPolicy from './pages/PrivacyPolicy';
import { motion, useScroll, useSpring } from 'framer-motion';
import { trackPageView } from './services/analyticsService';

import Lenis from 'lenis';

const ProtectedRoute = ({ children }) => {
  const isAuthenticated = sessionStorage.getItem('adminAuth') === '1';
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return children;
};

const LoginOrAdmin = () => {
  const [isAuth, setIsAuth] = React.useState(() => sessionStorage.getItem('adminAuth') === '1');

  if (isAuth) {
    return <Admin />;
  }

  return <AdminLogin onLoginSuccess={() => setIsAuth(true)} />;
};

const MainLanding = () => {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 100,
    damping: 30,
    restDelta: 0.001
  });

  // Olivia-style Smooth Scroll with Lenis
  React.useEffect(() => {
    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 0.9,
    });

    function raf(time) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }

    const rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  return (
    <>
      <motion.div
        className="fixed top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[var(--color-brand-cyan)] via-[var(--color-brand-lime)] to-white z-[60] origin-left shadow-[0_0_12px_rgba(40,230,255,0.8)]"
        style={{ scaleX }}
      />
      <Navbar />
      <main>
        <Hero />
        <About />
        <Services />
        <SocialFeed />
        <CTA />
      </main>
      <Footer />
    </>
  );
};

function RouteTracker() {
  const location = useLocation();
  const lastTrackedRef = useRef('');

  useEffect(() => {
    const key = `${location.pathname}${location.search}`;
    if (lastTrackedRef.current === key) return;
    lastTrackedRef.current = key;
    trackPageView(location.pathname, location.search);
  }, [location.pathname, location.search]);

  return null;
}

function App() {
  return (
    <div className="bg-brand-bg min-h-screen selection:bg-[var(--color-brand-cyan)] selection:text-[#041B1F] text-brand-accent font-sans">
      <RouteTracker />
      <Routes>
        <Route path="/" element={<MainLanding />} />
        <Route path="/login" element={<LoginOrAdmin />} />
        <Route path="/admin/login" element={<Navigate to="/login" replace />} />
        <Route path="/admin" element={<ProtectedRoute><Admin /></ProtectedRoute>} />
        <Route path="/admin/encuesta-papa" element={<ProtectedRoute><EncuestaPapaDashboard /></ProtectedRoute>} />
        <Route path="/encuesta-papa" element={<EncuestaPapaDashboard />} />
        <Route path="/admin/encuesta-san-luis" element={<ProtectedRoute><EncuestaSanLuisDashboard /></ProtectedRoute>} />
        <Route path="/encuesta-san-luis" element={<EncuestaSanLuisDashboard />} />
        <Route path="/admin/encuesta-rio-tercero" element={<ProtectedRoute><EncuestaRioTerceroDashboard /></ProtectedRoute>} />
        <Route path="/encuesta-rio-tercero" element={<EncuestaRioTerceroDashboard />} />
        <Route path="/admin/encuesta-ia" element={<ProtectedRoute><EncuestaIaDashboard /></ProtectedRoute>} />
        <Route path="/encuesta-ia" element={<EncuestaIaDashboard />} />
        <Route path="/admin/encuesta-ia-mexico" element={<ProtectedRoute><EncuestaIaMexicoDashboard /></ProtectedRoute>} />
        <Route path="/encuesta-ia-mexico" element={<EncuestaIaMexicoDashboard />} />
        <Route path="/informes" element={<><Navbar /><Informes /><Footer /></>} />
        <Route path="/demos" element={<><Navbar /><Demos /><Footer /></>} />
        <Route path="/mapa" element={<ProtectedRoute><MapaIndicadores /></ProtectedRoute>} />
        <Route path="/terminos" element={<><Navbar /><TermsOfService /><Footer /></>} />
        <Route path="/privacidad" element={<><Navbar /><PrivacyPolicy /><Footer /></>} />
      </Routes>

      {/* Global Background visual flair en tonos Petróleo y Cyan de marca */}
      <div className="fixed top-0 left-0 w-full h-full pointer-events-none z-0">
        <div className="absolute top-[15%] left-[-10%] w-[50%] h-[50%] bg-[#074F57]/35 rounded-full blur-[170px]" />
        <div className="absolute top-[35%] right-[-10%] w-[40%] h-[40%] bg-[var(--color-brand-cyan)]/10 rounded-full blur-[180px]" />
        <div className="absolute bottom-[5%] left-[25%] w-[50%] h-[50%] bg-[#04282D]/40 rounded-full blur-[180px]" />
      </div>
    </div>
  );
}

export default App;
