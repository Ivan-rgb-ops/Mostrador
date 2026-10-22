// Chunking + búsqueda BM25 sobre el conocimiento de cada bot. Sin dependencias.
import { db } from './db.js';

const STOP = new Set(('de la que el en y a los del se las por un para con no una su al lo como mas pero sus le ya o este si porque esta entre cuando muy sin sobre tambien me hasta hay donde quien desde todo nos durante todos uno les ni contra otros ese eso ante ellos e esto mi antes algunos que unos yo otro otras otra el tanto esa estos mucho quienes nada muchos cual poco ella estar estas algunas algo nosotros es son the of and to in is for on with you your can how what'
).split(' '));

export const normalize = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function tokenize(text) {
  return normalize(text).split(/[^a-z0-9ñ]+/).filter((t) => t.length > 1 && !STOP.has(t));
}

export function chunkText(text, size = 900, overlap = 150) {
  const clean = text.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (!clean) return [];
  const parts = clean.split(/\n\n+|(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/);
  const chunks = [];
  let cur = '';
  for (const p of parts) {
    if ((cur + ' ' + p).length > size && cur) {
      chunks.push(cur.trim());
      cur = cur.slice(-overlap) + ' ' + p;
    } else cur = cur ? cur + '\n' + p : p;
    while (cur.length > size * 1.6) { // párrafos gigantes
      chunks.push(cur.slice(0, size).trim());
      cur = cur.slice(size - overlap);
    }
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks;
}

const tokenCache = new Map(); // chunkId -> tokens
const tokensOf = (c) => {
  let t = tokenCache.get(c.id);
  if (!t) { t = tokenize(c.text); tokenCache.set(c.id, t); }
  return t;
};

export function retrieve(botId, query, k = 4) {
  const chunks = [];
  for (const s of db.sources) {
    if (s.botId !== botId) continue;
    for (const c of s.chunks) chunks.push({ ...c, title: s.title });
  }
  const q = [...new Set(tokenize(query))];
  if (!chunks.length || !q.length) return [];

  const N = chunks.length;
  const toks = chunks.map(tokensOf);
  const avg = toks.reduce((a, t) => a + t.length, 0) / N || 1;
  const df = Object.fromEntries(q.map((t) => [t, toks.filter((x) => x.includes(t)).length]));
  const k1 = 1.4, b = 0.75;

  const scored = chunks.map((c, i) => {
    const t = toks[i];
    let score = 0;
    for (const term of q) {
      const f = t.reduce((n, x) => n + (x === term ? 1 : 0), 0);
      if (!f) continue;
      const idf = Math.log(1 + (N - df[term] + 0.5) / (df[term] + 0.5));
      score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * t.length) / avg)));
    }
    return { text: c.text, title: c.title, score };
  });
  // With a single source BM25 can score an exact, useful term below .3.
  return scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, k);
}
