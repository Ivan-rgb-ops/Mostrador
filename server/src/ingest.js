import { fetchPublicPage } from './public-web.js';
import * as cheerio from 'cheerio';
import { chunkText } from './rag.js';
import { db, save, uid } from './db.js';

const MAX_CHARS = 200_000;

export async function addSource(bot, { type, title, content }) {
  const owned = new Set(db.bots.filter((b) => b.userId === bot.userId).map((b) => b.id));
  const sources = db.sources.filter((s) => owned.has(s.botId));
  if (sources.length >= 100 || db.sources.filter((s) => s.botId === bot.id).length >= 40 || sources.reduce((n, s) => n + s.chars, 0) + Math.min(content.length, MAX_CHARS) > 2_000_000) throw Object.assign(new Error('Llegaste al límite de conocimiento guardado de esta cuenta. Revisá tus fuentes antes de agregar más.'), { status: 429 });
  const text = content.slice(0, MAX_CHARS);
  const chunks = chunkText(text).map((t) => ({ id: uid(6), text: t }));
  if (!chunks.length) throw Object.assign(new Error('No encontramos texto para guardar.'), { status: 400 });
  const src = { id: uid(), botId: bot.id, type, title: title.slice(0, 120), chars: text.length, chunks, createdAt: Date.now() };
  db.sources.push(src);
  await save();
  return src;
}

export const sourceSummary = (s) => ({ id: s.id, type: s.type, title: s.title, chars: s.chars, chunks: s.chunks.length, createdAt: s.createdAt, preview: s.chunks[0]?.text.slice(0, 160) });

export async function fetchPageText(raw) {
  const { url: u, html } = await fetchPublicPage(raw);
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
