import pg from 'pg';
import fs from 'node:fs';
import crypto from 'node:crypto';

export const collections = ['users', 'bots', 'sources', 'conversations', 'sessions', 'wallets', 'movements', 'supportTickets', 'mcpServers', 'aiUsage'];
export const emptyState = () => Object.fromEntries(collections.map((name) => [name, []]));
const lockKey = 721061024;
const table = (name) => `mostrador_private."${name}"`;
const rowId = (name, value) => String(name === 'sessions' ? value.idHash : name === 'wallets' ? value.userId : value.id);
const digest = (value) => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function connectionOptions(url, { ssl = true, caFile = '' } = {}) {
  const parsed = new URL(url);
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol) || parsed.password.includes('YOUR-PASSWORD')) throw new Error('Completá DATABASE_URL con la contraseña real de la base.');
  if (parsed.hostname.endsWith('.pooler.supabase.com') && parsed.port !== '5432') throw new Error('La beta necesita Session pooler de Supabase, puerto 5432.');
  for (const name of ['sslmode', 'sslcert', 'sslkey', 'sslrootcert']) parsed.searchParams.delete(name);
  return { connectionString: parsed.href, ssl: ssl ? { rejectUnauthorized: true, ...(caFile ? { ca: fs.readFileSync(caFile, 'utf8') } : {}) } : false,
    connectionTimeoutMillis: 10_000, application_name: 'mostrador-0.1', keepAlive: true };
}
export class PostgresStore {
  constructor(options) { this.client = new pg.Client(options); this.previous = new Map(); this.tail = Promise.resolve(); this.failed = false; this.ending = false; this.revision = 0; }
  async connect() {
    this.client.on('error', () => { if (!this.ending) this.failed = true; });
    await this.client.connect();
    const result = await this.client.query('SELECT pg_try_advisory_lock($1) AS acquired', [lockKey]);
    if (!result.rows[0].acquired) { await this.client.end(); throw new Error('Otra instancia está usando la base. La beta admite un servidor activo.'); }
    await this.client.query("SET statement_timeout = '15000'");
  }
  async migrate() {
    await this.client.query('BEGIN');
    try {
      await this.client.query('CREATE SCHEMA IF NOT EXISTS mostrador_private');
      await this.client.query('REVOKE ALL ON SCHEMA mostrador_private FROM PUBLIC');
      for (const name of collections) {
        await this.client.query(`CREATE TABLE IF NOT EXISTS ${table(name)} (id text PRIMARY KEY, owner_id text, body jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`);
        await this.client.query(`ALTER TABLE ${table(name)} ENABLE ROW LEVEL SECURITY`);
        await this.client.query(`REVOKE ALL ON ${table(name)} FROM PUBLIC`);
        await this.client.query(`CREATE INDEX IF NOT EXISTS "${name}_owner_idx" ON ${table(name)} (owner_id)`);
      }
      await this.client.query('CREATE TABLE IF NOT EXISTS mostrador_private.metadata (id integer PRIMARY KEY CHECK (id=1), revision bigint NOT NULL DEFAULT 0, schema_version integer NOT NULL DEFAULT 1)');
      await this.client.query('ALTER TABLE mostrador_private.metadata ENABLE ROW LEVEL SECURITY');
      await this.client.query('REVOKE ALL ON mostrador_private.metadata FROM PUBLIC');
      await this.client.query('INSERT INTO mostrador_private.metadata(id) VALUES(1) ON CONFLICT DO NOTHING');
      await this.client.query("DO $$ DECLARE r text; BEGIN FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN EXECUTE format('REVOKE ALL ON SCHEMA mostrador_private FROM %I',r); EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA mostrador_private FROM %I',r); END IF; END LOOP; END $$");
      await this.client.query('COMMIT');
    } catch (e) { await this.client.query('ROLLBACK'); throw e; }
  }
  async load() {
    const state = emptyState();
    const metadata = await this.client.query('SELECT revision FROM mostrador_private.metadata WHERE id=1');
    if (!metadata.rows.length) throw new Error('Falta inicializar el esquema con db:migrate.');
    this.revision = Number(metadata.rows[0].revision);
    for (const name of collections) {
      const rows = await this.client.query(`SELECT id, body FROM ${table(name)} ORDER BY body->>'createdAt', id`);
      state[name] = rows.rows.map((r) => r.body);
      this.previous.set(name, new Map(rows.rows.map((r) => [r.id, digest(r.body)])));
    }
    return state;
  }
  save(state) {
    const snapshot = structuredClone(state);
    const pending = this.tail.then(() => this.commit(snapshot));
    this.tail = pending.catch(() => { this.failed = true; });
    return pending;
  }
  async commit(state) {
    if (this.failed) throw new Error('Almacenamiento no disponible.');
    const owners = new Map(state.bots.map((b) => [b.id, b.userId]));
    const next = new Map(), operations = [];
    for (const name of collections) {
      const hashes = new Map();
      for (const row of state[name]) {
        const id = rowId(name, row);
        if (!id || id === 'undefined' || hashes.has(id)) throw new Error('Identificadores inválidos o duplicados.');
        const hash = digest(row); hashes.set(id, hash);
        if (this.previous.get(name)?.get(id) !== hash) operations.push({ name, id, row, owner: name === 'users' ? row.id : row.userId || owners.get(row.botId) || null });
      }
      for (const id of this.previous.get(name)?.keys() || []) if (!hashes.has(id)) operations.push({ name, id });
      next.set(name, hashes);
    }
    if (!operations.length) return;
    await this.client.query('BEGIN');
    try {
      const revision = await this.client.query('UPDATE mostrador_private.metadata SET revision=revision+1 WHERE id=1 AND revision=$1 RETURNING revision', [this.revision]);
      if (!revision.rowCount) throw new Error('La base cambió desde otra conexión. Escritura detenida para evitar pérdida de datos.');
      for (const op of operations) {
        if (op.row) await this.client.query(`INSERT INTO ${table(op.name)}(id,owner_id,body) VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET owner_id=excluded.owner_id, body=excluded.body, updated_at=now()`, [op.id, op.owner, op.row]);
        else await this.client.query(`DELETE FROM ${table(op.name)} WHERE id=$1`, [op.id]);
      }
      await this.client.query('COMMIT'); this.revision = Number(revision.rows[0].revision); this.previous = next;
    } catch (e) { await this.client.query('ROLLBACK').catch(() => {}); throw e; }
  }
  async close() { await this.tail; this.ending = true; await this.client.end(); }
}
