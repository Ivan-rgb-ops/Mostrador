import dns from 'node:dns/promises';
import ipaddr from 'ipaddr.js';
import { Agent, fetch as safeFetch } from 'undici';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { db } from './db.js';
import { badRequest } from './http.js';
import { unseal } from './sessions.js';

export function endpointUrl(raw) {
  let url;
  try { url = new URL(raw); } catch { throw badRequest('Ingresá una URL válida del endpoint MCP.'); }
  const test = process.env.NODE_ENV === 'test' && process.env.MCP_TEST_ORIGIN === url.origin;
  if ((!test && url.protocol !== 'https:') || url.username || url.password || url.search || url.hash || /\s/.test(raw)) throw badRequest('Usá un endpoint HTTPS sin credenciales, parámetros ni fragmentos.');
  if (!test && ipaddr.isValid(url.hostname.replace(/^\[|\]$/g, '')) && ipaddr.process(url.hostname.replace(/^\[|\]$/g, '')).range() !== 'unicast') throw badRequest('El servidor MCP debe ser público.');
  return url;
}

export async function withMcp(server, run) {
  const url = endpointUrl(server.url);
  const test = process.env.NODE_ENV === 'test' && process.env.MCP_TEST_ORIGIN === url.origin;
  const agent = new Agent({ connect: { timeout: 8000, lookup(host, options, callback) {
    dns.lookup(host, { all: true }).then((records) => {
      if (!records.length || (!test && records.some((r) => ipaddr.process(r.address).range() !== 'unicast'))) return callback(new Error('Dirección MCP no pública.'));
      const filtered = options.family ? records.filter((r) => r.family === options.family) : records;
      if (!filtered.length) return callback(new Error('Dirección MCP no disponible.'));
      if (options.all) callback(null, filtered); else callback(null, filtered[0].address, filtered[0].family);
    }).catch(callback);
  } } });
  const total = AbortSignal.timeout(15000);
  const token = server.credentials ? unseal(server.credentials).token : '';
  const transport = new StreamableHTTPClientTransport(url, { requestInit: { redirect: 'error', ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}) }, fetch: async (input, init = {}) => {
    const target = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    if (target.origin !== url.origin || target.pathname !== url.pathname) throw new Error('Destino MCP inesperado.');
    // Un literal IP evita lookup: validar también aquí. Los hostnames usan DNS fijado en el socket.
    endpointUrl(target.href);
    const response = await safeFetch(target, { ...init, redirect: 'error', dispatcher: agent, signal: init.signal ? AbortSignal.any([total, init.signal]) : total });
    if (!response.body) return response;
    let bytes = 0;
    const body = response.body.pipeThrough(new TransformStream({ transform(chunk, controller) { bytes += chunk.byteLength; if (bytes > 1_000_000) throw new Error('Respuesta MCP demasiado grande.'); controller.enqueue(chunk); } }));
    return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
  } });
  const client = new Client({ name: 'mostrador', version: '1.0.0' }, { capabilities: {}, listMaxPages: 3 });
  try { await client.connect(transport, { timeout: 10000 }); return await run(client); }
  finally { await client.close().catch(() => {}); await agent.destroy(); }
}

export function validateMcpTools(userId, value) {
  if (!Array.isArray(value) || value.length > 8) throw badRequest('Elegí hasta ocho herramientas MCP.');
  const result = [];
  for (const item of value) {
    const server = db.mcpServers.find((s) => s.id === item?.serverId && s.userId === userId);
    if (!server || !server.tools.some((t) => t.name === item.name && t.readOnly)) throw badRequest('La herramienta MCP no está disponible para esta cuenta o no es de lectura.');
    if (!result.some((t) => t.serverId === server.id && t.name === item.name)) result.push({ serverId: server.id, name: item.name });
  }
  return result;
}

export function toolsForBot(bot) {
  return (bot.mcpTools || []).map((item, i) => {
    const server = db.mcpServers.find((s) => s.id === item.serverId && s.userId === bot.userId);
    const tool = server?.tools.find((t) => t.name === item.name && t.readOnly);
    if (!tool) return null;
    return { type: 'function', function: { name: `mcp_${i}`, description: `${server.name}: ${tool.description || tool.name}`.slice(0, 800), parameters: tool.inputSchema }, run: async (args) => {
      try { return await withMcp(server, async (client) => {
        // Revalidar el catálogo del servidor: una definición cambiada requiere revisión del dueño.
        const current = (await client.listTools()).tools.find((t) => t.name === tool.name);
        if (!current || current.annotations?.readOnlyHint !== true || current.annotations?.destructiveHint === true || JSON.stringify(current.inputSchema) !== JSON.stringify(tool.inputSchema)) throw new Error('La herramienta cambió. Revisá la conexión MCP.');
        const result = await client.callTool({ name: tool.name, arguments: args }, { timeout: 10000 });
        if (result.isError) throw new Error('La herramienta MCP no pudo responder.');
        return JSON.stringify(result.content.filter((c) => c.type === 'text').map((c) => c.text)).slice(0, 12000);
      }); } catch { throw new Error('La herramienta MCP no pudo responder. Revisá el endpoint, el token y los permisos de la conexión.'); }
    } };
  }).filter(Boolean);
}
