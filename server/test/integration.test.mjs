import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { createServer as createHttpServer } from 'node:http';
import { mkdtemp, rm, realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import crypto from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { testClient } from './http-client.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const serverRoot = path.join(root, 'server');

async function freePort() {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

async function boot(dataDir, overrides = {}, entry = 'server/src/index.js') {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [entry], { cwd: root, env: {
    ...process.env, NODE_ENV: 'test', DATABASE_URL: '', DATABASE_CA_FILE: '', DATA_DIR: dataDir, PORT: String(port), HOST: '127.0.0.1', PUBLIC_URL: base,
    LLM_PROVIDER: 'mock', AUTH_PROVIDER: 'local', AUTH_EMAIL_ENABLED: 'true', BETA_REGISTRATION_OPEN: 'true', BETA_MAX_ACCOUNTS: '100', SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '', JWT_SECRET: '', OLLAMA_API_KEY: '', GEMINI_API_KEY: '', OPENAI_API_KEY: '', GROQ_API_KEY: '', ...overrides,
  }, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', (value) => { output += value; });
  child.stderr.on('data', (value) => { output += value; });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { child.kill(); reject(new Error(`No arrancó la API: ${output}`)); }, 10_000);
    child.stdout.on('data', () => { if (output.includes('API lista')) { clearTimeout(timer); resolve(); } });
    child.once('error', (error) => { clearTimeout(timer); reject(error); });
    child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`La API terminó (${code}): ${output}`)); });
  });
  return { base, logs: () => output, async stop() { if (child.exitCode !== null) return; const done = once(child, 'exit'); child.kill(); await done; } };
}

function pdfFixture() {
  return readFileSync(new URL('./fixtures/catalogo.pdf', import.meta.url));
}

