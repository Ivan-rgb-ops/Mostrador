import dns from 'node:dns/promises';
import net from 'node:net';
import * as cheerio from 'cheerio';
import { chunkText } from './rag.js';
import { db, save, uid } from './db.js';

const MAX_CHARS = 200_000;

export async function addSource(bot, { type, title, content }) {
  const text = content.slice(0, MAX_CHARS);
  const chunks = chunkText(text).map((t) => ({ id: uid(6), text: t }));
  if (!chunks.length) throw Object.assign(new Error('No encontramos texto para guardar.'), { status: 400 });
  const src = { id: uid(), botId: bot.id, type, title: title.slice(0, 120), chars: text.length, chunks, createdAt: Date.now() };
  db.sources.push(src);
  await save();
  return src;
}

export const sourceSummary = (s) => ({ id: s.id, type: s.type, title: s.title, chars: s.chars, chunks: s.chunks.length, createdAt: s.createdAt, preview: s.chunks[0]?.text.slice(0, 160) });

function isPrivateIp(ip) {
  if (net.isIPv6(ip)) return ip === '::1' || /^f[cd]/i.test(ip) || /^fe80/i.test(ip) || ip.startsWith('::ffff:127.');
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

// Protección SSRF: sólo http(s) públicos.
async function assertPublicUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw Object.assign(new Error('La URL no es válida.'), { status: 400 }); }
  if (!/^https?:$/.test(u.protocol)) throw Object.assign(new Error('Sólo se aceptan URLs http o https.'), { status: 400 });
  const addrs = await dns.lookup(u.hostname, { all: true }).catch(() => []);
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) {
    throw Object.assign(new Error('No pudimos acceder a esa URL. Usá una página pública.'), { status: 400 });
  }
  return u;
}

export async function fetchPageText(raw) {
  let u = await assertPublicUrl(raw);
  let res;
  for (let hop = 0; hop <= 5; hop++) {
    res = await fetch(u, { headers: { 'User-Agent': 'ChatbotCreatorBot/1.0' }, redirect: 'manual', signal: AbortSignal.timeout(15_000) });
    if (![301, 302, 303, 307, 308].includes(res.status)) break;
    const location = res.headers.get('location');
    await res.body?.cancel();
    if (!location || hop === 5) throw Object.assign(new Error('La página tiene demasiadas redirecciones o una redirección inválida.'), { status: 400 });
    // Validate each destination before requesting it, not after following it.
    u = await assertPublicUrl(new URL(location, u).href);
  }
  if (!res.ok) throw Object.assign(new Error(`La página respondió ${res.status}.`), { status: 400 });
  const html = (await res.text()).slice(0, 2_000_000);
  const $ = cheerio.load(html);
  $('script,style,noscript,nav,footer,header,svg,iframe,form').remove();
  const title = $('title').first().text().trim() || u.hostname;
  const text = ($('main').text().trim().length > 200 ? $('main') : $('body')).text().replace(/\s*\n\s*/g, '\n').replace(/[ \t]+/g, ' ');
  return { title, text };
}

export async function fileToText(file) {
  const name = file.originalname.toLowerCase();
  if (name.endsWith('.pdf')) {
    const pdf = (await import('pdf-parse/lib/pdf-parse.js')).default;
    try {
      // The bundled PDF.js parser expects Uint8Array semantics, not Buffer.slice.
      return (await pdf(Uint8Array.from(file.buffer))).text;
    } catch {
      throw Object.assign(new Error('No pudimos leer ese PDF. Verificá que no esté dañado ni protegido por contraseña.'), { status: 400 });
    }
  }
  if (/\.html?$/.test(name)) {
    const $ = cheerio.load(file.buffer.toString('utf8'));
    $('script,style,noscript,svg,iframe').remove();
    return $('body').text().replace(/\s+/g, ' ').trim();
  }
  if (/\.(txt|md|csv|json)$/.test(name)) return file.buffer.toString('utf8');
  throw Object.assign(new Error('Formato no soportado. Subí PDF, TXT, MD, CSV o HTML.'), { status: 400 });
}
