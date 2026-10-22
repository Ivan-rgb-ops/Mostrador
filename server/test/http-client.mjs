export function testClient(base) {
  const jar = new Map();
  let csrf;
  const origin = () => typeof base === 'function' ? base() : base;
  const client = {
    cookie: () => [...jar].map(([name, value]) => `${name}=${value}`).join('; '),
    csrf: () => csrf,
    async request(method, route, body, headers = {}) {
      const mutation = !['GET', 'HEAD'].includes(method);
      if (mutation && route.startsWith('/api/') && !route.startsWith('/api/public/') && !csrf) await client.request('GET', '/api/auth/session');
      const form = body instanceof FormData;
      const response = await fetch(origin() + route, {
        method, redirect: 'manual', signal: AbortSignal.timeout(20_000),
        headers: { ...(body && !form ? { 'Content-Type': 'application/json' } : {}), ...(jar.size ? { Cookie: client.cookie() } : {}), ...(mutation ? { 'X-CSRF-Token': csrf || '', Origin: origin() } : {}), ...headers },
        body: body ? form ? body : JSON.stringify(body) : undefined,
      });
      for (const entry of response.headers.getSetCookie()) {
        const pair = entry.split(';')[0], split = pair.indexOf('=');
        if (entry.includes('Max-Age=0')) jar.delete(pair.slice(0, split)); else jar.set(pair.slice(0, split), pair.slice(split + 1));
      }
      const data = (response.headers.get('content-type') || '').includes('application/json') ? await response.json() : await response.text();
      if (data.csrfToken) csrf = data.csrfToken;
      return { status: response.status, data, headers: response.headers, client };
    },
  };
  return client;
}