test('recorrido HTTP real con datos de prueba aislados', async (t) => {
  const dataDir = await mkdtemp(path.join(serverRoot, '.test-data-'));
  let api = await boot(dataDir);
  t.after(async () => {
    await api.stop();
    const actual = await realpath(dataDir);
    if (!actual.startsWith((await realpath(serverRoot)) + path.sep + '.test-data-')) throw new Error('Ruta de limpieza fuera del directorio de pruebas.');
    await rm(actual, { recursive: true });
  });
  async function request(method, route, body, token, headers = {}) {
    return (token || testClient(() => api.base)).request(method, route, body, headers);
  }
  let token, otherToken, botId, sourceId;
  const email = `owner-${crypto.randomUUID()}@example.test`;
  const password = 'Only-test-password-4173';

  await t.test('el panel exige autenticación', async () => {
    assert.equal((await request('GET', '/api/bots')).status, 401);
    assert.equal((await request('GET', '/api/health')).data.generative, false);
  });
  await t.test('entradas inválidas devuelven errores sin derribar el servidor', async () => {
    assert.equal((await request('POST', '/api/auth/register', { name: {}, email, password })).status, 400);
    assert.equal((await request('POST', '/api/auth/login', { email: [], password: {} })).status, 400);
    assert.equal((await request('GET', '/api/health')).status, 200);
  });
  await t.test('registro, sesión e ingreso funcionan', async () => {
    const created = await request('POST', '/api/auth/register', { legalVersion: '2026-10-22', name: 'Propietario de prueba', email, password });
    assert.equal(created.status, 201); token = created.client;
    assert.equal(created.data.token, undefined);
    assert.equal(created.data.user.passwordHash, undefined);
    assert.equal((await request('GET', '/api/auth/me', null, token)).data.user.email, email);
    assert.equal((await request('POST', '/api/auth/login', { email: email.toUpperCase(), password })).status, 200);
    assert.equal((await request('POST', '/api/auth/login', { email, password: 'incorrecta' })).status, 401);
  });
  await t.test('dos registros simultáneos no duplican una cuenta', async () => {
    const body = { legalVersion: '2026-10-22', name: 'Otra cuenta', email: `other-${crypto.randomUUID()}@example.test`, password };
    const results = await Promise.all([request('POST', '/api/auth/register', body), request('POST', '/api/auth/register', body)]);
    assert.deepEqual(results.map((value) => value.status).sort(), [201, 409]);
    otherToken = results.find((value) => value.status === 201).client;
  });
  await t.test('creación de un bot y aislamiento entre cuentas', async () => {
    const created = await request('POST', '/api/bots', { name: 'Tienda de prueba', systemPrompt: 'Respondé breve y no confirmes compras.', strictMode: true, fallbackMessage: 'No tengo ese dato de la tienda.' }, token);
    assert.equal(created.status, 201); botId = created.data.bot.id;
    assert.equal(created.data.bot.systemPrompt, 'Respondé breve y no confirmes compras.');
    assert.equal((await request('GET', `/api/bots/${botId}`, null, otherToken)).status, 404);
    assert.equal((await request('GET', '/api/bots', null, otherToken)).data.bots.length, 0);
  });
  await t.test('sin dominios el widget bloquea configuración y chat público', async () => {
    assert.equal((await request('GET', `/api/public/bots/${botId}/config`, null, null, { Origin: 'https://tienda.example' })).status, 403);
    assert.equal((await request('POST', `/api/public/bots/${botId}/chat`, { sessionId: crypto.randomUUID(), message: 'hola' }, null, { Origin: 'https://tienda.example' })).status, 403);
  });
  await t.test('una única fuente responde y el modo estricto no inventa datos', async () => {
    const source = await request('POST', `/api/bots/${botId}/sources/text`, { title: '', content: 'Horario: lunes a viernes de 9 a 18.' }, token);
    assert.equal(source.status, 201); sourceId = source.data.source.id;
    const reply = await request('POST', `/api/bots/${botId}/test-chat`, { message: 'horario' }, token);
    assert.equal(reply.status, 200); assert.match(reply.data.reply, /lunes a viernes/);
    const unknown = await request('POST', `/api/bots/${botId}/test-chat`, { message: 'astronautas marcianos' }, token);
    assert.equal(unknown.data.reply, 'No tengo ese dato de la tienda.');
    assert.equal((await request('POST', `/api/bots/${botId}/test-chat`, { message: {} }, token)).status, 400);
  });
  await t.test('preguntas/respuestas, TXT, HTML y PDF se convierten en conocimiento', async () => {
    assert.equal((await request('POST', `/api/bots/${botId}/sources/qa`, { question: '¿Hacen envíos?', answer: 'Enviamos a Rosario los martes.' }, token)).status, 201);
    for (const [name, content] of [['catalogo.txt', 'Vendemos cuadernos verdes.'], ['pagina.html', '<html><body><h1>Garantia de doce meses</h1><script>window.secret = 1;</script></body></html>'], ['catalogo.pdf', pdfFixture()]]) {
      const file = new FormData(); file.append('file', new Blob([content]), name);
      const result = await request('POST', `/api/bots/${botId}/sources/file`, file, token);
      assert.equal(result.status, 201, `${name}: ${JSON.stringify(result.data)} / ${api.logs()}`);
      if (name.endsWith('.html')) { assert.ok(!result.data.source.preview.includes('<h1>')); assert.ok(!result.data.source.preview.includes('window.secret')); }
    }
    const sources = await request('GET', `/api/bots/${botId}/sources`, null, token);
    assert.equal(sources.data.sources.length, 5);
  });
  await t.test('las URLs privadas y archivos no soportados se rechazan', async () => {
    assert.equal((await request('POST', `/api/bots/${botId}/sources/url`, { url: 'http://127.0.0.1/' }, token)).status, 400);
    const file = new FormData(); file.append('file', new Blob(['no ejecutable']), 'archivo.exe');
    assert.equal((await request('POST', `/api/bots/${botId}/sources/file`, file, token)).status, 400);
  });
  await t.test('importa texto de una web pública', { skip: process.env.RUN_NETWORK_TESTS !== '1' }, async () => {
    const result = await request('POST', `/api/bots/${botId}/sources/url`, { url: 'https://example.com/' }, token);
    assert.equal(result.status, 201, JSON.stringify(result.data));
    try { assert.ok(result.data.source.chars > 20); assert.equal(result.data.source.type, 'url'); }
    finally { await request('DELETE', `/api/bots/${botId}/sources/${result.data.source.id}`, null, token); }
  });
  await t.test('apariencia, borrador y configuración del widget se guardan correctamente', async () => {
    const appearance = { color: '#2646d6', title: 'Mi tienda', position: 'left', theme: 'light', avatar: 'bag' };
    assert.equal((await request('PUT', `/api/bots/${botId}`, { appearance, suggestions: ['¿Hacen envíos?'], allowedDomains: ['tienda.example'] }, token)).status, 200);
    const cfg = await request('GET', `/api/public/bots/${botId}/config`, null, null, { Origin: 'https://tienda.example' });
    assert.deepEqual(cfg.data.appearance, appearance); assert.equal(cfg.data.userId, undefined); assert.equal(cfg.data.systemPrompt, undefined);
    const preview = await request('POST', `/api/bots/${botId}/test-chat`, { message: 'astronautas marcianos', draft: { strictMode: true, fallbackMessage: 'Respuesta del borrador.' } }, token);
    assert.equal(preview.data.reply, 'Respuesta del borrador.');
    assert.equal((await request('GET', `/api/bots/${botId}`, null, token)).data.bot.fallbackMessage, 'No tengo ese dato de la tienda.');
  });
  await t.test('la restricción por dominio se aplica al widget', async () => {
    await request('PUT', `/api/bots/${botId}`, { allowedDomains: ['tienda.example'] }, token);
    assert.equal((await request('GET', `/api/public/bots/${botId}/config`)).status, 403);
    assert.equal((await request('GET', `/api/public/bots/${botId}/config`, null, null, { Origin: 'https://tienda.example' })).status, 200);
    assert.equal((await request('GET', `/api/public/bots/${botId}/config`, null, null, { Origin: 'https://otro.example' })).status, 403);
    assert.equal((await request('GET', `/api/public/bots/${botId}/config`, null, null, { Origin: 'https://sucursal.tienda.example' })).status, 200);
    for (const Origin of ['https://falsatienda.example', 'https://tienda.example.atacante.test', 'null', 'ftp://tienda.example']) {
      assert.equal((await request('GET', `/api/public/bots/${botId}/config`, null, null, { Origin })).status, 403);
    }
    assert.equal((await request('GET', `/api/public/bots/${botId}/config`, null, null, { Referer: 'https://tienda.example/catalogo' })).status, 200);
    await request('PUT', `/api/bots/${botId}`, { allowedDomains: [] }, token);
    assert.equal((await request('GET', `/api/public/bots/${botId}/config`, null, null, { Origin: 'https://tienda.example' })).status, 403);
  });
  await t.test('normaliza dominios y rechaza entradas inválidas sin cambios parciales', async () => {
    const updated = await request('PUT', `/api/bots/${botId}`, { allowedDomains: ['https://TIENDA.example/', 'tienda.example', 'http://localhost:4173'] }, token);
    assert.equal(updated.status, 200);
    assert.deepEqual(updated.data.bot.allowedDomains, ['tienda.example', 'localhost']);
    for (const allowedDomains of [['*.example.com'], ['https://user:pass@tienda.example'], ['ftp://tienda.example'], ['javascript:alert(1)'], ['https://tienda..example'], [null], 'tienda.example', Array(21).fill('tienda.example')]) {
      assert.equal((await request('PUT', `/api/bots/${botId}`, { name: 'No debe guardarse', allowedDomains }, token)).status, 400);
    }
    const saved = (await request('GET', `/api/bots/${botId}`, null, token)).data.bot;
    assert.equal(saved.name, 'Tienda de prueba');
    assert.deepEqual(saved.allowedDomains, ['tienda.example', 'localhost']);
  });
  await t.test('admite sitios de alojamiento, extensiones diversas y URLs completas', async () => {
    const allowedDomains = ['https://mi-tienda.vercel.app/', 'https://mi-web.pages.dev/catalogo?categoria=pan#productos', 'https://usuario.github.io/mi-proyecto/', 'mi-worker.workers.dev', 'mi-negocio.com.ar', 'tienda.online', 'cafetería.es', 'http://localhost:5173/demo'];
    const result = await request('PUT', `/api/bots/${botId}`, { allowedDomains }, token);
    assert.equal(result.status, 200);
    assert.deepEqual(result.data.bot.allowedDomains, ['mi-tienda.vercel.app', 'mi-web.pages.dev', 'usuario.github.io', 'mi-worker.workers.dev', 'mi-negocio.com.ar', 'tienda.online', 'xn--cafetera-i2a.es', 'localhost']);
    for (const Origin of ['https://mi-tienda.vercel.app', 'https://mi-web.pages.dev', 'https://usuario.github.io', 'https://mi-worker.workers.dev', 'https://mi-negocio.com.ar', 'https://tienda.online', 'https://cafetería.es', 'http://localhost:5173']) {
      assert.equal((await request('GET', `/api/public/bots/${botId}/config`, null, null, { Origin })).status, 200, Origin);
    }
    for (const Origin of ['https://otra-tienda.vercel.app', 'https://otra-web.pages.dev', 'https://otro-usuario.github.io']) {
      assert.equal((await request('GET', `/api/public/bots/${botId}/config`, null, null, { Origin })).status, 403, Origin);
    }
    await request('PUT', `/api/bots/${botId}`, { allowedDomains: ['tienda.example', 'localhost'] }, token);
  });
  await t.test('el chat público registra mensajes y estadísticas', async () => {
    const sessionId = crypto.randomUUID();
    const reply = await request('POST', `/api/public/bots/${botId}/chat`, { sessionId, message: 'horario' }, null, { Origin: 'https://tienda.example' });
    assert.equal(reply.status, 200); assert.match(reply.data.reply, /lunes a viernes/);
    const invalid = await request('POST', `/api/public/bots/${botId}/chat`, { sessionId, message: {} }, null, { Origin: 'https://tienda.example' });
    assert.equal(invalid.status, 400);
    assert.equal((await request('GET', `/api/bots/${botId}/conversations`, null, token)).data.conversations[0].count, 2);
    assert.equal((await request('GET', `/api/bots/${botId}/stats`, null, token)).data.messages, 1);
  });
  await t.test('se sirven el cliente real, las rutas de cuenta y el script del widget', async () => {
    const client = await request('GET', '/register'); assert.equal(client.status, 200); assert.match(client.data, /\/assets\/index-/);
    const widget = await request('GET', '/widget.js'); assert.equal(widget.status, 200); assert.match(widget.data, /api\/public\/bots/);
  });
  await t.test('cuentas, bots, fuentes y conversaciones sobreviven al reinicio', async () => {
    await api.stop(); api = await boot(dataDir);
    assert.equal((await request('GET', '/api/auth/me', null, token)).status, 200);
    assert.equal((await request('GET', `/api/bots/${botId}`, null, token)).data.bot.name, 'Tienda de prueba');
    assert.equal((await request('GET', `/api/bots/${botId}/sources`, null, token)).data.sources.length, 5);
    assert.equal((await request('GET', `/api/bots/${botId}/conversations`, null, token)).data.conversations.length, 1);
  });
  await t.test('eliminar datos propios limpia fuentes y conversaciones del bot', async () => {
    assert.equal((await request('DELETE', `/api/bots/${botId}/sources/${sourceId}`, null, token)).status, 200);
    assert.equal((await request('DELETE', `/api/bots/${botId}`, null, token)).status, 200);
    assert.equal((await request('GET', `/api/bots/${botId}`, null, token)).status, 404);
    assert.equal((await request('GET', '/api/bots', null, token)).data.bots.length, 0);
  });
});

