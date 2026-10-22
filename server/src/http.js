export const asyncRoute = (handler) => (req, res, next) => Promise.resolve().then(() => handler(req, res, next)).catch(next);
export const badRequest = (message) => Object.assign(new Error(message), { status: 400 });

export function stringField(value, label, { max = 200_000, optional = false } = {}) {
  if (optional && value == null) return '';
  if (optional && typeof value === 'string' && !value.trim()) return '';
  if (typeof value !== 'string' || !value.trim()) throw badRequest(`Completá ${label} con texto válido.`);
  if (value.length > max) throw badRequest(`${label} supera el máximo de ${max} caracteres.`);
  return value.trim();
}
import { Router as ExpressRouter } from 'express';

export function Router() {
  const router = ExpressRouter();
  for (const method of ['get', 'post', 'put', 'delete', 'patch']) {
    const register = router[method].bind(router);
    router[method] = (path, ...handlers) => register(path, ...handlers.flat(Infinity).map((handler) => asyncRoute(handler)));
  }
  return router;
}
