import { Router } from '../http.js';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { db, save, uid } from '../db.js';
import { requireAuth, loadOwnBot } from '../auth.js';
import { config } from '../config.js';
import { answer } from '../chat.js';
import { providerStatus } from '../llm.js';
import { addSource, sourceSummary, fetchPageText, fileToText } from '../ingest.js';
import { stringField } from '../http.js';
import { normalizeDomains } from '../domains.js';
import { validateMcpTools } from '../mcp.js';

const r = Router();
r.use(requireAuth);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });
const testChatLimit = rateLimit({ windowMs: 60000, limit: 25, keyGenerator: (req) => req.user.id, message: { error: 'Llegaste al límite de pruebas por minuto. Esperá un momento.' } });
const importLimit = rateLimit({ windowMs: 10 * 60000, limit: 6, keyGenerator: (req) => req.user.id, message: { error: 'Llegaste al límite de importaciones. Esperá unos minutos.' } });
const importing = new Set();
function importCapacity(handler) {
  return async (req, res, next) => {
    if (importing.size >= 2 || importing.has(req.user.id)) return res.status(429).json({ error: 'Hay una importación en proceso. Esperá a que termine.' });
    importing.add(req.user.id);
    try { await handler(req, res, next); } finally { importing.delete(req.user.id); }
  };
}

const COLORS = /^#[0-9a-f]{6}$/i;
const clampStr = (v, n) => (typeof v === 'string' ? v.slice(0, n) : undefined);

function applyBotFields(bot, body) {
  // Validar antes de modificar el objeto persistido: un error no deja cambios parciales.
  const domains = Object.hasOwn(body, 'allowedDomains') ? normalizeDomains(body.allowedDomains) : undefined;
  const mcpTools = Object.hasOwn(body, 'mcpTools') ? validateMcpTools(bot.userId, body.mcpTools) : undefined;
  const set = (k, v) => { if (v !== undefined) bot[k] = v; };
  set('name', clampStr(body.name, 60)?.trim() || undefined);
  set('description', clampStr(body.description, 600));
  set('systemPrompt', clampStr(body.systemPrompt, 4000));
  set('welcomeMessage', clampStr(body.welcomeMessage, 300));
  set('fallbackMessage', clampStr(body.fallbackMessage, 300));
  set('language', clampStr(body.language, 30));
  if (typeof body.strictMode === 'boolean') bot.strictMode = body.strictMode;
  if (typeof body.temperature === 'number') bot.temperature = Math.min(1, Math.max(0, body.temperature));
  if (Array.isArray(body.suggestions)) bot.suggestions = body.suggestions.map((s) => String(s).trim().slice(0, 80)).filter(Boolean).slice(0, 4);
  if (domains !== undefined) bot.allowedDomains = domains;
  if (mcpTools !== undefined) bot.mcpTools = mcpTools;
  if (body.appearance && typeof body.appearance === 'object') {
    const a = body.appearance, cur = (bot.appearance ||= {});
    if (COLORS.test(a.color)) cur.color = a.color;
    if (['right', 'left'].includes(a.position)) cur.position = a.position;
    if (['light', 'dark'].includes(a.theme)) cur.theme = a.theme;
    if (typeof a.avatar === 'string') cur.avatar = /^[a-z]{2,12}$/.test(a.avatar) ? a.avatar : [...a.avatar].slice(0, 2).join(''); // clave de ícono (chat, bag…) o emoji heredado
    if (typeof a.title === 'string') cur.title = a.title.slice(0, 40);
  }
}

const botView = (b) => ({
  ...b,
  sourcesCount: db.sources.filter((s) => s.botId === b.id).length,
  conversationsCount: db.conversations.filter((c) => c.botId === b.id).length,
});

r.get('/providers/status', async (_req, res) => res.json({ ...providerStatus(), publicUrl: config.publicUrl }));

r.get('/', async (req, res) => {
  res.json({ bots: db.bots.filter((b) => b.userId === req.user.id).sort((a, b) => b.updatedAt - a.updatedAt).map(botView) });
});

r.post('/', async (req, res) => {
  if (db.bots.filter((b) => b.userId === req.user.id).length >= config.maxBotsPerUser) {
    return res.status(403).json({ error: `Llegaste al límite de ${config.maxBotsPerUser} chatbots.` });
  }
  const bot = {
    id: uid(6), userId: req.user.id, name: 'Mi chatbot', description: '', systemPrompt: '',
    welcomeMessage: '¡Hola! ¿En qué te puedo ayudar?', fallbackMessage: 'No tengo esa información. ¿Querés que te contacte una persona?',
    language: 'español', strictMode: false, temperature: 0.4, suggestions: [], allowedDomains: [],
    appearance: { color: '#2646d6', position: 'right', theme: 'light', avatar: 'chat', title: '' },
    createdAt: Date.now(), updatedAt: Date.now(),
  };
  applyBotFields(bot, req.body || {});
  db.bots.push(bot);
  await save();
  res.status(201).json({ bot: botView(bot) });
});

r.get('/:id', loadOwnBot, async (req, res) => res.json({ bot: botView(req.bot) }));