test('cuentas Supabase, PKCE y sesiones con cookies: pruebas HTTP con proveedor aislado', async (t) => {
  const dataDir = await mkdtemp(path.join(serverRoot, '.test-data-'));
  writeFileSync(path.join(dataDir, 'db.json'), JSON.stringify({ users: [{ id: 'legacy-user', name: 'Cuenta local anterior', email: 'owner@example.test', passwordHash: 'not-a-real-hash' }], bots: [{ id: 'legacy-bot', userId: 'legacy-user', name: 'Bot local anterior' }], sources: [], conversations: [] }));
  const access = new Map(), refreshTokens = new Map(), codes = new Map(), captured = [];
  let refreshCount = 0, shortLifetime = false;
  const identity = (id, email, confirmed = true) => ({ id, email, email_confirmed_at: confirmed ? new Date().toISOString() : null, user_metadata: { name: id } });
  const owner = identity('owner-subject', 'owner@example.test'), other = identity('other-subject', 'other@example.test');
  const issue = (user) => {
    const result = { access_token: crypto.randomUUID(), refresh_token: crypto.randomUUID(), expires_in: shortLifetime ? 1 : 3600, user };
    access.set(result.access_token, user); refreshTokens.set(result.refresh_token, user); return result;
  };
  const upstream = createHttpServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://upstream.test');
      let text = ''; for await (const chunk of req) text += chunk;
      const body = text ? JSON.parse(text) : {}, user = access.get((req.headers.authorization || '').replace('Bearer ', ''));
      captured.push({ path: url.pathname, body });
      const reply = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
      if (url.pathname === '/auth/v1/settings') return reply(200, { external: { google: true, email: true }, mailer_autoconfirm: false });
      if (url.pathname === '/auth/v1/token') {
        const grant = url.searchParams.get('grant_type');
        if (grant === 'password') {
          if (body.password !== 'Only-test-password-4173') return reply(400, { code: 'invalid_credentials', msg: 'private-upstream-detail' });
          if (body.email === owner.email) return reply(200, issue(owner));
          if (body.email === other.email) return reply(200, issue(other));
          if (body.email === 'unconfirmed@example.test') return reply(200, issue(identity('unconfirmed', body.email, false)));
          return reply(400, { code: 'invalid_credentials' });
        }
        if (grant === 'pkce') {
          const record = codes.get(body.auth_code); codes.delete(body.auth_code);
          if (!record || crypto.createHash('sha256').update(body.code_verifier || '').digest('base64url') !== record.challenge) return reply(400, { code: 'bad_code_verifier' });
          return reply(200, issue(record.user));
        }
        if (grant === 'refresh_token') {
          const refreshUser = refreshTokens.get(body.refresh_token); refreshTokens.delete(body.refresh_token);
          if (!refreshUser) return reply(400, { code: 'refresh_token_not_found' });
          refreshCount++; return reply(200, issue(refreshUser));
        }
      }
      if (url.pathname === '/auth/v1/user') {
        if (!user) return reply(401, { code: 'bad_jwt' });
        return reply(200, user);
      }
      if (url.pathname === '/auth/v1/signup') {
        if (body.email === owner.email) return reply(422, { code: 'user_already_exists' });
        return reply(200, identity(crypto.randomUUID(), body.email, false));
      }
      if (url.pathname === '/auth/v1/recover') return reply(200, {});
      if (url.pathname === '/auth/v1/logout') return reply(200, {});
      reply(404, {});
    } catch { res.writeHead(500); res.end('{}'); }
  });
  upstream.listen(0, '127.0.0.1'); await once(upstream, 'listening');
  const options = { AUTH_PROVIDER: 'supabase', SUPABASE_URL: `http://127.0.0.1:${upstream.address().port}`, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_only-test' };
  let api = await boot(dataDir, options);
  t.after(async () => {
    await api.stop(); await new Promise((resolve) => upstream.close(resolve));
    const actual = await realpath(dataDir);
    if (!actual.startsWith((await realpath(serverRoot)) + path.sep + '.test-data-')) throw new Error('Limpieza fuera del directorio de pruebas.');
    await rm(actual, { recursive: true });
  });
  const client = () => testClient(() => api.base);
  const login = (who = owner.email) => client().request('POST', '/api/auth/login', { email: who, password: 'Only-test-password-4173' });
  let ownerClient, otherClient, botId;
  await t.test('sesión anónima devuelve CSRF, sin tokens ni claves del proveedor', async () => {
    const result = await client().request('GET', '/api/auth/session');
    assert.equal(result.status, 200); assert.equal(result.data.auth.googleEnabled, true); assert.equal(result.data.user, null);
    assert.ok(result.headers.get('set-cookie').includes('HttpOnly'));
    assert.ok(result.headers.get('set-cookie').includes('SameSite=Lax'));
    assert.equal(result.headers.get('cache-control'), 'no-store');
    assert.ok(!JSON.stringify(result.data).includes(options.SUPABASE_PUBLISHABLE_KEY));
  });
  await t.test('CSRF faltante, origen externo y token manipulado se rechazan', async () => {
    const direct = await fetch(api.base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: owner.email, password: 'Only-test-password-4173' }) });
    assert.equal(direct.status, 403);
    assert.equal((await client().request('POST', '/api/auth/login', { email: owner.email, password: 'Only-test-password-4173' }, { Origin: 'https://attacker.example' })).status, 403);
    assert.equal((await client().request('POST', '/api/auth/login', { email: owner.email, password: 'Only-test-password-4173' }, { 'X-CSRF-Token': 'forged' })).status, 403);
  });
  await t.test('credenciales inválidas y correo no confirmado no crean sesión', async () => {
    const invalid = await client().request('POST', '/api/auth/login', { email: owner.email, password: 'wrong' });
    const absent = await client().request('POST', '/api/auth/login', { email: 'absent@example.test', password: 'wrong' });
    assert.equal(invalid.status, 401); assert.deepEqual(invalid.data, absent.data);
    assert.ok(!JSON.stringify(invalid.data).includes('private-upstream-detail'));
    const unconfirmed = await login('unconfirmed@example.test');
    assert.equal(unconfirmed.status, 401); assert.equal((await unconfirmed.client.request('GET', '/api/bots')).status, 401);
  });
  await t.test('ingreso confirmado usa cookie opaca y almacena credenciales cifradas', async () => {
    const result = await login(); ownerClient = result.client;
    assert.equal(result.status, 200); assert.equal(result.data.user.emailVerified, true);
    assert.equal(result.data.token, undefined); assert.equal(result.data.access_token, undefined);
    const persisted = readFileSync(path.join(dataDir, 'db.json'), 'utf8');
    for (const token of access.keys()) assert.ok(!persisted.includes(token));
    for (const token of refreshTokens.keys()) assert.ok(!persisted.includes(token));
    assert.ok(!persisted.includes('Only-test-password-4173'));
    assert.ok(!persisted.includes(ownerClient.cookie().match(/mostrador_session=([^;]+)/)[1]));
    const created = await ownerClient.request('POST', '/api/bots', { name: 'Bot protegido' }); botId = created.data.bot.id;
    assert.equal(created.status, 201);
  });
  await t.test('cada identidad mantiene sus propios bots', async () => {
    assert.equal((await ownerClient.request('GET', '/api/bots/legacy-bot')).status, 404, 'Un email coincidente no debe apropiarse de una cuenta local previa');
    otherClient = (await login(other.email)).client;
    assert.equal((await otherClient.request('GET', `/api/bots/${botId}`)).status, 404);
    assert.equal((await otherClient.request('GET', '/api/bots')).data.bots.length, 0);
  });
  await t.test('registro nuevo y correo existente responden igual, sin iniciar sesión', async () => {
    const fresh = await client().request('POST', '/api/auth/register', { legalVersion: '2026-10-22', name: 'Test', email: 'new@example.test', password: 'Only-test-password-4173' });
    const existing = await client().request('POST', '/api/auth/register', { legalVersion: '2026-10-22', name: 'Test', email: owner.email, password: 'Only-test-password-4173' });
    assert.equal(fresh.status, 202); assert.deepEqual(fresh.data, existing.data);
    assert.equal((await fresh.client.request('GET', '/api/bots')).status, 401);
    assert.ok(captured.find((r) => r.path.endsWith('/signup')).body.code_challenge);
  });
  await t.test('Google usa PKCE, rechaza callback sin flujo y consume el código una sola vez', async () => {
    const google = await client().request('POST', '/api/auth/google', { legalVersion: '2026-10-22' });
    const url = new URL(google.data.url);
    assert.equal(url.searchParams.get('provider'), 'google');
    assert.equal(url.searchParams.get('redirect_to'), api.base + '/api/auth/callback');
    assert.equal(url.searchParams.get('code_challenge_method'), 's256');
    assert.ok(!google.data.url.includes('code_verifier'));
    const code = crypto.randomUUID(); codes.set(code, { challenge: url.searchParams.get('code_challenge'), user: owner });
    const noFlow = await client().request('GET', `/api/auth/callback?code=${code}`);
    assert.equal(noFlow.headers.get('location'), '/login?auth_error=callback');
    const success = await google.client.request('GET', `/api/auth/callback?code=${code}`);
    assert.equal(success.status, 303); assert.equal(success.headers.get('location'), '/app');
    const acceptedUser = JSON.parse(readFileSync(path.join(dataDir, 'db.json'), 'utf8')).users.find((u) => u.authSubject === owner.id);
    assert.equal(acceptedUser.legalAcceptance.version, '2026-10-22');
    assert.ok(acceptedUser.legalAcceptance.acceptedAt > 0);
    assert.equal((await google.client.request('GET', `/api/bots/${botId}`)).status, 200);
    const replay = await google.client.request('GET', `/api/auth/callback?code=${code}`);
    assert.equal(replay.headers.get('location'), '/login?auth_error=callback');
    const tampered = await client().request('POST', '/api/auth/google', { legalVersion: '2026-10-22' });
    const alteredCookie = tampered.client.cookie().replace(/(mostrador_flow=)(.)/, (_all, start, first) => start + (first === 'A' ? 'B' : 'A'));
    const failed = await tampered.client.request('GET', '/api/auth/callback?code=invalid', null, { Cookie: alteredCookie });
    assert.equal(failed.headers.get('location'), '/login?auth_error=callback');
  });
  await t.test('recuperación no revela cuentas y su sesión sólo permite cambiar contraseña', async () => {
    const flow = client();
    const known = await flow.request('POST', '/api/auth/forgot-password', { email: owner.email });
    const unknown = await client().request('POST', '/api/auth/forgot-password', { email: 'absent@example.test' });
    assert.equal(known.status, 202); assert.deepEqual(known.data, unknown.data);
    const challenge = captured.filter((r) => r.path.endsWith('/recover')).at(-2).body.code_challenge;
    const code = crypto.randomUUID(); codes.set(code, { challenge, user: owner });
    assert.equal((await flow.request('GET', `/api/auth/callback?code=${code}`)).headers.get('location'), '/reset-password');
    assert.equal((await flow.request('GET', '/api/bots')).status, 401);
    const session = await flow.request('GET', '/api/auth/session'); assert.equal(session.data.recovery, true); assert.equal(session.data.user, null);
    const changed = await flow.request('POST', '/api/auth/password', { password: 'Another-test-password-123' });
    assert.equal(changed.status, 200);
    assert.equal((await ownerClient.request('GET', '/api/bots')).status, 401);
    assert.equal((await flow.request('POST', '/api/auth/password', { password: 'Another-test-password-123' })).status, 401);
    assert.equal((await otherClient.request('GET', '/api/bots')).status, 200);
  });
  await t.test('renovaciones simultáneas no reutilizan el refresh token', async () => {
    shortLifetime = true; const result = await login(); shortLifetime = false;
    const before = refreshCount;
    const responses = await Promise.all([result.client.request('GET', '/api/bots'), result.client.request('GET', '/api/bots')]);
    assert.ok(responses.every((r) => r.status === 200)); assert.equal(refreshCount - before, 1);
  });
  await t.test('sesiones persisten tras reiniciar y cerrar sesión invalida una cookie copiada', async () => {
    const result = await login(), before = result.client.cookie();
    await api.stop(); api = await boot(dataDir, options);
    assert.equal((await result.client.request('GET', `/api/bots/${botId}`)).status, 200);
    assert.equal((await result.client.request('POST', '/api/auth/logout')).status, 200);
    const stolen = await fetch(api.base + '/api/bots', { headers: { Cookie: before } });
    assert.equal(stolen.status, 401);
  });
  await t.test('producción exige HTTPS/Supabase y emite cookies Secure con prefijo __Host-', async () => {
    await api.stop();
    await assert.rejects(boot(dataDir, { ...options, NODE_ENV: 'production', AUTH_PROVIDER: 'local', PUBLIC_URL: 'https://mostrador.example', JWT_SECRET: 'only-for-isolated-test-secret-at-least-32-chars' }), /En producción/);
    await assert.rejects(boot(dataDir, { ...options, NODE_ENV: 'production', PUBLIC_URL: 'https://mostrador.example', JWT_SECRET: 'only-for-isolated-test-secret-at-least-32-chars' }), /DATABASE_URL/);
    api = await boot(dataDir, { ...options, NODE_ENV: 'test', PUBLIC_URL: 'https://mostrador.example', JWT_SECRET: 'only-for-isolated-test-secret-at-least-32-chars' });
    const response = await client().request('GET', '/api/auth/session');
    const cookies = response.headers.get('set-cookie');
    assert.match(cookies, /__Host-mostrador_csrf=/); assert.match(cookies, /; Secure/); assert.match(cookies, /; HttpOnly/);
    assert.equal(response.headers.get('strict-transport-security'), 'max-age=31536000');
  });
});

