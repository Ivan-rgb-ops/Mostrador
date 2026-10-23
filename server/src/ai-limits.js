import { config } from './config.js';
import { db, save } from './db.js';
const inFlight = new Map(); let total = 0;
for (const [key, value] of Object.entries(config.aiLimits)) if (!Number.isSafeInteger(value) || value < (key === 'totalRequests' ? 0 : 1)) throw new Error('Los límites de IA deben ser enteros positivos (el total admite 0 para bloquear).');
if (!Number.isSafeInteger(config.beta.maxAccounts) || config.beta.maxAccounts < 1) throw new Error('BETA_MAX_ACCOUNTS debe ser positivo.');
export async function withAiCapacity(userId, callback) {
  if (total >= config.aiLimits.concurrent || (inFlight.get(userId) || 0) >= config.aiLimits.perAccount) throw Object.assign(new Error('Hay varias consultas en proceso. Esperá unos segundos e intentá nuevamente.'), { status: 429, code: 'ai_capacity' });
  total++; inFlight.set(userId, (inFlight.get(userId) || 0) + 1);
  try { return await callback(); } finally { total--; const left = inFlight.get(userId) - 1; if (left) inFlight.set(userId, left); else inFlight.delete(userId); }
}
export async function consumeProviderRequest() {
  if (!config.aiEnabled) throw Object.assign(new Error('Las respuestas de IA están pausadas por la plataforma. No se envió la consulta al proveedor.'), { status: 503, code: 'ai_paused' });
  // Count every reserved attempt, including failures and MCP follow-up calls.
  // This is an application request cap, not a measure of the provider invoice.
  let used = 0;
  for (const entry of db.aiUsage) {
    if (!Number.isSafeInteger(entry.requests) || entry.requests < 0) throw Object.assign(new Error('No se pudo validar el consumo de IA. Las consultas están pausadas.'), { status: 503, code: 'ai_usage_invalid' });
    used += entry.requests;
  }
  if (!Number.isSafeInteger(used) || used >= config.aiLimits.totalRequests) throw Object.assign(new Error('La plataforma alcanzó su tope acumulado de consultas de IA. Las respuestas están pausadas hasta que el administrador revise el consumo.'), { status: 429, code: 'ai_total_limit' });
  const id = new Date().toISOString().slice(0, 10);
  let day = db.aiUsage.find((d) => d.id === id);
  if (!day) { day = { id, requests: 0, createdAt: Date.now() }; db.aiUsage.push(day); }
  if (day.requests >= config.aiLimits.dailyRequests) throw Object.assign(new Error('Se alcanzó el límite diario de consultas de la plataforma. Intentá nuevamente más tarde.'), { status: 429, code: 'ai_daily_limit' });
  day.requests++;
  await save();
}