r.put('/:id', loadOwnBot, async (req, res) => {
  applyBotFields(req.bot, req.body || {});
  req.bot.updatedAt = Date.now();
  await save();
  res.json({ bot: botView(req.bot) });
});

r.delete('/:id', loadOwnBot, async (req, res) => {
  const id = req.bot.id;
  db.bots.splice(db.bots.indexOf(req.bot), 1);
  db.sources = db.sources.filter((s) => s.botId !== id);
  db.conversations = db.conversations.filter((c) => c.botId !== id);
  await save();
  res.json({ ok: true });
});

// Probar el bot desde el editor (no se guarda en conversaciones). Acepta cambios sin guardar en `draft`.
r.post('/:id/test-chat', testChatLimit, loadOwnBot, async (req, res) => {
  const { message, history = [], draft } = req.body || {};
  if (typeof message !== 'string' || !message.trim() || message.length > 2000) return res.status(400).json({ error: 'Escribí un mensaje de hasta 2000 caracteres.' });
  const bot = JSON.parse(JSON.stringify(req.bot));
  if (draft) applyBotFields(bot, draft);
  try {
    res.json(await answer(bot, Array.isArray(history) ? history : [], message.slice(0, 2000)));
  } catch (e) {
    console.error('[test-chat]', e.message);
    res.status(e.status === 503 ? 503 : e.status === 429 ? 429 : 502).json({ error: e.message, ...(e.code ? { code: e.code } : {}) });
  }
});

// ---------- Conocimiento ----------
r.get('/:id/sources', loadOwnBot, async (req, res) => {
  res.json({ sources: db.sources.filter((s) => s.botId === req.bot.id).sort((a, b) => b.createdAt - a.createdAt).map(sourceSummary) });
});

r.post('/:id/sources/text', loadOwnBot, async (req, res) => {
  const { title, content } = req.body || {};
  const text = stringField(content, 'el contenido');
  const sourceTitle = stringField(title, 'el título', { max: 120, optional: true });
  res.status(201).json({ source: sourceSummary(await addSource(req.bot, { type: 'text', title: sourceTitle || 'Texto', content: text })) });
});

r.post('/:id/sources/qa', loadOwnBot, async (req, res) => {
  const { question, answer: a } = req.body || {};
  const q = stringField(question, 'la pregunta', { max: 2000 });
  const value = stringField(a, 'la respuesta');
  res.status(201).json({ source: sourceSummary(await addSource(req.bot, { type: 'qa', title: q, content: `Pregunta: ${q}\nRespuesta: ${value}` })) });
});

r.post('/:id/sources/url', loadOwnBot, importLimit, importCapacity(async (req, res, next) => {
  try {
    const { title, text } = await fetchPageText(String(req.body?.url || '').trim());
    res.status(201).json({ source: sourceSummary(await addSource(req.bot, { type: 'url', title, content: text })) });
  } catch (e) { next(e); }
}));

r.post('/:id/sources/file', loadOwnBot, importLimit, importCapacity(async (req, res, next) => {
  try {
    await new Promise((resolve, reject) => upload.single('file')(req, res, (error) => error ? reject(error) : resolve()));
    if (!req.file) return res.status(400).json({ error: 'Elegí un archivo.' });
    const name = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    req.file.originalname = name;
    const content = await fileToText(req.file);
    res.status(201).json({ source: sourceSummary(await addSource(req.bot, { type: 'file', title: name, content })) });
  } catch (e) { next(e); }
}));

r.delete('/:id/sources/:sid', loadOwnBot, async (req, res) => {
  const i = db.sources.findIndex((s) => s.id === req.params.sid && s.botId === req.bot.id);
  if (i < 0) return res.status(404).json({ error: 'No encontramos esa fuente.' });
  db.sources.splice(i, 1);
  await save();
  res.json({ ok: true });
});

// ---------- Conversaciones y stats ----------
r.get('/:id/conversations', loadOwnBot, async (req, res) => {
  const list = db.conversations.filter((c) => c.botId === req.bot.id).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 200);
  res.json({ conversations: list.map((c) => ({ id: c.id, updatedAt: c.updatedAt, count: c.messages.length, preview: c.messages.find((m) => m.role === 'user')?.content.slice(0, 100) || '', messages: c.messages })) });
});

r.delete('/:id/conversations/:cid', loadOwnBot, async (req, res) => {
  const i = db.conversations.findIndex((c) => c.id === req.params.cid && c.botId === req.bot.id);
  if (i >= 0) { db.conversations.splice(i, 1); await save(); }
  res.json({ ok: true });
});

r.get('/:id/stats', loadOwnBot, async (req, res) => {
  const convs = db.conversations.filter((c) => c.botId === req.bot.id);
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (13 - i));
    return { date: d.toISOString().slice(0, 10), start: d.getTime(), messages: 0 };
  });
  let total = 0;
  for (const c of convs) for (const m of c.messages) if (m.role === 'user') {
    total++;
    const d = days.findLast((x) => m.at >= x.start);
    if (d && m.at >= days[0].start) d.messages++;
  }
  res.json({ conversations: convs.length, messages: total, days: days.map(({ date, messages }) => ({ date, messages })) });
});

export default r;
