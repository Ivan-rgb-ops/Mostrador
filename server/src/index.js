import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { config, ROOT } from './config.js';
import authRoutes from './routes/auth.js';
import botRoutes from './routes/bots.js';
import publicRoutes from './routes/public.js';
import accountRoutes from './routes/account.js';
import mcpRoutes from './routes/mcp.js';
import legalRoutes from './routes/legal.js';
import { providerName, providerStatus } from './llm.js';
import { csrfGuard } from './sessions.js';
import { storageStatus, closeDatabase } from './db.js';

const app = express();
app.set('trust proxy', config.trustProxy);
app.use(express.json({ limit: '1mb' }));
app.use((_req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'" });
  if (config.auth.secureCookies) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
});
app.get('/api/health', (_req, res) => { const storage = storageStatus(); res.status(storage.ready ? 200 : 503).json({ ok: storage.ready, version: '0.1.0-beta', storage: storage.driver, ...providerStatus() }); });
app.use('/api', (_req, res, next) => storageStatus().ready ? next() : res.status(503).json({ error: 'El almacenamiento no está disponible. Intentá nuevamente más tarde.' }));
app.use(['/api/auth', '/api/bots', '/api/account', '/api/mcp', '/api/legal'], (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, csrfGuard);

app.use('/api/public', publicRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/bots', botRoutes);
app.use('/api/account', accountRoutes);
app.use('/api/mcp', mcpRoutes);
app.use('/api/legal', legalRoutes);

// El widget se sirve con CORS abierto y cache corta.
app.get('/widget.js', (_req, res) => {
  res.set({ 'Content-Type': 'application/javascript; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=300' });
  res.sendFile(path.join(ROOT, 'public', 'widget.js'));
});

// En producción servimos el frontend compilado.
if (fs.existsSync(config.clientDist)) {
  app.use(express.static(config.clientDist));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
}

app.use('/api', (_req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));
app.use((err, _req, res, _next) => {
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
  if (status === 500) console.error(err);
  res.status(status).json({ error: err.type === 'entity.parse.failed' ? 'El formato de la solicitud no es válido.' : err.code === 'LIMIT_FILE_SIZE' ? 'El archivo supera los 8 MB.' : status === 500 ? 'Algo salió mal de nuestro lado.' : err.message });
});

const server = app.listen(config.port, config.host, () => {
  console.log(`API lista en http://localhost:${config.port}  ·  IA: ${providerName()}`);
  if (providerName() === 'mock') console.log('⚠ Sin API key: usando modo demo. Configurá .env para respuestas reales.');
  else if (!providerStatus().configured) console.log('⚠ Falta configurar la API key del proveedor en .env. La gestión de bots sigue disponible.');
});
server.on('error', async (error) => {
  console.error(error.code === 'EADDRINUSE' ? `El puerto ${config.port} ya está ocupado. Elegí otro puerto.` : `No se pudo iniciar el servidor: ${error.code || error.message}`);
  process.exitCode = 1;
  await closeDatabase().catch(() => {});
});
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  if (stopping) return; stopping = true;
  const timer = setTimeout(() => process.exit(1), 25_000); timer.unref();
  server.close(async () => { try { await closeDatabase(); clearTimeout(timer); process.exit(0); } catch { process.exit(1); } });
});
