import { db, save, uid } from './db.js';
import { config } from './config.js';

if (!Number.isSafeInteger(config.trialResponses) || config.trialResponses < 0 || config.trialResponses > 1_000_000) throw new Error('TRIAL_RESPONSES debe ser un entero entre 0 y 1000000.');

export function walletFor(userId) {
  let wallet = db.wallets.find((item) => item.userId === userId);
  if (!wallet) {
    wallet = { userId, balance: config.trialResponses, granted: config.trialResponses, used: 0, createdAt: Date.now() };
    db.wallets.push(wallet);
    db.movements.push({ id: uid(), userId, type: 'grant', amount: config.trialResponses, balanceAfter: wallet.balance, status: 'completed', description: 'Respuestas de prueba iniciales', createdAt: Date.now() });
  }
  return wallet;
}

export async function accountUsage(userId) {
  const wallet = walletFor(userId);
  await save();
  return { balance: wallet.balance, granted: wallet.granted, used: wallet.used, reserved: db.movements.filter((m) => m.userId === userId && m.status === 'pending').length, maxBots: config.maxBotsPerUser, bots: db.bots.filter((b) => b.userId === userId).length, plan: 'Prueba', paymentsEnabled: false };
}

export async function grantResponses(userId, amount, description, reference) {
  if (db.movements.some((m) => m.type === 'manual' && m.reference === reference)) return false;
  const wallet = walletFor(userId);
  wallet.balance += amount; wallet.granted += amount;
  db.movements.push({ id: uid(), userId, type: 'manual', amount, balanceAfter: wallet.balance, status: 'completed', description, reference, createdAt: Date.now() });
  await save(); return true;
}

export async function reserveResponse(bot, channel) {
  const wallet = walletFor(bot.userId);
  if (wallet.balance < 1) throw Object.assign(new Error('Se agotaron las respuestas de esta cuenta. El propietario puede consultar su saldo en Consumo.'), { status: 429, code: 'quota_exhausted' });
  // Bloque síncrono sin await: dos solicitudes no pueden reservar la misma unidad.
  wallet.balance--;
  const movement = { id: uid(), userId: bot.userId, botId: bot.id, botName: bot.name, channel, type: 'response', amount: -1, balanceAfter: wallet.balance, status: 'pending', description: 'Reserva de respuesta de IA', createdAt: Date.now() };
  db.movements.push(movement);
  await save();
  return movement.id;
}

export async function finishResponse(id, success) {
  const movement = db.movements.find((m) => m.id === id);
  if (!movement || movement.status !== 'pending') return;
  const wallet = walletFor(movement.userId);
  movement.status = success ? 'completed' : 'cancelled';
  movement.description = success ? 'Respuesta generada por IA' : 'Respuesta fallida o interrumpida';
  movement.completedAt = Date.now();
  if (success) wallet.used++;
  else {
    wallet.balance++;
    db.movements.push({ id: uid(), userId: movement.userId, botId: movement.botId, botName: movement.botName, channel: movement.channel, type: 'refund', amount: 1, balanceAfter: wallet.balance, status: 'completed', description: 'Devolución por respuesta fallida o interrumpida', relatedId: id, createdAt: Date.now() });
  }
  await save();
}

// Tras una interrupción, una reserva incompleta vuelve al saldo una sola vez.
for (const movement of [...db.movements]) if (movement.status === 'pending') await finishResponse(movement.id, false);
