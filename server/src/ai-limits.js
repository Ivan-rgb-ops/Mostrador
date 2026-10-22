import { config } from './config.js';
import { db, save } from './db.js';
const inFlight = new Map(); let total = 0;
for (const value of Object.values(config.aiLimits)) if (!Number.isSafeInteger(value) || value < 1) throw new Error('Los límites de IA deben ser enteros positivos.');
if (!Number.isSafeInteger(config.beta.maxAccounts) || config.beta.maxAccounts < 1) throw new Error('BETA_MAX_ACCOUNTS debe ser positivo.');
export async function withAiCapacity(userId, callback) {
  if (total >= config.aiLimits.concurrent || (inFlight.get(userId) || 0) >= config.aiLimits.perAccount) throw Object.assign(new Error('Hay varias consultas en proceso. Esperá unos segundos e intentá nuevamente.'), { status: 429, code: 'ai_capacity' });
  total++; inFlight.set(userId, (inFlight.get(userId) || 0) + 1);
  try { return await callback(); } finally { total--; const left = inFlight.get(userId) - 1; if (left) inFlight.set(userId, left); else inFlight.delete(userId); }
}
export async function consumeProviderRequest() {
  const id = new Date().toISOString().slice(0, 10);
  let day = db.aiUsage.find((d) => d.id === id);
  if (!day) { day = { id, requests: 0, createdAt: Date.now() }; db.aiUsage.push(day); }
  if (day.requests >= config.aiLimits.dailyRequests) throw Object.assign(new Error('Se alcanzó el límite diario de consultas de la plataforma. Intentá nuevamente más tarde.'), { status: 429, code: 'ai_daily_limit' });
  day.requests++;
  await save();
}
