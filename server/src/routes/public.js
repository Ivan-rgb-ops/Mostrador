// API pública que consume el widget embebido en las webs de los clientes.
import { Router } from '../http.js';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { db, save, uid } from '../db.js';
import { answer } from '../chat.js';
import { allowsSite } from '../domains.js';
import { conversationGate } from '../conversation-limits.js';

const r = Router();
r.use(cors());

const limiter = rateLimit({ windowMs: 60_000, limit: 25, standardHeaders: true, legacyHeaders: false, message: { error: 'Estás escribiendo muy rápido. Esperá un momento.' } });
const botLimiter = rateLimit({ windowMs: 60_000, limit: 40, keyGenerator: (req) => req.bot.id, message: { error: 'Este asistente está recibiendo muchas consultas. Esperá un momento.' } });
const acquireConversation = conversationGate(db);

function loadPublicBot(req, res, next) {
  const bot = db.bots.find((b) => b.id === req.params.id);
  if (!bot) return res.status(404).json({ error: 'Chatbot no encontrado.' });
  if (!bot.allowedDomains?.length) return res.status(403).json({ error: 'El propietario todavía no configuró los dominios permitidos de este chatbot.' });
  if (!allowsSite(bot.allowedDomains, req.headers.origin || req.headers.referer || '')) return res.status(403).json({ error: 'Este chatbot no está habilitado para este sitio.' });
  req.bot = bot;
  next();
}

r.get('/bots/:id/config', loadPublicBot, async (req, res) => {
  const b = req.bot;
  res.json({ name: b.name, welcomeMessage: b.welcomeMessage, suggestions: b.suggestions, appearance: b.appearance });
});

r.post('/bots/:id/chat', limiter, loadPublicBot, botLimiter, async (req, res) => {
  const { sessionId, message } = req.body || {};
  if (typeof message !== 'string' || !message.trim() || message.length > 2000 || typeof sessionId !== 'string' || !/^[a-zA-Z0-9_-]{12,64}$/.test(sessionId)) return res.status(400).json({ error: 'Mensaje o sesión inválidos.' });
  let slot;
  try {
    slot = acquireConversation(req.bot, sessionId);
    const conv = slot.existing || { id: uid(6), botId: req.bot.id, sessionId, messages: [], updatedAt: Date.now() };
    const text = message.trim().slice(0, 2000);
    const { reply } = await answer(req.bot, conv.messages, text, 'widget');
    const now = Date.now();
    conv.messages.push({ role: 'user', content: text, at: now }, { role: 'assistant', content: reply, at: Date.now() });
    conv.updatedAt = Date.now();
    // A failed or rejected response never creates an empty conversation.
    if (!slot.existing) db.conversations.push(conv);
    await save();
    res.json({ reply });
  } catch (e) {
    console.error('[chat]', e.message);
    if (['ai_paused', 'ai_total_limit', 'ai_usage_invalid'].includes(e.code)) return res.status(e.status || 503).json({ error: 'Las respuestas de IA están pausadas por la plataforma. El asistente conserva su información. Contactá al negocio por otro medio.', code: e.code });
    res.status(e.status === 503 ? 503 : e.status === 429 ? 429 : 502).json({ error: e.code === 'quota_exhausted' ? 'Este asistente alcanzó su límite de respuestas. Contactá al negocio por otro medio.' : 'No pude responder en este momento. Probá de nuevo en un rato.', ...(e.code ? { code: e.code } : {}) });
  } finally { slot?.release(); }
});

export default r;
