import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import LandingNav from './LandingNav.jsx';
import SiteFooter from './SiteFooter.jsx';

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="Mostrador, inicio">
      <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
        <rect width="30" height="30" rx="9" className="lg-bg" />
        <path d="M7 9.5h16v9.5H14.5L10 22.5V19H7z" className="lg-fg" />
        <path d="M5 25.5h20" className="lg-line" />
      </svg>
      <span>Mostrador</span>
    </Link>
  );
}

export default function Layout() {
  const { user, logout, authError } = useAuth();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const onHero = pathname === '/';
  return (
    <>
      <header className={`topbar${onHero ? ' on-hero' : ''}`}>
        <div className="wrap topbar-in">
          <Logo />
          {onHero && <LandingNav>{user ? <>
            <Link to="/app">Mis chatbots</Link>
            <button type="button" onClick={async () => { if (await logout()) nav('/'); }}>Salir de mi cuenta</button>
          </> : <>
            <Link to="/login">Ingresar</Link>
            <Link to="/register">Crear cuenta</Link>
          </>}</LandingNav>}
          <nav className="topnav" aria-label="Principal">
            <NavLink to="/docs">Guía de uso</NavLink>
            {user ? (
              <>
                <NavLink to="/app" end={false}>Mis chatbots</NavLink>
                <span className="who">{user.name}</span>
                <button className="btn ghost sm" onClick={async () => { if (await logout()) nav('/'); }}>Salir</button>
              </>
            ) : (
              <>
                <NavLink to="/login">Ingresar</NavLink>
                <Link className={`btn sm ${onHero ? 'light' : 'primary'}`} to="/register">Crear cuenta</Link>
              </>
            )}
          </nav>
        </div>
      </header>
      {user && !onHero && <nav className="account-nav wrap" aria-label="Tu cuenta"><NavLink to="/app" end>Mis chatbots</NavLink><NavLink to="/app/usage">Consumo</NavLink><NavLink to="/app/movements">Movimientos</NavLink><NavLink to="/app/mcp">Conexiones MCP</NavLink><NavLink to="/app/contact">Contacto</NavLink></nav>}
      {authError && <div className="wrap"><p className="err" role="alert">{authError}</p></div>}
      <div className="route" key={pathname}><Outlet /></div>
      {!onHero && <SiteFooter />}
    </>
  );
}
