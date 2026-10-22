import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';
import { useLegal } from '../legal.jsx';

function GoogleMark() {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z"/><path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.51c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.07v2.59A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.41 13.92a6 6 0 0 1 0-3.84V7.49H3.07a10 10 0 0 0 0 9.02l3.34-2.59Z"/><path fill="#EA4335" d="M12 5.96c1.47 0 2.79.5 3.82 1.49l2.86-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.93 5.49l3.34 2.59A6 6 0 0 1 12 5.96Z"/></svg>;
}
export default function AuthPage({ mode }) {
  const isReg = mode === 'register', isForgot = mode === 'forgot', isReset = mode === 'reset';
  const { login, register, auth, recovery, loading, clearUser } = useAuth();
  const legal = useLegal();
  const [accepted, setAccepted] = useState(false);
  const nav = useNavigate(), loc = useLocation();
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '' });
  const [err, setErr] = useState(new URLSearchParams(loc.search).has('auth_error') ? 'No se pudo completar el acceso. Volvé a intentarlo desde este navegador. Si continúa, revisá la dirección de retorno en Supabase.' : '');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (event) => setF({ ...f, [key]: event.target.value });
  const unavailable = loading || !auth.configured || (isReset && !recovery);
  const emailEnabled = auth.emailEnabled !== false;
  async function submit(event) {
    event.preventDefault(); setErr(''); setNotice(''); setBusy(true);
    try {
      if (isReset) {
        if (f.password !== f.confirm) throw new Error('Las contraseñas no coinciden.');
        const result = await api.post('/auth/password', { password: f.password });
        clearUser(); setNotice(result.message); setF({ ...f, password: '', confirm: '' });
      } else if (isForgot) {
        const result = await api.post('/auth/forgot-password', { email: f.email }); setNotice(result.message);
      } else {
        if (isReg && !accepted) throw new Error('Leé y aceptá las condiciones para crear tu cuenta.');
        const result = await (isReg ? register({ ...f, legalVersion: legal.version }) : login(f));
        if (result.requiresConfirmation) { setNotice(result.message); setF({ ...f, password: '' }); }
        else nav(typeof loc.state?.from === 'string' && loc.state.from.startsWith('/app') ? loc.state.from : '/app', { replace: true });
      }
    } catch (error) { setErr(error.message); } finally { setBusy(false); }
  }
  async function google() {
    setBusy(true); setErr('');
    try { if (!accepted) throw new Error('Leé y aceptá las condiciones antes de continuar con Google.'); const result = await api.post('/auth/google', { legalVersion: legal.version }); window.location.assign(result.url); }
    catch (error) { setErr(error.message); setBusy(false); }
  }
  const title = isReset ? 'Elegí tu nueva contraseña' : isForgot ? 'Recuperá tu cuenta' : isReg ? 'Creá tu cuenta' : 'Ingresá a tu cuenta';
  return <div className="auth-band"><main className="auth">
    <div className="auth-side" aria-hidden="true"><p>{isReg ? 'Tu primer chatbot, en minutos.' : 'Tus chatbots siguen atendiendo.'}</p><div className="cenefa" /></div>
    <div className="auth-main">
      <h1>{title}</h1>
      <p className="muted lead-sm">{isReset ? 'Usá una contraseña larga y distinta a las de otras cuentas.' : isForgot ? 'Te enviaremos un enlace si el correo tiene una cuenta.' : 'Accedé para crear y administrar tus chatbots.'}</p>
      {loading && <p role="status">Comprobando la conexión de cuentas…</p>}
      {!loading && !auth.configured && <div className="banner" role="status">La conexión de cuentas todavía no está configurada en el servidor.</div>}
      {auth.configurationError && <div className="banner" role="status">El servicio de cuentas no está disponible. Intentá nuevamente en unos minutos.</div>}
      {auth.provider === 'local' && <div className="banner" role="note">Cuentas locales de desarrollo. Google y verificación por correo requieren Supabase.</div>}
      {!loading && auth.invitationOnly && <div className="banner" role="note">Beta por invitación. Usá la cuenta de Google con la que recibiste acceso.</div>}
      {!loading && !emailEnabled && <p className="muted small">En esta beta el acceso es con Google. El ingreso por contraseña todavía no está habilitado.</p>}
      {err && <div className="err" role="alert">{err}</div>}
      {notice && <div className="auth-notice" role="status">{notice}</div>}
      {!isForgot && !isReset && (isReg || auth.googleEnabled) && <><label className="legal-check"><input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} disabled={busy} /><span>Acepto los <Link to="/terminos" target="_blank" rel="noopener noreferrer">términos y condiciones</Link> y el <Link to="/acuerdo-de-datos" target="_blank" rel="noopener noreferrer">acuerdo de datos</Link>. Leí la <Link to="/privacidad" target="_blank" rel="noopener noreferrer">política de privacidad</Link>.</span></label>{legal.draft && <p className="legal-check-note">Documentos en borrador para revisar esta versión de prueba. No hay cobros automáticos.</p>}</>}
      {!isForgot && !isReset && auth.googleEnabled && <><button className="btn auth-google" type="button" onClick={google} disabled={busy || unavailable}><GoogleMark />{busy ? 'Un momento…' : 'Continuar con Google'}</button>{emailEnabled && <p className="auth-divider muted small">o con tu correo</p>}</>}
      {isReset && !loading && !recovery && !notice && <div className="banner" role="status">Primero abrí un enlace de recuperación válido en el navegador donde lo solicitaste.</div>}
      {emailEnabled && !(isReset && notice) && <form className="form" onSubmit={submit}>
        {isReg && <label className="field">Nombre<input value={f.name} onChange={set('name')} autoComplete="name" maxLength={80} required disabled={busy} /></label>}
        {!isReset && <label className="field">Email<input type="email" value={f.email} onChange={set('email')} autoComplete="email" maxLength={254} required disabled={busy} /></label>}
        {!isForgot && <label className="field">Contraseña{(isReg || isReset) && <small>Mínimo 12 caracteres. Podés usar una frase.</small>}<input type="password" value={f.password} onChange={set('password')} autoComplete={isReg || isReset ? 'new-password' : 'current-password'} minLength={isReg || isReset ? 12 : undefined} required disabled={busy} /></label>}
        {isReset && <label className="field">Repetí la contraseña<input type="password" value={f.confirm} onChange={set('confirm')} autoComplete="new-password" minLength={12} required disabled={busy} /></label>}
        <button className="btn primary lg" disabled={busy || unavailable}>{busy ? 'Un momento…' : isReset ? 'Guardar nueva contraseña' : isForgot ? 'Enviar enlace' : isReg ? 'Crear cuenta' : 'Ingresar'}</button>
      </form>}
      {emailEnabled && !isReg && !isForgot && !isReset && auth.provider === 'supabase' && <p className="small alt"><Link to="/forgot-password">Olvidé mi contraseña</Link></p>}
      <p className="muted small alt">{isForgot || isReset ? <Link to="/login">Volver a ingresar</Link> : isReg ? <>¿Ya tenés cuenta? <Link to="/login">Ingresá</Link></> : <>¿Primera vez? <Link to="/register">Creá tu cuenta</Link></>}</p>
    </div>
  </main></div>;
}
