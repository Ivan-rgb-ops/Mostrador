import { isIP } from 'node:net';
import { badRequest } from './http.js';

// Guardamos nombres de host: cada entrada habilita ese host y sus subdominios.
export function normalizeDomains(value) {
  if (!Array.isArray(value) || value.length > 20) throw badRequest('Agregá hasta 20 dominios, uno por línea.');
  const hosts = value.filter((entry) => entry !== '').map((entry) => {
    if (typeof entry !== 'string' || entry.length > 2048) throw badRequest('Revisá los dominios permitidos.');
    const text = entry.trim();
    if (!text) return '';
    let url;
    try { url = new URL(text.includes('://') ? text : `https://${text}`); } catch { throw badRequest(`El dominio “${text}” no es válido.`); }
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    const ip = isIP(host.replace(/^\[|\]$/g, ''));
    const domain = host.length <= 253 && host.includes('.') && host.split('.').every((part) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part));
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || /[\s\\*]/.test(text) || !(ip || domain || host === 'localhost')) {
      throw badRequest(`Ingresá un dominio o una URL HTTP/HTTPS de tu sitio, sin credenciales ni comodines. Revisá “${text}”.`);
    }
    // Permitir pegar una URL publicada completa (por ejemplo GitHub Pages).
    // La autorización usa el host; una ruta o parámetros no restringen el acceso.
    return host;
  });
  return [...new Set(hosts.filter(Boolean))];
}

export function allowsSite(domains, source) {
  if (!Array.isArray(domains) || !domains.length) return false;
  try {
    const url = new URL(source);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return false;
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    return domains.some((domain) => host === domain || (!isIP(domain.replace(/^\[|\]$/g, '')) && host.endsWith(`.${domain}`)));
  } catch { return false; }
}
