export const conversationLimits = { perBot: 100, perAccount: 200, total: 1000, messagesPerAccount: 2000 };
const limited = () => Object.assign(new Error('Este asistente alcanzó el límite de conversaciones guardadas. Contactá al negocio por otro medio.'), { status: 429, code: 'conversation_limit' });

export function conversationGate(db, limits = conversationLimits) {
  const pending = new Map();
  return (bot, sessionId) => {
    const key = `${bot.id}:${sessionId}`;
    if (pending.has(key)) throw Object.assign(new Error('Hay una consulta en proceso en esta conversación.'), { status: 429, code: 'conversation_busy' });
    const existing = db.conversations.find((c) => c.botId === bot.id && c.sessionId === sessionId);
    if ((existing?.messages.length || 0) >= 200) throw limited();
    const ownedBots = new Set(db.bots.filter((b) => b.userId === bot.userId).map((b) => b.id));
    const owned = db.conversations.filter((c) => ownedBots.has(c.botId));
    const active = [...pending.values()], reserved = active.filter((p) => p.userId === bot.userId);
    if (owned.reduce((sum, c) => sum + c.messages.length, 0) + reserved.length * 2 + 2 > limits.messagesPerAccount) throw limited();
    if (!existing && (
      db.conversations.length + active.filter((p) => p.isNew).length >= limits.total ||
      db.conversations.filter((c) => c.botId === bot.id).length + active.filter((p) => p.isNew && p.botId === bot.id).length >= limits.perBot ||
      owned.length + reserved.filter((p) => p.isNew).length >= limits.perAccount
    )) throw limited();
    pending.set(key, { botId: bot.id, userId: bot.userId, isNew: !existing });
    return { existing, release: () => pending.delete(key) };
  };
}
