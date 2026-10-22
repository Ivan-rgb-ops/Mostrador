import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { createServer as httpServer } from 'node:http';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import { PostgresStore, connectionOptions, emptyState } from '../src/storage/postgres.js';
import { encryptBackup, decryptBackup } from '../src/storage/backup.js';
import { testClient } from './http-client.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), serverRoot = path.join(root, 'server');
async function freePort() {
  const server = createServer(); server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const port = server.address().port; await new Promise((resolve) => server.close(resolve)); return port;
}
test('PostgreSQL real: migración, bloqueo, restauración, cuotas y reinicios', { timeout: 150_000 }, async (t) => {
  // PostgreSQL's Windows binaries need an ASCII data path; Windows TEMP uses the short user path.
  const directory = await mkdtemp(path.join(os.tmpdir(), 'mostrador-pg-test-'));
  const port = await freePort(), password = crypto.randomBytes(24).toString('hex');
  const cluster = new EmbeddedPostgres({ databaseDir: path.join(directory, 'cluster'), port, user: 'postgres', password, persistent: true,
    createPostgresUser: false, initdbFlags: ['--locale=C', '--encoding=UTF8'], postgresFlags: ['-h', '127.0.0.1'], onLog: () => {}, onError: () => {} });
  const stores = new Set(); let api, provider, clusterStarted = false;
  async function stopApi() { if (api && api.exitCode === null) { const done = once(api, 'exit'); api.kill(); await done; } }
  t.after(async () => {
    await stopApi(); for (const store of stores) await store.close().catch(() => {});
    if (provider) await new Promise((resolve) => provider.close(resolve));
    if (clusterStarted) await cluster.stop();
    const target = await realpath(directory), parent = await realpath(os.tmpdir());
    if (!target.startsWith(parent + path.sep + 'mostrador-pg-test-')) throw new Error('Limpieza fuera del directorio de pruebas.');
    await rm(target, { recursive: true });
  });
  await cluster.initialise(); await cluster.start(); clusterStarted = true;
  for (const name of ['storage_test', 'app_test', 'restore_test']) await cluster.createDatabase(name);
  const url = (name) => `postgresql://postgres:${password}@127.0.0.1:${port}/${name}`;
  async function storeFor(name) { const store = new PostgresStore(connectionOptions(url(name), { ssl: false })); stores.add(store); await store.connect(); return store; }
  await t.test('migración idempotente, tablas privadas y un único escritor', async () => {
    const store = await storeFor('storage_test');
    await store.client.query('CREATE ROLE anon; CREATE ROLE authenticated');
    await store.migrate(); await store.migrate();
    const access = await store.client.query("SELECT has_schema_privilege('anon','mostrador_private','USAGE') AS anon, has_schema_privilege('authenticated','mostrador_private','USAGE') AS authenticated");
    assert.equal(access.rows[0].anon, false); assert.equal(access.rows[0].authenticated, false);
    const rls = await store.client.query("SELECT bool_and(relrowsecurity) AS enabled FROM pg_class WHERE relnamespace='mostrador_private'::regnamespace AND relkind='r'");
    assert.equal(rls.rows[0].enabled, true);
    const second = new PostgresStore(connectionOptions(url('storage_test'), { ssl: false }));
    await assert.rejects(second.connect(), /Otra instancia/); await second.close().catch(() => {});
    const state = await store.load(); state.users.push({ id: 'owner', email: 'owner@example.test' });
    await store.save(state); state.bots.push({ id: 'bot', userId: 'owner', name: 'Primero' });
    const first = store.save(state); state.bots[0].name = 'Último'; const last = store.save(state);
    await Promise.all([first, last]); await store.close(); stores.delete(store);
    const reopened = await storeFor('storage_test'); const loaded = await reopened.load(); assert.equal(loaded.bots[0].name, 'Último');
    const key = crypto.randomBytes(32).toString('base64url'), secret = 'fixed-test-signing-secret-at-least-32';
    const backup = encryptBackup(loaded, secret, key); assert.equal(backup.includes(Buffer.from('owner@example.test')), false);
    assert.deepEqual(decryptBackup(backup, secret, key), loaded);
    const tampered = Buffer.from(backup); tampered[tampered.length - 1] ^= 1;
    assert.throws(() => decryptBackup(tampered, secret, key), /verificarse/);
    assert.throws(() => decryptBackup(backup, 'different-secret', key), /JWT_SECRET/);
    const restored = await storeFor('restore_test'); await restored.migrate(); await restored.load();
    await restored.save(decryptBackup(backup, secret, key)); assert.deepEqual(await restored.load(), loaded);
    await restored.close(); stores.delete(restored);
    const external = new pg.Client(connectionOptions(url('storage_test'), { ssl: false })); await external.connect();
    await external.query('UPDATE mostrador_private.metadata SET revision=revision+1'); await external.end();
    loaded.users.push({ id: 'unsaved' }); await assert.rejects(reopened.save(loaded), /otra conexión/);
    const verified = await reopened.client.query('SELECT count(*)::int AS n FROM mostrador_private.users'); assert.equal(verified.rows[0].n, 1);
    await reopened.close(); stores.delete(reopened);
  });
  const init = await storeFor('app_test'); await init.migrate(); await init.close(); stores.delete(init);
  let releaseProvider, entered;
  provider = httpServer(async (req, res) => {
    for await (const _chunk of req) { /* consume the test request */ }
    if (entered) { entered(); await new Promise((resolve) => { releaseProvider = resolve; }); }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: 'Respuesta de prueba.' } }] }));
  });
  provider.listen(0, '127.0.0.1'); await once(provider, 'listening');
  let base, output = '';
  async function start(overrides = {}) {
    const appPort = await freePort(); base = `http://127.0.0.1:${appPort}`; output = '';
    api = spawn(process.execPath, ['server/src/index.js'], { cwd: root, env: { ...process.env,
      NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(appPort), PUBLIC_URL: base, DATA_DIR: path.join(directory, 'app'),
      DATABASE_URL: url('app_test'), DATABASE_SSL: 'false', DATABASE_CA_FILE: '', AUTH_PROVIDER: 'local',
      JWT_SECRET: 'isolated-postgres-test-secret-at-least-32', SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '',
      LLM_PROVIDER: 'groq', GROQ_API_KEY: 'isolated-fake-key', GROQ_BASE_URL: `http://127.0.0.1:${provider.address().port}/v1`,
      TRIAL_RESPONSES: '1', AI_MAX_REQUESTS_PER_DAY: '2', AI_MAX_CONCURRENT: '2', AI_MAX_CONCURRENT_PER_ACCOUNT: '1',
      BETA_REGISTRATION_OPEN: 'true', BETA_MAX_ACCOUNTS: '2', BETA_ALLOWED_EMAILS: 'owner@example.test', ...overrides,
    }, stdio: ['ignore', 'pipe', 'pipe'] });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { api.kill(); reject(new Error(output)); }, 12_000);
      api.stdout.on('data', (chunk) => { output += chunk; if (output.includes('API lista')) { clearTimeout(timer); resolve(); } });
      api.stderr.on('data', (chunk) => { output += chunk; });
      api.once('exit', () => { clearTimeout(timer); reject(new Error(output)); }); api.once('error', reject);
    });
  }
  const owner = testClient(() => base), other = testClient(() => base);
  const register = (client, email) => client.request('POST', '/api/auth/register', { name: 'Test', email, password: 'Only-test-password-4173', legalVersion: '2026-10-22' });
  let botId;
  await t.test('invitaciones y límite de cuentas se verifican en el servidor', async () => {
    await start({ BETA_REGISTRATION_OPEN: 'false' });
    assert.equal((await register(other, 'other@example.test')).status, 403);
    assert.equal((await register(owner, 'owner@example.test')).status, 201);
    await stopApi(); await start();
    assert.equal((await register(other, 'other@example.test')).status, 201);
    assert.equal((await register(testClient(() => base), 'third@example.test')).status, 403);
    const bot = await owner.request('POST', '/api/bots', { name: 'Persistente', strictMode: false }); assert.equal(bot.status, 201); botId = bot.data.bot.id;
    assert.equal((await other.request('GET', `/api/bots/${botId}`)).status, 404);
  });
  await t.test('concurrencia, último crédito y persistencia de sesión tras reiniciar', async () => {
    const waiting = new Promise((resolve) => { entered = resolve; });
    const first = owner.request('POST', `/api/bots/${botId}/test-chat`, { message: 'Hola' }); await waiting;
    const duplicate = await owner.request('POST', `/api/bots/${botId}/test-chat`, { message: 'Hola otra vez' }); assert.equal(duplicate.status, 429);
    entered = null; releaseProvider(); assert.equal((await first).status, 200);
    assert.equal((await owner.request('GET', '/api/account/usage')).data.balance, 0);
    assert.equal((await owner.request('POST', `/api/bots/${botId}/test-chat`, { message: 'Sin saldo' })).status, 429);
    await stopApi(); await start();
    assert.equal((await owner.request('GET', `/api/bots/${botId}`)).data.bot.name, 'Persistente');
    assert.equal((await owner.request('GET', '/api/account/usage')).data.used, 1);
  });
  await t.test('el límite diario persiste y devuelve la reserva si el proveedor no se llama', async () => {
    const bot = await other.request('POST', '/api/bots', { name: 'Segundo', strictMode: false });
    assert.equal((await other.request('POST', `/api/bots/${bot.data.bot.id}/test-chat`, { message: 'Hola' })).status, 200);
    await stopApi();
    const connection = new pg.Client(connectionOptions(url('app_test'), { ssl: false })); await connection.connect();
    await connection.query(`UPDATE mostrador_private.wallets SET body=jsonb_set(body,'{balance}','1'::jsonb) WHERE owner_id=(SELECT id FROM mostrador_private.users WHERE body->>'email'='other@example.test')`);
    await connection.end(); await start();
    const blocked = await other.request('POST', `/api/bots/${bot.data.bot.id}/test-chat`, { message: 'Otro' }); assert.equal(blocked.status, 429);
    assert.equal((await other.request('GET', '/api/account/usage')).data.balance, 1);
    assert.equal((await other.request('GET', '/api/account/usage')).data.reserved, 0);
  });
});
