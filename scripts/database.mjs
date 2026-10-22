import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
if (fs.existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));
const { config } = await import('../server/src/config.js');
const { PostgresStore, connectionOptions, collections, emptyState } = await import('../server/src/storage/postgres.js');
const { encryptBackup, decryptBackup, validateState } = await import('../server/src/storage/backup.js');
const counts = (state) => Object.fromEntries(collections.map((name) => [name, state[name].length]));
const command = process.argv[2], input = process.argv[3];
let store;
function writeBackup(state) {
  const bytes = encryptBackup(state, config.jwtSecret, process.env.BACKUP_ENCRYPTION_KEY);
  const directory = path.join(config.dataDir, 'backups'); fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = path.join(directory, 'mostrador-' + new Date().toISOString().replaceAll(':', '-') + '.msbackup');
  fs.writeFileSync(file, bytes, { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ encrypted: true, file, counts: counts(state) }));
}
try {
  if (!config.database.url) throw new Error('Falta DATABASE_URL en .env.');
  if (!['migrate', 'import-json', 'backup', 'backup-json', 'verify-backup', 'restore', 'users'].includes(command)) throw new Error('Usá migrate, import-json, backup, backup-json, verify-backup, restore o users.');
  if (command === 'backup-json') {
    const state = validateState({ ...emptyState(), ...JSON.parse(fs.readFileSync(path.resolve(input || path.join(config.dataDir, 'db.json')), 'utf8')) });
    writeBackup(state);
  } else if (command === 'verify-backup') {
    const state = decryptBackup(fs.readFileSync(path.resolve(input || '')), config.jwtSecret, process.env.BACKUP_ENCRYPTION_KEY);
    console.log(JSON.stringify({ verified: true, counts: counts(state) }));
  } else {
    store = new PostgresStore(connectionOptions(config.database.url, config.database));
    // Read-only backups use a consistent database snapshot and do not take the writer lease.
    if (['backup', 'users'].includes(command)) await store.client.connect(); else await store.connect();
    if (command === 'users') console.table((await store.client.query("SELECT id, body->>'name' AS nombre, body->>'email' AS email FROM mostrador_private.users ORDER BY id")).rows);
    else if (command === 'migrate') { await store.migrate(); console.log('Esquema privado de Mostrador inicializado.'); }
    else if (command === 'backup') {
      await store.client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const state = await store.load(); await store.client.query('COMMIT');
      writeBackup(state);
    } else {
      if (!input) throw new Error('Indicá el archivo de origen.');
      if (command === 'restore' && process.argv[4] !== '--confirm-empty') throw new Error('La restauración requiere --confirm-empty y una base de destino vacía.');
      const current = await store.load();
      if (Object.values(current).some((rows) => rows.length)) throw new Error('El destino contiene datos. No se modificó ninguna tabla.');
      const bytes = fs.readFileSync(path.resolve(input));
      const state = command === 'restore' ? decryptBackup(bytes, config.jwtSecret, process.env.BACKUP_ENCRYPTION_KEY) : validateState({ ...emptyState(), ...JSON.parse(bytes.toString('utf8')) });
      await store.save(state);
      console.log(JSON.stringify({ imported: true, counts: counts(state) }));
    }
  }
} catch (error) {
  // Never log PostgreSQL errors with query parameters, URLs or credentials.
  console.error(error.code ? `La operación no pudo completarse (${error.code}).` : error.message);
  process.exitCode = 1;
} finally { if (store) await store.close().catch(() => {}); }
