// Versión sólo-front de la landing para abrir sin servidor (mostrador-demo.html).
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import '@fontsource-variable/schibsted-grotesk/wght.css';
import '@fontsource/young-serif/latin-400.css';
import '@fontsource/young-serif/latin-ext-400.css';
import '@fontsource/courier-prime/latin-400.css';
import '@fontsource/courier-prime/latin-700.css';
import './styles.css';
import './pages/Landing.css';
import Landing from './pages/Landing.jsx';
import LandingNav from './components/LandingNav.jsx';
import SiteFooter from './components/SiteFooter.jsx';
import { LegalProvider } from './legal.jsx';
import { LegalHome, PrivacyPage, TermsPage, CookiesPage, AiPage, DataAgreementPage } from './pages/LegalPages.jsx';

function DemoShell() {
  const { pathname } = useLocation();
  return <>
    <header className="topbar on-hero"><div className="wrap topbar-in">
      <Link to="/" className="logo" aria-label="Mostrador, inicio"><svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="30" className="lg-bg" /><path d="M7 9.5h16v9.5H14.5L10 22.5V19H7z" className="lg-fg" /><path d="M5 25.5h20" className="lg-line" /></svg><span>Mostrador</span></Link>
      {pathname === '/' && <LandingNav><Link to="/login">Ingresar</Link><Link to="/register">Crear cuenta</Link></LandingNav>}
      <nav className="topnav" aria-label="Principal">{pathname === '/' ? <><Link to="/login">Ingresar</Link><Link className="btn sm" to="/register">Crear cuenta</Link></> : <Link to="/">Volver al inicio</Link>}</nav>
    </div></header>
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/legal" element={<LegalHome />} />
      <Route path="/privacidad" element={<PrivacyPage />} />
      <Route path="/terminos" element={<TermsPage />} />
      <Route path="/cookies" element={<CookiesPage />} />
      <Route path="/uso-de-ia" element={<AiPage />} />
      <Route path="/acuerdo-de-datos" element={<DataAgreementPage />} />
      <Route path="*" element={<main className="blue-landing dl-offline"><div className="dl-container"><h1>Estás viendo la demo.</h1><p>Este HTML permite explorar la landing y probar el chat de ejemplo. Para crear una cuenta y usar el panel, iniciá el proyecto completo con las instrucciones de LEEME-REDISENO.md.</p><Link className="dl-button" to="/">Volver a la landing</Link></div></main>} />
    </Routes>
    {pathname !== '/' && <SiteFooter />}
  </>;
}

createRoot(document.getElementById('root')).render(
  <MemoryRouter>
    <LegalProvider offline><DemoShell /></LegalProvider>
  </MemoryRouter>
);
