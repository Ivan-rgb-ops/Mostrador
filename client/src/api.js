// Sessions stay in HttpOnly cookies. Remove the legacy browser token on upgrade.
try { localStorage.removeItem('cc_token'); } catch { /* Storage may be disabled. */ }
let csrf;
let initializing;
async function session() {
  if (!initializing) initializing = fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' }).then(async (response) => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'No se pudo comprobar tu sesión.');
    csrf = data.csrfToken;
    return data;
  }).finally(() => { initializing = null; });
  return initializing;
}
async function request(method, path, body, retry = true) {
  const mutation = !['GET', 'HEAD'].includes(method);
  if (mutation && !csrf) await session();
  const isForm = body instanceof FormData;
  const res = await fetch('/api' + path, {
    method, credentials: 'same-origin', cache: 'no-store',
    headers: { ...(mutation ? { 'X-CSRF-Token': csrf } : {}), ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? isForm ? body : JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (data.csrfToken) csrf = data.csrfToken;
  if (!res.ok) {
    if (res.status === 403 && data.code === 'csrf_invalid' && retry) {
      await session(); return request(method, path, body, false);
    }
    if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('cc-logout'));
    throw new Error(data.error || 'Algo salió mal. Probá de nuevo.');
  }
  return data;
}
export const api = {
  session,
  get: (p) => request('GET', p),
  post: (p, b) => request('POST', p, b ?? {}),
  put: (p, b) => request('PUT', p, b),
  del: (p) => request('DELETE', p),
};
