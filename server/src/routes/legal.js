import { Router } from '../http.js';
import rateLimit from 'express-rate-limit';
import { db, save, uid } from '../db.js';
import { publicLegalConfig } from '../legal.js';
import { stringField } from '../http.js';
import { readSession } from '../sessions.js';
import { asyncRoute, badRequest } from '../http.js';

const r = Router();
const kinds = new Set(['support', 'access', 'rectification', 'deletion', 'closure', 'withdrawal']);
const limiter = rateLimit({ windowMs: 60 * 60_000, limit: 5, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Llegaste al límite de solicitudes por hora. Si necesitás otro canal, consultá el correo de contacto.' } });
r.get('/config', async (_req, res) => res.json(publicLegalConfig()));
r.post('/requests', limiter, asyncRoute(async (req, res) => {
  if (!publicLegalConfig().requestsAvailable) return res.status(503).json({ error: 'El formulario todavía no tiene atención habilitada. Consultá el correo público de contacto.' });
  const body = req.body || {};
  if (!kinds.has(body.kind)) throw badRequest('Elegí un motivo válido.');
  const email = stringField(body.email, 'el correo de contacto', { max: 254 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest('Ingresá un correo válido para poder responderte.');
  const message = stringField(body.message, 'la solicitud', { max: 4000 });
  if (message.length < 10) throw badRequest('Contanos tu pedido en al menos 10 caracteres.');
  const subject = stringField(body.subject, 'el asunto', { max: 120 });
  const name = stringField(body.name, 'el nombre', { max: 80, optional: true });
  const session = await readSession(req);
  const authenticated = Boolean(session && session.purpose !== 'recovery');
  // Never associate a request with an account just because its email matches.
  const ticket = { id: uid(16), userId: authenticated ? req.user.id : null, kind: body.kind, channel: 'public-form',
    contactEmail: email, contactName: name, contactVerified: authenticated && req.user.email === email,
    subject, message, status: 'open', replies: [], createdAt: Date.now() };
  db.supportTickets.push(ticket); await save();
  // No lookup by email, no public request history and no automatic data deletion.
  res.status(201).json({ reference: ticket.id, createdAt: ticket.createdAt,
    message: 'Solicitud registrada. Conservá la referencia. No se enviaron correos ni se eliminaron datos automáticamente.' });
}));
export default r;
