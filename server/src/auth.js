import { db } from './db.js';
import { readSession } from './sessions.js';

export function requireAuth(req, res, next) {
  readSession(req).then((session) => {
    if (!session || session.purpose === 'recovery') return res.status(401).json({ error: 'Iniciá sesión para continuar.' });
    next();
  }).catch(next);
}

// Carga el bot y verifica que pertenezca al usuario.
export function loadOwnBot(req, res, next) {
  const bot = db.bots.find((b) => b.id === req.params.id && b.userId === req.user.id);
  if (!bot) return res.status(404).json({ error: 'No encontramos ese chatbot.' });
  req.bot = bot;
  next();
}

export const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, emailVerified: u.emailVerified === true });
