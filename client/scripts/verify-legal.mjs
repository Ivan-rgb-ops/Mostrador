import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const server = await createServer({ root, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const pages = await server.ssrLoadModule('/src/pages/LegalPages.jsx');
  const { default: Footer } = await server.ssrLoadModule('/src/components/SiteFooter.jsx');
  const render = (component, location) => renderToStaticMarkup(React.createElement(StaticRouter, { location }, React.createElement(component)));
  for (const [component, location] of [['LegalHome', '/legal'], ['PrivacyPage', '/privacidad'], ['TermsPage', '/terminos'], ['CookiesPage', '/cookies'], ['AiPage', '/uso-de-ia'], ['DataAgreementPage', '/acuerdo-de-datos']]) {
    const html = render(pages[component], location);
    assert.equal((html.match(/<main\b/g) || []).length, 1, component);
    assert.equal((html.match(/<h1\b/g) || []).length, 1, component);
    for (const [, target] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes(`id="${target}"`), `Ancla inexistente: ${target}`);
    assert.ok(!html.includes('undefined')); assert.ok(!html.includes('dangerouslySetInnerHTML'));
  }
  const footer = render(Footer, '/');
  for (const href of ['/privacidad', '/terminos', '/cookies', '/uso-de-ia', '/contact', '/datos']) assert.ok(footer.includes(`href="${href}"`));
  assert.ok(footer.includes('©'));
  const cookies = render(pages.CookiesPage, '/cookies');
  assert.ok(cookies.includes('mostrador_session')); assert.ok(cookies.includes('cc_sid_'));
  console.log('OK: seis páginas legales renderizan, sus índices apuntan a secciones reales y el pie contiene los enlaces.');
  console.log('SSR no verifica diseño visual, foco ni interacción del formulario en un navegador.');
} finally { await server.close(); }
