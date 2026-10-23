import dns from 'node:dns/promises';
import ipaddr from 'ipaddr.js';
import { Agent, fetch as networkFetch } from 'undici';

export const MAX_PAGE_BYTES = 2_000_000;
const invalid = () => Object.assign(new Error('Usá una página HTTP/HTTPS pública, sin credenciales ni direcciones internas.'), { status: 400 });
export const isPublicAddress = (address) => {
  try { return ipaddr.process(address).range() === 'unicast'; } catch { return false; }
};
export function publicPageUrl(raw) {
  let url;
  try { url = new URL(raw); } catch { throw invalid(); }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || (ipaddr.isValid(host) && !isPublicAddress(host))) throw invalid();
  return url;
}
// Validate the address used by the socket, rather than checking DNS before fetch.
export function publicLookup(resolve = dns.lookup) {
  return (host, options, callback) => {
    Promise.resolve().then(() => resolve(host, { all: true })).then((records) => {
      if (!records.length || records.some((r) => !isPublicAddress(r.address))) throw invalid();
      const selected = options.family ? records.filter((r) => r.family === options.family) : records;
      if (!selected.length) throw invalid();
      if (options.all) callback(null, selected); else callback(null, selected[0].address, selected[0].family);
    }).catch(callback);
  };
}
export async function readPageBody(response, maximum = MAX_PAGE_BYTES) {
  if (Number(response.headers.get('content-length')) > maximum) {
    await response.body?.cancel();
    throw Object.assign(new Error('La página supera el tamaño máximo de 2 MB.'), { status: 413 });
  }
  if (!response.body) return '';
  const reader = response.body.getReader(), chunks = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > maximum) throw Object.assign(new Error('La página supera el tamaño máximo de 2 MB.'), { status: 413 });
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks, size).toString('utf8');
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
export async function fetchPublicPage(raw, { resolve = dns.lookup, request = networkFetch } = {}) {
  let url = publicPageUrl(raw);
  const agent = new Agent({ connect: { timeout: 8000, lookup: publicLookup(resolve) } });
  const signal = AbortSignal.timeout(15_000);
  try {
    for (let hop = 0; hop <= 5; hop++) {
      const response = await request(url, { headers: { 'User-Agent': 'MostradorBot/1.0' }, redirect: 'manual', dispatcher: agent, signal });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location'); await response.body?.cancel();
        if (!location || hop === 5) throw Object.assign(new Error('La página tiene demasiadas redirecciones o una redirección inválida.'), { status: 400 });
        url = publicPageUrl(new URL(location, url).href);
        continue;
      }
      if (!response.ok) { await response.body?.cancel(); throw Object.assign(new Error(`La página respondió ${response.status}.`), { status: 400 }); }
      return { url, html: await readPageBody(response) };
    }
  } catch (error) {
    if (error.status) throw error;
    throw Object.assign(new Error('No pudimos importar esa página pública. Revisá la dirección e intentá más tarde.'), { status: 400 });
  } finally { await agent.destroy(); }
}
