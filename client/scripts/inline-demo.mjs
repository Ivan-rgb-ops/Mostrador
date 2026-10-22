// Junta el build de demo en un único HTML: ../mostrador-demo.html
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../dist-demo/', import.meta.url));
let html = readFileSync(join(dir, 'demo.html'), 'utf8');
const assets = join(dir, 'assets');
for (const f of readdirSync(assets)) {
  if (!f.endsWith('.css') && !f.endsWith('.js')) continue;
  const src = readFileSync(join(assets, f), 'utf8');
  if (f.endsWith('.css')) html = html.replace(new RegExp(`<link[^>]*${f}[^>]*>`), () => `<style>${src}</style>`);
  if (f.endsWith('.js')) html = html.replace(new RegExp(`<script[^>]*${f}[^>]*></script>`), () => '').replace('</body>', () => `<script type="module">${src.replace(/<\/script/g, '<\\/script')}</script></body>`);
}
writeFileSync(new URL('../../mostrador-demo.html', import.meta.url), html);
console.log('mostrador-demo.html listo (' + Math.round(html.length / 1024) + ' KB)');
