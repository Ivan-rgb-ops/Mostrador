import test from 'node:test';
import assert from 'node:assert/strict';
import { TAGS, CHIPS, MISS, getDemoReply } from '../src/pages/landing-demo.js';

const enabled = Object.fromEntries(TAGS.map(({ id }) => [id, true]));

test('todas las preguntas sugeridas conservan sus respuestas y fuentes', () => {
  CHIPS.forEach((question, i) => {
    const reply = getDemoReply(question, enabled);
    assert.equal(reply.sourceId, TAGS[i].id);
    assert.equal(reply.text, TAGS[i].text);
  });
});

test('apagar y reactivar cada ficha cambia la respuesta a su pregunta', () => {
  CHIPS.forEach((question, i) => {
    assert.deepEqual(getDemoReply(question, { ...enabled, [TAGS[i].id]: false }), { text: MISS, miss: true });
    assert.equal(getDemoReply(question, enabled).sourceId, TAGS[i].id);
  });
});

test('una pregunta desconocida nunca obtiene información inventada', () => {
  assert.deepEqual(getDemoReply('¿Venden zapatillas?', enabled), { text: MISS, miss: true });
});

test('reconoce mayúsculas, tildes, puntuación y sinónimos', () => {
  for (const question of ['¿ENVÍOS?', '¿Tienen delivery?', '  ENVÍO  ']) assert.equal(getDemoReply(question, enabled).sourceId, 'envios');
  assert.equal(getDemoReply('¿Tortas de cumpleaños?', enabled).sourceId, 'tortas');
});

test('no confunde palabras parciales ni interpreta etiquetas como HTML', () => {
  assert.equal(getDemoReply('reenvios', enabled).miss, true);
  assert.equal(getDemoReply('<img src=x onerror=alert(1)>', enabled).miss, true);
});

test('todas las fichas apagadas siempre producen la respuesta sin dato', () => {
  const disabled = Object.fromEntries(TAGS.map(({ id }) => [id, false]));
  CHIPS.forEach((question) => assert.equal(getDemoReply(question, disabled).text, MISS));
});
