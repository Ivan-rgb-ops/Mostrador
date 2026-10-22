import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import postcss from 'postcss';
import { TAGS } from '../src/pages/landing-demo.js';

// Server rendering checks markup only; it does not replace browser visual QA.
const clientDir = fileURLToPath(new URL('../', import.meta.url));
const server = await createServer({ root: clientDir, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { default: Landing } = await server.ssrLoadModule('/src/pages/Landing.jsx');
  const { default: LandingNav } = await server.ssrLoadModule('/src/components/LandingNav.jsx');
  const html = renderToStaticMarkup(React.createElement(StaticRouter, { location: '/' }, React.createElement(Landing)));
  const navigation = renderToStaticMarkup(React.createElement(LandingNav));
  const visitorMenu = renderToStaticMarkup(React.createElement(LandingNav, null,
    React.createElement('a', { href: '/login' }, 'Ingresar'),
    React.createElement('a', { href: '/register' }, 'Crear cuenta')));
  const accountMenu = renderToStaticMarkup(React.createElement(LandingNav, null,
    React.createElement('a', { href: '/app' }, 'Mis chatbots'),
    React.createElement('button', { type: 'button' }, 'Salir de mi cuenta')));
  for (const route of ['/login', '/register']) assert.ok(visitorMenu.includes(`href="${route}"`), 'Los accesos de cuenta deben estar presentes en el menú móvil');
  assert.ok(accountMenu.includes('href="/app"'));
  assert.ok(accountMenu.includes('Salir de mi cuenta'));
  assert.equal((html.match(/<main\b/g) || []).length, 1);
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.equal((html.match(/role="switch"/g) || []).length, TAGS.length);
  assert.equal((html.match(/aria-checked="true"/g) || []).length, TAGS.length);
  assert.ok(html.includes('data-model="15-pro"'));
  assert.ok(html.includes('ip-content'));
  assert.ok(html.includes('Reiniciar conversación de ejemplo'));
  assert.ok((html.match(/href="\/register"/g) || []).length >= 2);
  for (const anchor of ['contenido', 'demo', 'como', 'funciones', 'preguntas']) assert.ok(html.includes(`id="${anchor}"`));
  for (const anchor of ['demo', 'como', 'funciones', 'preguntas']) assert.ok(navigation.includes(`href="#${anchor}"`));
  assert.ok(navigation.includes('Abrir menú de secciones'));
  assert.ok(html.indexOf('Crear mi chatbot') < html.indexOf('Información de la demo'));
  assert.ok(html.includes('role="log"'));
  assert.ok(html.includes('aria-label="Pregunta de prueba"'));
  assert.ok(html.includes('aria-label="Enviar pregunta"'));
  const demoLink = [...html.matchAll(/<a\b[^>]*href="#demo"[^>]*>([\s\S]*?)<\/a>/g)].find((match) => match[1].includes('Probar la demo'));
  assert.ok(demoLink, 'La acción para probar el chat debe estar presente');
  assert.match(demoLink[1], /<svg\b[^>]*width="20"[^>]*height="20"/, 'La flecha del CTA necesita tamaño intrínseco para evitar el tamaño SVG predeterminado de 300 × 150');
  assert.ok(html.includes('Panadería ficticia'));
  assert.ok(html.includes('&lt;script'));
  assert.ok(!html.includes('dangerouslySetInnerHTML'));

  const css = readFileSync(new URL('../src/pages/Landing.css', import.meta.url), 'utf8');
  const parsed = postcss.parse(css);
  let reducedMotion = false;
  parsed.walkAtRules('media', (rule) => { if (rule.params.includes('prefers-reduced-motion')) reducedMotion = true; });
  assert.ok(reducedMotion);
  assert.ok(css.includes('animation-delay: .04s'));
  assert.ok(!/ease-in-out|linear-gradient|radial-gradient/.test(css));
  const { default: IPhoneMockup } = await server.ssrLoadModule('/src/components/ui/iphone-mockup.jsx');
  const phone = renderToStaticMarkup(React.createElement(IPhoneMockup, { scale: .85 }, React.createElement('button', { type: 'button' }, 'Contenido interactivo')));
  assert.ok(phone.includes('--ip-width:354.45'));
  assert.ok(phone.includes('<button type="button">Contenido interactivo</button>'));
  assert.ok(phone.includes('ip-island'));
  const plain = renderToStaticMarkup(React.createElement(IPhoneMockup, { model: 'plain' }, 'Pantalla'));
  assert.ok(!plain.includes('class="ip-island"'));
  assert.ok(!plain.includes('class="ip-home"'));
  const landscape = renderToStaticMarkup(React.createElement(IPhoneMockup, { orientation: 'landscape', shadow: false }, 'Horizontal'));
  assert.ok(landscape.includes('data-orientation="landscape"'));
  assert.ok(landscape.includes('--ip-aspect:876 / 417'));
  assert.ok(landscape.includes('--ip-shadow:none'));
  console.log('OK: render React, controles accesibles, navegación, escape de código y CSS.');
  console.log('La comprobación no valida disposición visual ni interacción en un navegador.');
} finally {
  await server.close();
}