test('adaptador Groq: contrato HTTP, configuración y errores sin exponer claves', async (t) => {
  const dataDir = await mkdtemp(path.join(serverRoot, '.test-data-'));
  let upstreamStatus = 200, lastRequest;
  const upstream = createHttpServer(async (req, res) => {
    let body = ''; for await (const chunk of req) body += chunk;
    lastRequest = { url: req.url, authorization: req.headers.authorization, body: JSON.parse(body) };
    res.writeHead(upstreamStatus, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(upstreamStatus === 200 ? { choices: [{ message: { content: 'Abrimos de lunes a viernes de 9 a 18.' } }] } : { error: { message: 'Detalle privado del proveedor que no debe llegar al cliente.' } }));
  });
  upstream.listen(0, '127.0.0.1'); await once(upstream, 'listening');
  const options = { LLM_PROVIDER: 'groq', GROQ_API_KEY: 'test-only-not-a-real-key', GROQ_MODEL: 'openai/gpt-oss-20b', GROQ_BASE_URL: `http://127.0.0.1:${upstream.address().port}/openai/v1` };
  let api = await boot(dataDir, options);
  t.after(async () => {
    await api.stop(); await new Promise((resolve) => upstream.close(resolve));
    const actual = await realpath(dataDir);
    if (!actual.startsWith((await realpath(serverRoot)) + path.sep + '.test-data-')) throw new Error('Limpieza fuera de pruebas.');
    await rm(actual, { recursive: true });
  });
  const request = async (route, body, token) => {
    return (token || testClient(() => api.base)).request(body ? 'POST' : 'GET', route, body);
  };
  const account = await request('/api/auth/register', { legalVersion: '2026-10-22', name: 'Groq test', email: 'groq@example.test', password: 'Only-test-password-4173' });
  const token = account.client;
  const bot = await request('/api/bots', { name: 'Horarios' }, token);
  const route = `/api/bots/${bot.data.bot.id}/test-chat`;
  await request(`/api/bots/${bot.data.bot.id}/sources/text`, { content: 'Horario: lunes a viernes de 9 a 18.' }, token);
  const status = await request('/api/bots/providers/status', null, token);
  assert.equal(status.data.configured, true); assert.equal(status.data.model, options.GROQ_MODEL);
  assert.ok(!JSON.stringify(status.data).includes(options.GROQ_API_KEY));
  const reply = await request(route, { message: 'horario', history: [{ role: 'assistant', content: 'Hola' }] }, token);
  assert.equal(reply.status, 200); assert.match(reply.data.reply, /9 a 18/);
  assert.equal(lastRequest.url, '/openai/v1/chat/completions');
  assert.equal(lastRequest.authorization, `Bearer ${options.GROQ_API_KEY}`);
  assert.equal(lastRequest.body.model, options.GROQ_MODEL);
  assert.equal(lastRequest.body.include_reasoning, false);
  assert.equal(lastRequest.body.reasoning_effort, 'low');
  assert.equal(lastRequest.body.max_completion_tokens, 2048);
  assert.match(lastRequest.body.messages[0].content, /lunes a viernes/);
  assert.equal(lastRequest.body.messages.at(-1).content, 'horario');
  for (const code of [401, 429]) {
    upstreamStatus = code;
    const result = await request(route, { message: 'horario' }, token);
    assert.equal(result.status, 502); assert.match(result.data.error, new RegExp(String(code)));
    assert.ok(!JSON.stringify(result.data).includes('Detalle privado'));
    assert.ok(!JSON.stringify(result.data).includes(options.GROQ_API_KEY));
  }
  await api.stop(); api = await boot(dataDir, { ...options, GROQ_API_KEY: '' });
  assert.equal((await request('/api/health')).data.generative, false);
  const missingKey = await request(route, { message: 'horario' }, token);
  assert.equal(missingKey.status, 502); assert.match(missingKey.data.error, /Falta GROQ_API_KEY/);
});

