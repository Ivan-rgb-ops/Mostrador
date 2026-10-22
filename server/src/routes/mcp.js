import { Router } from '../http.js';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../auth.js';
import { db, save, uid } from '../db.js';
import { asyncRoute, stringField } from '../http.js';
import { endpointUrl, withMcp } from '../mcp.js';
import { seal } from '../sessions.js';

const r = Router(); r.use(requireAuth);
const limit = rateLimit({ windowMs: 60000, limit: 5, keyGenerator: (req) => req.user.id, message: { error: 'Esperá un minuto antes de probar otra conexión MCP.' } });
const view = ({ credentials, ...server }) => ({ ...server, hasToken: !!credentials });
r.get('/', async (req, res) => res.json({ servers: db.mcpServers.filter((s) => s.userId === req.user.id).map(view) }));
r.post('/', limit, asyncRoute(async (req, res) => {
  if (db.mcpServers.filter((s) => s.userId === req.user.id).length >= 5) return res.status(403).json({ error: 'Podés conectar hasta cinco servidores MCP.' });
  const name = stringField(req.body?.name, 'el nombre', { max: 80 });
  const url = endpointUrl(stringField(req.body?.url, 'la URL', { max: 2048 })).href;
  const token = stringField(req.body?.token, 'el token', { max: 4000, optional: true });
  if (token && !/^[A-Za-z0-9._~+/-]+=*$/.test(token)) return res.status(400).json({ error: 'Ingresá un token Bearer válido, sin el prefijo Bearer ni espacios.' });
  const credentials = token ? seal({ token }) : undefined;
  if (db.mcpServers.some((s) => s.userId === req.user.id && s.url === url)) return res.status(409).json({ error: 'Ese servidor ya está conectado.' });
  try {
    const result = await withMcp({ url, credentials }, (client) => client.listTools());
    const catalog = token ? JSON.parse(JSON.stringify(result.tools).replaceAll(token, '[token oculto]')) : result.tools;
    const tools = catalog.slice(0, 50).filter((t) => /^[a-zA-Z0-9_.-]{1,128}$/.test(t.name)).map((t) => ({ name: t.name, description: (t.description || '').slice(0, 800), inputSchema: t.inputSchema, readOnly: t.annotations?.readOnlyHint === true && t.annotations?.destructiveHint !== true }));
    // Revisar de nuevo después del await para no superar cupos con conexiones concurrentes.
    if (db.mcpServers.filter((s) => s.userId === req.user.id).length >= 5 || db.mcpServers.some((s) => s.userId === req.user.id && s.url === url)) return res.status(409).json({ error: 'La conexión ya existe o alcanzaste el límite.' });
    const server = { id: uid(), userId: req.user.id, name, url, credentials, tools, createdAt: Date.now() };
    db.mcpServers.push(server); await save(); res.status(201).json({ server: view(server) });
  } catch { res.status(400).json({ error: 'No pudimos conectar. Revisá el endpoint MCP HTTPS, su token y que admita Streamable HTTP. Se bloquean redes privadas y redirecciones.' }); }
}));
r.delete('/:id', async (req, res) => {
  const server = db.mcpServers.find((s) => s.id === req.params.id && s.userId === req.user.id);
  if (!server) return res.status(404).json({ error: 'Conexión no encontrada.' });
  db.mcpServers.splice(db.mcpServers.indexOf(server), 1);
  for (const bot of db.bots.filter((b) => b.userId === req.user.id)) bot.mcpTools = (bot.mcpTools || []).filter((t) => t.serverId !== server.id);
  await save(); res.json({ ok: true });
});
export default r;
