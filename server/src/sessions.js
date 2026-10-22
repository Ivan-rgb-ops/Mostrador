import crypto from 'node:crypto';
import { config } from './config.js';
import { db, save, uid } from './db.js';
import { assertBetaAccess } from './beta.js';
import { authRequest, authError, verifiedIdentity } from './supabase-auth.js';

const SESSION_AGE = 7 * 24 * 60 * 60;
const key = crypto.createHash('sha256').update(config.jwtSecret).digest();
const prefix = config.auth.secureCookies ? '__Host-' : '';
export const cookieNames = { session: `${prefix}mostrador_session`, csrf: `${prefix}mostrador_csrf`, flow: `${prefix}mostrador_flow` };
export const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
export function cookie(req, name) {
  const matches = String(req.headers.cookie || '').split(';').map((s) => s.trim()).filter((s) => s.startsWith(name + '='));
  return matches.length === 1 ? matches[0].slice(name.length + 1) : '';
}
export function setCookie(res, name, value, maxAge) {
  res.append('Set-Cookie', `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${config.auth.secureCookies ? '; Secure' : ''}`);
}
export function seal(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}
export function unseal(value) {
  const bytes = Buffer.from(value, 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8'));
}
const equal = (a, b) => typeof a === 'string' && typeof b === 'string' && Buffer.byteLength(a) === Buffer.byteLength(b) && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const csrfSignature = (nonce, session) => crypto.createHmac('sha256', key).update(`${nonce}:${session}`).digest('base64url');
function validCsrf(value, session) {
  const [nonce, signature, extra] = value.split('.');
  return !extra && /^[a-zA-Z0-9_-]{43}$/.test(nonce || '') && equal(signature, csrfSignature(nonce, session));
}
export function csrfToken(req, res, session = cookie(req, cookieNames.session)) {
  let token = cookie(req, cookieNames.csrf);
  if (!validCsrf(token, session)) {
    const nonce = crypto.randomBytes(32).toString('base64url');
    token = `${nonce}.${csrfSignature(nonce, session)}`;
    setCookie(res, cookieNames.csrf, token, SESSION_AGE);
  }
  return token;
}
export function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (req.headers['sec-fetch-site'] === 'cross-site' || (origin && !config.auth.allowedOrigins.includes(origin))) return res.status(403).json({ error: 'Solicitud de otro sitio rechazada.' });
  const expected = cookie(req, cookieNames.csrf), supplied = req.headers['x-csrf-token'];
  if (!validCsrf(expected, cookie(req, cookieNames.session)) || !equal(supplied, expected)) return res.status(403).json({ error: 'La verificación de la solicitud venció. Recargá la página.', code: 'csrf_invalid' });
  next();
}
export function syncIdentity(identity) {
  let user = db.users.find((u) => u.authProvider === 'supabase' && u.authSubject === identity.id);
  assertBetaAccess(identity.email, !user);
  if (!user) { user = { id: uid(), authProvider: 'supabase', authSubject: identity.id, createdAt: Date.now() }; db.users.push(user); }
  // Email equality alone never grants access to an old account or its bots.
  user.email = identity.email.toLowerCase();
  user.name = String(identity.user_metadata?.name || identity.user_metadata?.full_name || identity.email.split('@')[0]).slice(0, 80);
  user.emailVerified = true;
  return user;
}
export async function revoke(req, res) {
  const idHash = hash(cookie(req, cookieNames.session));
  db.sessions = db.sessions.filter((s) => s.idHash !== idHash && s.expiresAt > Date.now()); await save();
  setCookie(res, cookieNames.session, '', 0);
}
export async function createSession(req, res, user, tokens, purpose = 'login') {
  const oldHash = hash(cookie(req, cookieNames.session));
  db.sessions = db.sessions.filter((s) => s.idHash !== oldHash && s.expiresAt > Date.now());
  const id = crypto.randomBytes(32).toString('base64url'), age = purpose === 'recovery' ? 600 : SESSION_AGE;
  db.sessions.push({ idHash: hash(id), userId: user.id, provider: tokens ? 'supabase' : 'local', purpose, expiresAt: Date.now() + age * 1000, ...(tokens ? { credentials: seal(tokens) } : {}) });
  await save(); setCookie(res, cookieNames.session, id, age);
  return csrfToken(req, res, id);
}
const refreshes = new Map();
async function refresh(session, tokens) {
  if (!refreshes.has(session.idHash)) {
    const pending = authRequest('/token?grant_type=refresh_token', { body: { refresh_token: tokens.refresh_token } }).then(async (updated) => {
      const identity = await verifiedIdentity(updated), owner = db.users.find((u) => u.id === session.userId);
      if (owner?.authSubject !== identity.id) throw authError('La sesión no corresponde a esta cuenta.', 401);
      session.credentials = seal(updated); await save(); return { tokens: updated, identity };
    }).finally(() => refreshes.delete(session.idHash));
    refreshes.set(session.idHash, pending);
  }
  return refreshes.get(session.idHash);
}
export async function readSession(req) {
  const id = cookie(req, cookieNames.session);
  if (!/^[a-zA-Z0-9_-]{43}$/.test(id)) return null;
  const session = db.sessions.find((s) => s.idHash === hash(id) && s.expiresAt > Date.now() && s.provider === config.auth.provider);
  const user = session && db.users.find((u) => u.id === session.userId);
  if (!user) return null;
  if (session.provider === 'supabase') {
    try {
      let tokens = unseal(session.credentials), identity;
      if ((tokens.expires_at || 0) * 1000 < Date.now() + 30_000) ({ tokens, identity } = await refresh(session, tokens));
      else {
        try { identity = await verifiedIdentity(tokens); }
        catch (error) { if (![401, 403].includes(error.providerStatus)) throw error; ({ tokens, identity } = await refresh(session, tokens)); }
      }
      if (identity.id !== user.authSubject) throw authError('La sesión no corresponde a esta cuenta.', 401);
      if (!db.sessions.includes(session)) return null;
      req.authTokens = tokens;
    } catch (error) {
      if (error.status === 503 || error.status === 429) throw error;
      db.sessions = db.sessions.filter((s) => s !== session); await save(); return null;
    }
  }
  req.session = session; req.user = user; return session;
}
export function beginFlow(res, purpose, acceptance = null) {
  const verifier = crypto.randomBytes(48).toString('base64url');
  setCookie(res, cookieNames.flow, seal({ verifier, purpose, at: Date.now(), ...(acceptance ? { acceptance } : {}) }), 600);
  return { code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 's256' };
}
export function consumeFlow(req, res) {
  setCookie(res, cookieNames.flow, '', 0);
  try {
    const flow = unseal(cookie(req, cookieNames.flow));
    if (!Number.isFinite(flow.at) || !/^[a-zA-Z0-9_-]{64}$/.test(flow.verifier || '') || Date.now() - flow.at > 600_000 || flow.at > Date.now() || !['login', 'signup', 'recovery'].includes(flow.purpose)) return null;
    return flow;
  } catch { return null; }
}