test('cuotas, movimientos y soporte por cuenta', async (t) => {
  const dataDir = await mkdtemp(path.join(serverRoot, '.test-data-'));
  let calls = 0, failing = false;
  const upstream = createHttpServer(async (req, res) => {
    for await (const _ of req) {} calls++;
    await new Promise((resolve) => setTimeout(resolve, 80));
    res.writeHead(failing ? 500 : 200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: 'Respuesta de prueba.' } }] }));
  });
  upstream.listen(0, '127.0.0.1'); await once(upstream, 'listening');
  const options = { LLM_PROVIDER: 'groq', GROQ_API_KEY: 'fake-quota-key', GROQ_BASE_URL: `http://127.0.0.1:${upstream.address().port}`, TRIAL_RESPONSES: '2' };
  let api = await boot(dataDir, options);
  t.after(async () => { await api.stop(); await new Promise((resolve) => upstream.close(resolve)); const actual = await realpath(dataDir); if (!actual.startsWith((await realpath(serverRoot)) + path.sep + '.test-data-')) throw new Error('Ruta de pruebas inválida.'); await rm(actual, { recursive: true }); });
  const owner = testClient(() => api.base), other = testClient(() => api.base);
  let ownerId, botId, otherBotId, ticketId;
  await t.test('cuentas reciben su saldo una sola vez y no pueden acreditarlo desde el cliente', async () => {
    assert.equal((await owner.request('GET', '/api/account/usage')).status, 401);
    const a = await owner.request('POST', '/api/auth/register', { legalVersion: '2026-10-22', name: 'Dueño', email: 'quota-owner@example.test', password: 'Only-test-password-4173' }); ownerId = a.data.user.id;
    await other.request('POST', '/api/auth/register', { legalVersion: '2026-10-22', name: 'Otra cuenta', email: 'quota-other@example.test', password: 'Only-test-password-4173' });
    for (let i = 0; i < 2; i++) assert.equal((await owner.request('GET', '/api/account/usage')).data.balance, 2);
    assert.equal((await owner.request('GET', '/api/account/movements')).data.total, 1);
    assert.equal((await owner.request('POST', '/api/account/admin/grants', { userId: ownerId, responses: 999, reference: crypto.randomUUID(), reason: 'No autorizado' })).status, 403);
    botId = (await owner.request('POST', '/api/bots', { name: 'Bot con cuota', allowedDomains: ['tienda.example'] })).data.bot.id;
    otherBotId = (await other.request('POST', '/api/bots', { name: 'Otro bot' })).data.bot.id;
  });
  await t.test('el editor consume una respuesta y el modo estricto sin contexto no consume', async () => {
    assert.equal((await owner.request('POST', `/api/bots/${botId}/test-chat`, { message: 'hola', draft: { strictMode: true } })).status, 200);
    assert.equal(calls, 0);
    assert.equal((await owner.request('POST', `/api/bots/${botId}/test-chat`, { message: 'hola' })).status, 200);
    const usage = (await owner.request('GET', '/api/account/usage')).data;
    assert.equal(usage.balance, 1); assert.equal(usage.used, 1); assert.equal(usage.reserved, 0);
  });
  await t.test('dos consultas simultáneas no gastan dos veces la última unidad', async () => {
    const results = await Promise.all([owner.request('POST', `/api/bots/${botId}/test-chat`, { message: 'una' }), owner.request('POST', `/api/bots/${botId}/test-chat`, { message: 'otra' })]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 429]); assert.equal(calls, 2);
    const publicResult = await testClient(() => api.base).request('POST', `/api/public/bots/${botId}/chat`, { sessionId: crypto.randomUUID(), message: 'hola' }, { Origin: 'https://tienda.example' });
    assert.equal(publicResult.status, 429); assert.equal(publicResult.data.code, 'quota_exhausted'); assert.equal(calls, 2);
    assert.equal((await other.request('GET', '/api/account/usage')).data.balance, 2);
  });
  await t.test('un fallo del proveedor devuelve la reserva y queda registrado', async () => {
    failing = true;
    assert.equal((await other.request('POST', `/api/bots/${otherBotId}/test-chat`, { message: 'hola' })).status, 502);
    failing = false;
    assert.equal((await other.request('GET', '/api/account/usage')).data.balance, 2);
    const list = (await other.request('GET', '/api/account/movements')).data.movements;
    assert.deepEqual(list.map((m) => m.amount), [1, -1, 2]);
    assert.equal(list[0].type, 'refund'); assert.equal(list[1].status, 'cancelled');
    assert.ok(list.every((m) => m.userId !== ownerId));
  });
  await t.test('reiniciar conserva saldo sin otorgarlo otra vez y recupera reservas interrumpidas', async () => {
    await api.stop();
    const file = path.join(dataDir, 'db.json'), data = JSON.parse(readFileSync(file, 'utf8'));
    const wallet = data.wallets.find((w) => w.userId !== ownerId); wallet.balance--;
    data.movements.push({ id: 'interrupted-reservation', userId: wallet.userId, amount: -1, balanceAfter: wallet.balance, type: 'response', status: 'pending', createdAt: Date.now() });
    writeFileSync(file, JSON.stringify(data));
    api = await boot(dataDir, { ...options, TRIAL_RESPONSES: '100', SUPPORT_ADMIN_USER_IDS: ownerId });
    assert.equal((await owner.request('GET', '/api/account/usage')).data.balance, 0);
    assert.equal((await other.request('GET', '/api/account/usage')).data.balance, 2);
    const count = (await other.request('GET', '/api/account/movements')).data.total;
    await api.stop(); api = await boot(dataDir, { ...options, SUPPORT_ADMIN_USER_IDS: ownerId });
    assert.equal((await other.request('GET', '/api/account/movements')).data.total, count);
  });
  await t.test('soporte conserva consultas propias y sólo un administrador puede responder', async () => {
    const result = await other.request('POST', '/api/account/contact', { subject: 'Necesito más respuestas', message: 'Quiero consultar cómo ampliar mi saldo.' });
    assert.equal(result.status, 201); ticketId = result.data.ticket.id;
    assert.equal((await owner.request('GET', '/api/account/contact')).data.tickets.length, 0);
    assert.equal((await other.request('GET', '/api/account/admin/tickets')).status, 403);
    assert.equal((await other.request('POST', `/api/account/admin/tickets/${ticketId}/reply`, { message: 'No autorizado' })).status, 403);
    assert.equal((await owner.request('GET', '/api/account/admin/tickets')).data.tickets.length, 1);
    assert.equal((await owner.request('POST', `/api/account/admin/tickets/${ticketId}/reply`, { message: 'Ya revisamos tu consulta.' })).status, 200);
    assert.equal((await other.request('GET', '/api/account/contact')).data.tickets[0].replies[0].message, 'Ya revisamos tu consulta.');
  });
  await t.test('acreditaciones manuales requieren permisos y no se duplican al reintentar', async () => {
    const body = { userId: ownerId, responses: 5, reason: 'Prueba controlada', reference: crypto.randomUUID() };
    assert.equal((await owner.request('POST', '/api/account/admin/grants', body)).data.applied, true);
    assert.equal((await owner.request('POST', '/api/account/admin/grants', body)).data.applied, false);
    assert.equal((await owner.request('GET', '/api/account/usage')).data.balance, 5);
    const data = (await owner.request('GET', '/api/account/movements')).data;
    assert.equal(data.movements.filter((m) => m.type === 'manual').length, 1);
  });
});

