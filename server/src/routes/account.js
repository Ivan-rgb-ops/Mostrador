import { Router } from '../http.js';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../auth.js';
import { accountUsage, grantResponses } from '../quota.js';
import { db, save, uid } from '../db.js';
import { config } from '../config.js';
import { stringField } from '../http.js';

const r = Router();
r.use(requireAuth);
r.get('/usage', async (req, res) => res.json(await accountUsage(req.user.id)));
r.get('/movements', async (req, res) => {
  await accountUsage(req.user.id);
  const page = Math.max(1, Math.min(100000, Number.parseInt(req.query.page, 10) || 1));
  const all = db.movements.filter((m) => m.userId === req.user.id).reverse();
  res.json({ movements: all.slice((page - 1) * 30, page * 30), page, total: all.length, pages: Math.max(1, Math.ceil(all.length / 30)) });
});
r.get('/contact', async (req, res) => res.json({ ...config.contact, isAdmin: config.supportAdminIds.includes(req.user.id), tickets: db.supportTickets.filter((t) => t.userId === req.user.id).slice(-50).reverse() }));
const supportLimiter = rateLimit({ windowMs: 3600000, limit: 5, keyGenerator: (req) => req.user.id, message: { error: 'Llegaste al límite de consultas por hora. Intentá más tarde.' } });
r.post('/contact', supportLimiter, async (req, res) => {
  const subject = stringField(req.body?.subject, 'el asunto', { max: 120 });
  const message = stringField(req.body?.message, 'la consulta', { max: 4000 });
  if (message.length < 10) return res.status(400).json({ error: 'Contanos tu consulta en al menos 10 caracteres.' });
  const ticket = { id: uid(), userId: req.user.id, subject, message, status: 'open', replies: [], createdAt: Date.now() };
  db.supportTickets.push(ticket); await save();
  res.status(201).json({ ticket });
});
const admin = async (req, res, next) => config.supportAdminIds.includes(req.user.id) ? next() : res.status(403).json({ error: 'Esta acción requiere una cuenta administradora.' });
r.get('/admin/tickets', admin, async (_req, res) => res.json({ tickets: db.supportTickets.slice(-100).reverse() }));
r.post('/admin/tickets/:id/reply', admin, async (req, res) => {
  const ticket = db.supportTickets.find((t) => t.id === req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Consulta no encontrada.' });
  const message = stringField(req.body?.message, 'la respuesta', { max: 4000 });
  ticket.replies.push({ message, createdAt: Date.now(), adminId: req.user.id }); ticket.status = 'answered'; await save(); res.json({ ok: true });
});
r.post('/admin/grants', admin, async (req, res) => {
  const { userId, responses, reference } = req.body || {};
  if (typeof userId !== 'string' || !db.users.some((u) => u.id === userId) || !Number.isSafeInteger(responses) || responses < 1 || responses > 100000 || typeof reference !== 'string' || !/^[a-zA-Z0-9_-]{12,80}$/.test(reference)) return res.status(400).json({ error: 'Revisá el usuario, la cantidad (1 a 100000) y la referencia de acreditación.' });
  const reason = stringField(req.body?.reason, 'el motivo', { max: 200 });
  const applied = await grantResponses(userId, responses, `Acreditación manual: ${reason}`, `${req.user.id}:${reference}`);
  res.json({ ok: true, applied });
});
export default r;
