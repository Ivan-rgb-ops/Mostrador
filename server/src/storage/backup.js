import crypto from 'node:crypto';
import { collections } from './postgres.js';

const magic = Buffer.from('MOSTRADOR-BACKUP-1\n');
const secretHash = (value) => crypto.createHash('sha256').update(value).digest('hex');
function key(value) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(value || '')) throw new Error('BACKUP_ENCRYPTION_KEY debe ser una clave base64url de 32 bytes.');
  return Buffer.from(value, 'base64url');
}
export function validateState(state) {
  for (const name of collections) if (!Array.isArray(state?.[name])) throw new Error('La copia no contiene todas las colecciones esperadas.');
  return Object.fromEntries(collections.map((name) => [name, state[name]]));
}
export function encryptBackup(state, signingSecret, encryptionKey) {
  validateState(state);
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', key(encryptionKey), iv);
  cipher.setAAD(magic);
  const payload = { version: 1, createdAt: new Date().toISOString(), signingKeyHash: secretHash(signingSecret), state };
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload)), cipher.final()]);
  return Buffer.concat([magic, iv, cipher.getAuthTag(), encrypted]);
}
export function decryptBackup(bytes, signingSecret, encryptionKey) {
  if (!bytes.subarray(0, magic.length).equals(magic) || bytes.length < magic.length + 29) throw new Error('Formato de copia no válido.');
  const offset = magic.length, decipher = crypto.createDecipheriv('aes-256-gcm', key(encryptionKey), bytes.subarray(offset, offset + 12));
  decipher.setAAD(magic); decipher.setAuthTag(bytes.subarray(offset + 12, offset + 28));
  let payload;
  try { payload = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(offset + 28)), decipher.final()]).toString('utf8')); }
  catch { throw new Error('La copia no pudo verificarse: clave incorrecta o archivo alterado.'); }
  if (payload.version !== 1 || payload.signingKeyHash !== secretHash(signingSecret)) throw new Error('Restaurá primero el JWT_SECRET original. La copia contiene sesiones y tokens vinculados a ese secreto.');
  return validateState(payload.state);
}