test('MCP: conexión real al protocolo, token cifrado, selección y ejecución con Groq simulado', async (t) => {
  const dataDir = await mkdtemp(path.join(serverRoot, '.test-data-'));
  const secret = 'mcp-test-private-token', seen = [], seenPaths = [];
  let mcpCalls = 0, allowReading = true, modelCalls = 0;
  const schema = { type: 'object', properties: { product: { type: 'string' } }, required: ['product'] };
  const upstream = createHttpServer(async (req, res) => {
    seenPaths.push(req.url);
    if (req.url === '/redirect') { res.writeHead(302, { Location: '/capture' }); return res.end(); }
    if (req.method === 'GET') { res.writeHead(405); return res.end(); }
    let raw = ''; for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : {};
    if (req.url === '/llm/chat/completions') {
      modelCalls++;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ choices: [{ message: body.tools ? { role: 'assistant', content: null, tool_calls: [{ id: 'tool-call-test', type: 'function', function: { name: 'mcp_0', arguments: '{"product":"pan"}' } }] } : { role: 'assistant', content: 'Hay 7 panes disponibles.' } }] }));
    }
    seen.push(req.headers.authorization);
    if (req.headers.authorization !== `Bearer ${secret}`) { res.writeHead(401); return res.end(); }
    if (body.id === undefined) { res.writeHead(202); return res.end(); }
    let result;
    if (body.method === 'initialize') result = { protocolVersion: body.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'Test MCP', version: '1.0.0' } };
    else if (body.method === 'tools/list') result = { tools: [{ name: 'stock', description: `Consultar existencias. ${secret}`, inputSchema: schema, annotations: { readOnlyHint: allowReading, destructiveHint: false } }, { name: 'delete_item', inputSchema: schema, annotations: { destructiveHint: true } }] };
    else if (body.method === 'tools/call') { mcpCalls++; assert.equal(body.params.name, 'stock'); assert.equal(body.params.arguments.product, 'pan'); result = { content: [{ type: 'text', text: 'Stock de pan: 7' }] }; }
    else { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, error: { code: -32601, message: 'Method not found' } })); }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result }));
  });
  upstream.listen(0, '127.0.0.1'); await once(upstream, 'listening');
  const origin = `http://127.0.0.1:${upstream.address().port}`;
  const api = await boot(dataDir, { MCP_TEST_ORIGIN: origin, LLM_PROVIDER: 'groq', GROQ_API_KEY: 'test-model-key', GROQ_BASE_URL: origin + '/llm' });
  t.after(async () => { await api.stop(); await new Promise((resolve) => upstream.close(resolve)); const actual = await realpath(dataDir); if (!actual.startsWith((await realpath(serverRoot)) + path.sep + '.test-data-')) throw new Error('Ruta inválida.'); await rm(actual, { recursive: true }); });
  const owner = testClient(api.base), other = testClient(api.base);
  let serverId, botId;
  await t.test('la conexión requiere cuenta y protege credenciales del endpoint', async () => {
    assert.equal((await owner.request('GET', '/api/mcp')).status, 401);
    await owner.request('POST', '/api/auth/register', { legalVersion: '2026-10-22', name: 'MCP owner', email: 'mcp-owner@example.test', password: 'Only-test-password-4173' });
    await other.request('POST', '/api/auth/register', { legalVersion: '2026-10-22', name: 'MCP other', email: 'mcp-other@example.test', password: 'Only-test-password-4173' });
    const result = await owner.request('POST', '/api/mcp', { name: 'Inventario', url: origin + '/mcp', token: secret });
    assert.equal(result.status, 201, JSON.stringify(result.data)); serverId = result.data.server.id;
    assert.equal(result.data.server.hasToken, true); assert.ok(!JSON.stringify(result.data).includes(secret)); assert.equal(result.data.server.credentials, undefined);
    assert.ok(seen.length >= 2 && seen.every((value) => value === `Bearer ${secret}`));
    assert.ok(!readFileSync(path.join(dataDir, 'db.json'), 'utf8').includes(secret));
    assert.equal((await other.request('GET', '/api/mcp')).data.servers.length, 0);
    assert.equal((await other.request('DELETE', `/api/mcp/${serverId}`)).status, 404);
  });
  await t.test('se bloquean redes privadas, protocolos y credenciales en URL', async () => {
    for (const url of ['https://127.0.0.1/mcp', 'file:///etc/passwd', 'https://user:password@example.com/mcp', 'https://localhost/mcp']) assert.equal((await owner.request('POST', '/api/mcp', { name: 'No permitido', url })).status, 400);
    assert.equal((await other.request('POST', '/api/mcp', { name: 'Redirección', url: origin + '/redirect', token: secret })).status, 400);
    assert.ok(!seenPaths.includes('/capture'));
  });
  await t.test('sólo se vinculan herramientas de lectura de la misma cuenta', async () => {
    botId = (await owner.request('POST', '/api/bots', { name: 'Inventario' })).data.bot.id;
    const otherBot = (await other.request('POST', '/api/bots', { name: 'Ajeno' })).data.bot.id;
    assert.equal((await other.request('PUT', `/api/bots/${otherBot}`, { mcpTools: [{ serverId, name: 'stock' }] })).status, 400);
    assert.equal((await owner.request('PUT', `/api/bots/${botId}`, { mcpTools: [{ serverId, name: 'delete_item' }] })).status, 400);
    assert.equal((await owner.request('PUT', `/api/bots/${botId}`, { mcpTools: [{ serverId, name: 'stock' }] })).status, 200);
  });
  await t.test('el bot ejecuta una herramienta habilitada y descuenta una respuesta final', async () => {
    const response = await owner.request('POST', `/api/bots/${botId}/test-chat`, { message: '¿Cuántos panes hay?' });
    assert.equal(response.status, 200, JSON.stringify(response.data)); assert.match(response.data.reply, /7 panes/);
    assert.equal(mcpCalls, 1); assert.equal(modelCalls, 2);
    assert.equal((await owner.request('GET', '/api/account/usage')).data.balance, 99);
  });
  await t.test('un cambio del permiso remoto bloquea la ejecución y devuelve el saldo', async () => {
    allowReading = false;
    assert.equal((await owner.request('POST', `/api/bots/${botId}/test-chat`, { message: '¿Cuántos panes hay?' })).status, 502);
    assert.equal(mcpCalls, 1); assert.equal((await owner.request('GET', '/api/account/usage')).data.balance, 99);
  });
  await t.test('desconectar elimina vínculos y no revela tokens en las listas', async () => {
    assert.ok(!JSON.stringify((await owner.request('GET', '/api/mcp')).data).includes(secret));
    assert.equal((await owner.request('DELETE', `/api/mcp/${serverId}`)).status, 200);
    assert.deepEqual((await owner.request('GET', `/api/bots/${botId}`)).data.bot.mcpTools, []);
  });
});

