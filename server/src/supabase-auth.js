import { config } from './config.js';

export const authError = (message, status = 503) => Object.assign(new Error(message), { status });
export function authConfigured() {
  const { supabaseUrl, publishableKey } = config.auth;
  try {
    const url = new URL(supabaseUrl);
    return url.pathname === '/' && !url.username && !url.password && !url.search && !url.hash &&
      (url.protocol === 'https:' || (process.env.NODE_ENV === 'test' && url.hostname === '127.0.0.1')) && publishableKey.startsWith('sb_publishable_');
  } catch { return false; }
}
export function assertAuthConfigured() {
  if (!authConfigured()) throw authError('Falta configurar SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY en el servidor.');
}
export async function authRequest(route, { method = 'POST', body, accessToken, timeout = 15_000 } = {}) {
  assertAuthConfigured();
  let response;
  try {
    response = await fetch(`${config.auth.supabaseUrl}/auth/v1${route}`, {
      method, headers: { apikey: config.auth.publishableKey, 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(timeout), redirect: 'error',
    });
  } catch { throw authError('No se pudo conectar con el servicio de cuentas. Intentá nuevamente.'); }
  const data = response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = authError(response.status === 429 ? 'Se alcanzó el límite de solicitudes de autenticación. Esperá antes de reintentar.' : 'No se pudo completar la autenticación.', response.status === 429 ? 429 : response.status >= 500 ? 503 : 400);
    error.providerCode = typeof data.code === 'string' ? data.code : typeof data.error_code === 'string' ? data.error_code : '';
    error.providerStatus = response.status;
    throw error;
  }
  if (data.access_token && !data.expires_at && Number.isFinite(data.expires_in)) data.expires_at = Math.floor(Date.now() / 1000) + data.expires_in;
  return data;
}
let cachedSettings;
export async function authSettings() {
  if (!cachedSettings || cachedSettings.expires < Date.now()) cachedSettings = { value: await authRequest('/settings', { method: 'GET' }), expires: Date.now() + 30_000 };
  return cachedSettings.value;
}
export function assertVerifiedIdentity(identity) {
  if (!identity || typeof identity.id !== 'string' || typeof identity.email !== 'string' || !(identity.email_confirmed_at || identity.confirmed_at)) throw authError('Confirmá tu correo antes de ingresar.', 401);
  return identity;
}
export async function verifiedIdentity(tokens) {
  if (typeof tokens.access_token !== 'string' || typeof tokens.refresh_token !== 'string') throw authError('El servicio de cuentas no devolvió una sesión válida.', 401);
  return assertVerifiedIdentity(await authRequest('/user', { method: 'GET', accessToken: tokens.access_token }));
}
