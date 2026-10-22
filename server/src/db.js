import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';
import { PostgresStore, connectionOptions, emptyState } from './storage/postgres.js';

const FILE = path.join(config.dataDir, 'db.json');
let store, data = emptyState(), failure = false;
if (config.database.url) {
  store = new PostgresStore(connectionOptions(config.database.url, config.database));
  try { await store.connect(); data = await store.load(); }
  catch (error) { await store.close().catch(() => {}); throw new Error(`No se pudo abrir PostgreSQL (${error.code || 'conexión o esquema'}). Revisá DATABASE_URL y ejecutá db:migrate; no se usó JSON como alternativa.`); }
} else {
  if (process.env.NODE_ENV === 'production') throw new Error('En producción configurá DATABASE_URL. JSON sólo está disponible en desarrollo.');
  fs.mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });
  try { data = { ...data, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; }
  catch (error) { if (error.code !== 'ENOENT') throw new Error('No se pudo leer la base local. Restaurá una copia válida; no se sobrescribió el archivo.'); }
}
export const db = data;
export const storageStatus = () => ({ driver: store ? 'postgres' : 'json-development', ready: !failure && !store?.failed });
export async function save() {
  try {
    if (failure || store?.failed) throw new Error('Almacenamiento no disponible.');
    if (store) await store.save(data);
    else { fs.writeFileSync(FILE + '.tmp', JSON.stringify(data), { mode: 0o600 }); fs.renameSync(FILE + '.tmp', FILE); }
  } catch { failure = true; throw Object.assign(new Error('No se pudo confirmar el guardado. Las operaciones se detuvieron para proteger los datos.'), { status: 503 }); }
}
export async function closeDatabase() { if (store) await store.close(); }
export const uid = (n = 8) => crypto.randomBytes(n).toString('hex');