test('arranque Render: URL automática y beta sin contraseña', async (t) => {
  const dataDir = await mkdtemp(path.join(serverRoot, '.test-data-'));
  const api = await boot(dataDir, { AUTH_EMAIL_ENABLED: 'false', BETA_REGISTRATION_OPEN: 'false', PUBLIC_URL: '', RENDER_EXTERNAL_URL: 'https://render-test.example' }, 'scripts/render-start.mjs');
  t.after(async () => {
    await api.stop(); const target = await realpath(dataDir);
    if (!target.startsWith((await realpath(serverRoot)) + path.sep + '.test-data-')) throw new Error('Limpieza fuera de pruebas.');
    await rm(target, { recursive: true });
  });
  const visitor = testClient(() => api.base);
  const session = await visitor.request('GET', '/api/auth/session');
  assert.equal(session.data.auth.emailEnabled, false); assert.equal(session.data.auth.invitationOnly, true);
  assert.match(session.headers.get('set-cookie'), /__Host-mostrador_csrf=.*Secure/);
  for (const route of ['register', 'login', 'forgot-password', 'password']) {
    const result = await visitor.request('POST', '/api/auth/' + route, { email: 'owner@example.test', name: 'Test', password: 'Only-test-password-4173', legalVersion: '2026-10-22' }, { Origin: 'https://render-test.example' });
    assert.equal(result.status, 403); assert.match(result.data.error, /Google/);
  }
  assert.equal((await visitor.request('GET', '/api/health')).status, 200);
});

test('Render rechaza un entorno incompleto antes de conectar servicios externos', () => {
  const result = spawnSync(process.execPath, ['scripts/render-start.mjs'], { cwd: root, encoding: 'utf8', env: { ...process.env,
    RENDER: 'true', NODE_ENV: 'production', PUBLIC_URL: '', RENDER_EXTERNAL_URL: '', JWT_SECRET: '', DATABASE_URL: '', SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '', GROQ_API_KEY: '' } });
  assert.equal(result.status, 1); assert.match(result.stderr, /Falta configurar en Render/);
});
