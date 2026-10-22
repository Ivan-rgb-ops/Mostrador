import { Router } from '../http.js';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import { db, save, uid } from '../db.js';
import { requireAuth, publicUser } from '../auth.js';
import { asyncRoute, badRequest } from '../http.js';
import { authConfigured, assertAuthConfigured, authRequest, authSettings, verifiedIdentity, authError } from '../supabase-auth.js';
import { cookieNames, setCookie, csrfToken, createSession, revoke, readSession, syncIdentity, beginFlow, consumeFlow } from '../sessions.js';
import { LEGAL_VERSION, legalAcceptance } from '../legal.js';
import { assertBetaAccess } from '../beta.js';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { error: 'Demasiados intentos. Probá de nuevo en unos minutos.' } });
const callback = () => `${config.publicUrl}/api/auth/callback`;
const invalidLogin = () => authError('Email o contraseña incorrectos, o correo pendiente de confirmar.', 401);
function requireEmailAuth() { if (!config.auth.emailEnabled) throw authError('Esta beta usa acceso con Google. El ingreso por contraseña todavía no está habilitado.', 403); }
const dummyHash = config.auth.provider === 'local' ? bcrypt.hashSync('dummy-password-not-a-user-credential', 12) : '';
function email(value) {
  if (typeof value !== 'string' || value.length > 254 || !/^\S+@\S+\.\S+$/.test(value.trim())) throw badRequest('Ingresá un email válido.');
  return value.trim().toLowerCase();
}
function password(value, isNew = false) {
  if (typeof value !== 'string' || !value || Buffer.byteLength(value, 'utf8') > 72 || (isNew && value.length < 12)) throw badRequest('La contraseña debe tener al menos 12 caracteres y un máximo de 72 bytes.');
  return value;
}
function requireLegalAcceptance(body) {
  if (body?.legalVersion !== LEGAL_VERSION) throw badRequest('Leé y aceptá las condiciones de la versión actual antes de continuar.');
}
async function finishLogin(req, res, tokens, purpose = 'login', acceptance = null) {
  const user = syncIdentity(await verifiedIdentity(tokens));
  if (acceptance?.version === LEGAL_VERSION && Number.isFinite(acceptance.acceptedAt)) {
    if (user.legalAcceptance?.version !== acceptance.version) {
      user.legalAcceptanceHistory = [...(user.legalAcceptanceHistory || []), acceptance];
      user.legalAcceptance = acceptance;
    }
  }
  return { user: publicUser(user), csrfToken: await createSession(req, res, user, tokens, purpose) };
}
r.get('/session', asyncRoute(async (req, res) => {
  const session = await readSession(req);
  let googleEnabled = false, configurationError = false;
  if (config.auth.provider === 'supabase' && authConfigured()) {
    try { googleEnabled = (await authSettings()).external?.google === true; }
    catch { configurationError = true; }
  }
  res.json({ user: session && session.purpose !== 'recovery' ? publicUser(req.user) : null, recovery: session?.purpose === 'recovery', csrfToken: csrfToken(req, res), auth: { provider: config.auth.provider, configured: config.auth.provider === 'local' || authConfigured(), googleEnabled, configurationError, invitationOnly: !config.beta.open, emailEnabled: config.auth.emailEnabled } });
}));
r.get('/me', requireAuth, async (req, res) => res.json({ user: publicUser(req.user), csrfToken: csrfToken(req, res) }));
r.post('/register', limiter, asyncRoute(async (req, res) => {
  requireEmailAuth();
  const { name, email: rawEmail, password: rawPassword } = req.body || {};
  if (typeof name !== 'string' || !name.trim()) throw badRequest('Completá tu nombre.');
  const mail = email(rawEmail), secret = password(rawPassword, true);
  requireLegalAcceptance(req.body);
  assertBetaAccess(mail, !db.users.some((u) => u.email === mail));
  if (config.auth.provider === 'supabase') {
    const settings = await authSettings();
    if (settings.mailer_autoconfirm) throw authError('La confirmación de correo debe estar activada en Supabase antes de habilitar registros.');
    const proof = beginFlow(res, 'signup', legalAcceptance());
    try { await authRequest(`/signup?redirect_to=${encodeURIComponent(callback())}`, { body: { email: mail, password: secret, data: { name: name.trim().slice(0, 80) }, ...proof } }); }
    catch (error) {
      if (error.providerCode === 'weak_password') throw badRequest('Elegí una contraseña más segura, larga y que no hayas usado antes.');
      if (!['user_already_exists', 'email_exists'].includes(error.providerCode)) throw error;
    }
    return res.status(202).json({ requiresConfirmation: true, message: 'Si el correo puede registrarse, recibirás un enlace de confirmación. Revisá también spam y abrilo en este navegador.' });
  }
  // Development/test only. Production refuses AUTH_PROVIDER=local.
  if (db.users.some((u) => u.email === mail)) return res.status(409).json({ error: 'Ya existe una cuenta local con ese email.' });
  const passwordHash = await bcrypt.hash(secret, 12);
  if (db.users.some((u) => u.email === mail)) return res.status(409).json({ error: 'Ya existe una cuenta local con ese email.' });
  const acceptance = legalAcceptance();
  const user = { id: uid(), name: name.trim().slice(0, 80), email: mail, passwordHash, createdAt: Date.now(), legalAcceptance: acceptance, legalAcceptanceHistory: [acceptance] };
  assertBetaAccess(mail, true);
  db.users.push(user);
  res.status(201).json({ user: publicUser(user), csrfToken: await createSession(req, res, user) });
}));
r.post('/login', limiter, asyncRoute(async (req, res) => {
  requireEmailAuth();
  const mail = email(req.body?.email), secret = password(req.body?.password);
  if (config.auth.provider === 'supabase') {
    let tokens;
    try { tokens = await authRequest('/token?grant_type=password', { body: { email: mail, password: secret } }); }
    catch (error) { if (error.status === 400) throw invalidLogin(); throw error; }
    return res.json(await finishLogin(req, res, tokens));
  }
  const user = db.users.find((u) => u.email === mail && !u.authProvider);
  const matches = await bcrypt.compare(secret, user?.passwordHash || dummyHash);
  if (!user || !matches) throw invalidLogin();
  res.json({ user: publicUser(user), csrfToken: await createSession(req, res, user) });
}));
r.post('/google', limiter, asyncRoute(async (req, res) => {
  requireLegalAcceptance(req.body);
  if (config.auth.provider !== 'supabase') throw authError('Google requiere configurar Supabase.');
  assertAuthConfigured();
  if (!(await authSettings()).external?.google) throw authError('Activá el proveedor Google en Supabase.');
  const proof = beginFlow(res, 'login', legalAcceptance()), url = new URL(`${config.auth.supabaseUrl}/auth/v1/authorize`);
  url.search = new URLSearchParams({ provider: 'google', redirect_to: callback(), scopes: 'openid email profile', ...proof }).toString();
  res.json({ url: url.href });
}));
r.get('/callback', limiter, asyncRoute(async (req, res) => {
  const flow = consumeFlow(req, res), code = req.query.code;
  res.set('Referrer-Policy', 'no-referrer');
  if (config.auth.provider !== 'supabase' || !flow || req.query.error || typeof code !== 'string' || !code || code.length > 2000) return res.redirect(303, '/login?auth_error=callback');
  try {
    const tokens = await authRequest('/token?grant_type=pkce', { body: { auth_code: code, code_verifier: flow.verifier } });
    await finishLogin(req, res, tokens, flow.purpose === 'recovery' ? 'recovery' : 'login', flow.acceptance);
    res.redirect(303, flow.purpose === 'recovery' ? '/reset-password' : '/app');
  } catch { res.redirect(303, '/login?auth_error=callback'); }
}));
r.post('/forgot-password', limiter, asyncRoute(async (req, res) => {
  requireEmailAuth();
  const mail = email(req.body?.email);
  if (config.auth.provider !== 'supabase') throw authError('La recuperación por correo requiere Supabase.');
  const proof = beginFlow(res, 'recovery');
  await authRequest(`/recover?redirect_to=${encodeURIComponent(callback())}`, { body: { email: mail, ...proof } });
  res.status(202).json({ message: 'Si existe una cuenta con ese correo, recibirás un enlace para restablecer la contraseña. Abrilo en este navegador.' });
}));
r.post('/password', limiter, asyncRoute(async (req, res) => {
  requireEmailAuth();
  const secret = password(req.body?.password, true), session = await readSession(req);
  if (!session || session.provider !== 'supabase' || session.purpose !== 'recovery') throw authError('Abrí un enlace de recuperación válido antes de cambiar la contraseña.', 401);
  await authRequest('/user', { method: 'PUT', body: { password: secret }, accessToken: req.authTokens.access_token });
  db.sessions = db.sessions.filter((s) => s.userId !== req.user.id); await save();
  await authRequest('/logout?scope=global', { accessToken: req.authTokens.access_token }).catch(() => {});
  setCookie(res, cookieNames.session, '', 0);
  res.json({ message: 'Contraseña actualizada. Iniciá sesión con la nueva contraseña.', csrfToken: csrfToken(req, res, '') });
}));
r.post('/logout', asyncRoute(async (req, res) => {
  let session;
  try { session = await readSession(req); } catch { /* Revoke locally even if the provider is down. */ }
  const tokens = req.authTokens;
  await revoke(req, res);
  if (session?.provider === 'supabase' && tokens) await authRequest('/logout?scope=local', { accessToken: tokens.access_token, timeout: 3000 }).catch(() => {});
  res.json({ ok: true, csrfToken: csrfToken(req, res, '') });
}));
export default r;
