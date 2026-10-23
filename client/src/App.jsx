import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import Landing from './pages/Landing.jsx';
import AuthPage from './pages/AuthPage.jsx';
import Dashboard from './pages/Dashboard.jsx';
import NewBot from './pages/NewBot.jsx';
import BotEditor from './pages/BotEditor.jsx';
import { UsagePage, MovementsPage, ContactPage } from './pages/AccountPages.jsx';
import McpPage from './pages/McpPage.jsx';
import DocsPage from './pages/DocsPage.jsx';
import { LegalHome, PrivacyPage, TermsPage, CookiesPage, AiPage, DataAgreementPage, PublicContactPage } from './pages/LegalPages.jsx';

function Private({ children }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="wrap center-msg">Cargando…</div>;
  return user ? children : <Navigate to="/login" state={{ from: loc.pathname }} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Landing />} />
        <Route path="login" element={<AuthPage mode="login" />} />
        <Route path="register" element={<AuthPage mode="register" />} />
        <Route path="forgot-password" element={<AuthPage mode="forgot" />} />
        <Route path="reset-password" element={<AuthPage mode="reset" />} />
        <Route path="app" element={<Private><Dashboard /></Private>} />
        <Route path="app/new" element={<Private><NewBot /></Private>} />
        <Route path="app/usage" element={<Private><UsagePage /></Private>} />
        <Route path="app/mcp" element={<Private><McpPage /></Private>} />
        <Route path="app/movements" element={<Private><MovementsPage /></Private>} />
        <Route path="app/contact" element={<Private><ContactPage /></Private>} />
        <Route path="contact" element={<ContactPage />} />
        <Route path="docs" element={<DocsPage />} />
        <Route path="legal" element={<LegalHome />} />
        <Route path="privacidad" element={<PrivacyPage />} />
        <Route path="terminos" element={<TermsPage />} />
        <Route path="cookies" element={<CookiesPage />} />
        <Route path="uso-de-ia" element={<AiPage />} />
        <Route path="acuerdo-de-datos" element={<DataAgreementPage />} />
        <Route path="datos" element={<PublicContactPage key="datos" initialKind="deletion" />} />
        <Route path="baja" element={<PublicContactPage key="baja" initialKind="closure" />} />
        <Route path="arrepentimiento" element={<PublicContactPage key="arrepentimiento" initialKind="withdrawal" />} />
        <Route path="app/bots/:id" element={<Private><BotEditor /></Private>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
