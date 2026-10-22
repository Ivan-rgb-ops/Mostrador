import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { mkdtemp, rm, realpath } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { testClient } from './http-client.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const serverRoot = path.join(root, 'server');
test('documentos, aceptación y solicitudes públicas: seguridad y persistencia', async (t) => {
  const dataDir = await mkdtemp(path.join(serverRoot, '.test-data-'));
  let child, base, output = '';
  async function start(overrides = {}) {
    const socket = createServer(); socket.listen(0, '127.0.0.1'); await once(socket, 'listening');
    const port = socket.address().port; await new Promise((resolve) => socket.close(resolve));
    base = `http://127.0.0.1:${port}`; output = '';
    child = spawn(process.execPath, ['server/src/index.js'], { cwd: root, env: { ...process.env,
      NODE_ENV: 'test', DATABASE_URL: '', DATABASE_CA_FILE: '', DATA_DIR: dataDir, HOST: '127.0.0.1', PORT: String(port), PUBLIC_URL: base,
      AUTH_PROVIDER: 'local', AUTH_EMAIL_ENABLED: 'true', BETA_REGISTRATION_OPEN: 'true', BETA_MAX_ACCOUNTS: '100', LLM_PROVIDER: 'mock', JWT_SECRET: '', SUPPORT_ADMIN_USER_IDS: '',
      LEGAL_OPERATOR_NAME: '', LEGAL_OPERATOR_ADDRESS: '', LEGAL_CONTACT_EMAIL: '', LEGAL_HOST_REGION: '', LEGAL_PUBLICATION_APPROVED: 'false', ...overrides,
    }, stdio: ['ignore', 'pipe', 'pipe'] });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { child.kill(); reject(new Error(output)); }, 12_000);
      child.stdout.on('data', (chunk) => { output += chunk; if (output.includes('API lista')) { clearTimeout(timer); resolve(); } });
      child.stderr.on('data', (chunk) => { output += chunk; });
      child.once('error', (e) => { clearTimeout(timer); reject(e); });
      child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`API ${code}: ${output}`)); });
    });
  }
  async function stop() { if (child && child.exitCode === null) { const end = once(child, 'exit'); child.kill(); await end; } }
  t.after(async () => { await stop(); const target = await realpath(dataDir); if (!target.startsWith((await realpath(serverRoot)) + path.sep + '.test-data-')) throw new Error('Limpieza fuera de pruebas.'); await rm(target, { recursive: true }); });
  await start();
  const visitor = testClient(() => base), owner = testClient(() => base), other = testClient(() => base);
  const credentials = { name: 'Legal test', email: 'legal-owner@example.test', password: 'Only-test-password-4173' };
  const requestBody = { name: 'Visitante', email: credentials.email, kind: 'deletion', subject: 'Eliminar mi conversación', message: 'Hablé con el bot de la tienda. Solicito revisar la eliminación.' };
  let ownerId, reference;
  await t.test('la configuración pública no inventa titular ni declara aprobación', async () => {
    const result = await visitor.request('GET', '/api/legal/config');
    assert.equal(result.status, 200); assert.equal(result.data.draft, true); assert.equal(result.data.operatorName, '');
    assert.equal(result.data.version, '2026-10-22'); assert.equal(result.data.requestsMonitored, false);
    assert.ok(result.data.missing.includes('Nombre del titular'));
    assert.equal(result.data.jwtSecret, undefined); assert.equal(result.data.supportAdminIds, undefined);
    assert.equal(result.headers.get('cache-control'), 'no-store');
  });
  await t.test('el registro y Google rechazan aceptación ausente o desactualizada', async () => {
    for (const legalVersion of [undefined, '2020-01-01', {}]) {
      assert.equal((await owner.request('POST', '/api/auth/register', { ...credentials, legalVersion })).status, 400);
      assert.equal((await owner.request('POST', '/api/auth/google', { legalVersion })).status, 400);
    }
    const result = await owner.request('POST', '/api/auth/register', { ...credentials, legalVersion: '2026-10-22' });
    assert.equal(result.status, 201); ownerId = result.data.user.id;
    await other.request('POST', '/api/auth/register', { ...credentials, email: 'legal-other@example.test', legalVersion: '2026-10-22' });
    const saved = JSON.parse(readFileSync(path.join(dataDir, 'db.json'), 'utf8')).users.find((u) => u.id === ownerId);
    assert.equal(saved.legalAcceptance.version, '2026-10-22'); assert.ok(saved.legalAcceptance.acceptedAt > 0);
    assert.deepEqual(saved.legalAcceptance.documents, ['terms', 'privacy', 'data-processing']);
    assert.equal(saved.legalAcceptanceHistory.length, 1);
  });
  await t.test('el formulario exige CSRF y rechaza otros sitios', async () => {
    const plain = await fetch(base + '/api/legal/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(requestBody) });
    assert.equal(plain.status, 403);
    assert.equal((await visitor.request('POST', '/api/legal/requests', requestBody, { Origin: 'https://another.example' })).status, 403);
  });
  await t.test('se validan email, tipo y longitud sin crear pedidos inválidos', async () => {
    const invalid = testClient(() => base);
    for (const patch of [{ email: 'invalid' }, { kind: 'admin' }, { message: 'corto' }, { message: 'x'.repeat(4001) }]) {
      assert.equal((await invalid.request('POST', '/api/legal/requests', { ...requestBody, ...patch })).status, 400);
    }
    assert.equal(JSON.parse(readFileSync(path.join(dataDir, 'db.json'), 'utf8')).supportTickets.length, 0);
  });
  // Restart resets the in-memory IP limiter after deliberate invalid submissions.
  await stop(); await start({ SUPPORT_ADMIN_USER_IDS: ownerId });
  await t.test('recibe pedidos sin cuenta sin vincularlos por coincidencia de correo', async () => {
    const result = await visitor.request('POST', '/api/legal/requests', requestBody);
    assert.equal(result.status, 201, output); reference = result.data.reference;
    assert.match(reference, /^[a-f0-9]{32}$/); assert.equal(result.data.user, undefined);
    const data = JSON.parse(readFileSync(path.join(dataDir, 'db.json'), 'utf8'));
    assert.ok(data.users.some((u) => u.id === ownerId), 'Un pedido no elimina al usuario');
    const ticket = data.supportTickets.find((r) => r.id === reference);
    assert.equal(ticket.userId, null); assert.equal(ticket.contactVerified, false);
    assert.equal((await owner.request('GET', '/api/account/contact')).data.tickets.length, 0);
  });
  await t.test('no expone pedidos ni confirma cuentas mediante consultas públicas', async () => {
    assert.equal((await visitor.request('GET', '/api/account/admin/tickets')).status, 401);
    assert.equal((await other.request('GET', '/api/account/admin/tickets')).status, 403);
    assert.equal((await visitor.request('GET', `/api/legal/requests/${reference}`)).status, 404);
    const result = await visitor.request('POST', '/api/legal/requests', { ...requestBody, email: 'nonexistent@example.test' });
    assert.equal(result.status, 201); assert.equal(result.data.userExists, undefined);
  });
  await t.test('un pedido autenticado se ve sólo en su cuenta y en administración', async () => {
    const result = await owner.request('POST', '/api/legal/requests', { ...requestBody, kind: 'access' });
    assert.equal(result.status, 201);
    const own = (await owner.request('GET', '/api/account/contact')).data.tickets;
    assert.equal(own.length, 1); assert.equal(own[0].contactVerified, true);
    assert.equal((await other.request('GET', '/api/account/contact')).data.tickets.length, 0);
    const all = (await owner.request('GET', '/api/account/admin/tickets')).data.tickets;
    assert.equal(all.length, 3); assert.ok(all.some((r) => r.id === reference));
  });
  await t.test('persiste los pedidos y sólo retira el estado borrador al completar la configuración', async () => {
    await stop(); await start({ SUPPORT_ADMIN_USER_IDS: ownerId, LEGAL_OPERATOR_NAME: 'Titular de prueba', LEGAL_OPERATOR_ADDRESS: 'Domicilio comercial de prueba', LEGAL_CONTACT_EMAIL: 'support@example.test', LEGAL_HOST_REGION: 'Región de prueba', LEGAL_PUBLICATION_APPROVED: 'true' });
    assert.equal((await visitor.request('GET', '/api/legal/config')).data.draft, false);
    const all = (await owner.request('GET', '/api/account/admin/tickets')).data.tickets;
    assert.equal(all.length, 3); assert.ok(all.some((r) => r.id === reference));
  });
  await t.test('limita el envío público por IP', async () => {
    for (let i = 0; i < 5; i++) assert.equal((await visitor.request('POST', '/api/legal/requests', requestBody)).status, 201);
    assert.equal((await visitor.request('POST', '/api/legal/requests', requestBody)).status, 429);
  });
});
