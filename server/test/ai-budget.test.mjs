import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
const server = path.join(root, 'server');
function run(dir, overrides = {}, count = 1) {
  const code = `const { consumeProviderRequest } = await import('./server/src/ai-limits.js');
    const { db } = await import('./server/src/db.js');
    const results = await Promise.all(Array.from({length:${count}}, async()=>{try{await consumeProviderRequest();return 'ok';}catch(e){return e.code;}}));
    console.log(JSON.stringify({results, requests:db.aiUsage.reduce((a,d)=>a+d.requests,0)}));`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: root, encoding: 'utf8', env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: '', DATA_DIR: dir, JWT_SECRET: 'isolated-test-signing-secret-0123456789', AUTH_PROVIDER: 'local', PUBLIC_URL: 'http://localhost:4000', AI_ENABLED: 'true', AI_MAX_REQUESTS_TOTAL: '3', AI_MAX_REQUESTS_PER_DAY: '300', ...overrides } });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout.trim());
}
function temporary(t) {
  const dir = mkdtempSync(path.join(server, '.test-data-budget-'));
  t.after(()=>{ const actual=realpathSync(dir); assert.ok(actual.startsWith(realpathSync(server)+path.sep+'.test-data-budget-')); rmSync(actual,{recursive:true}); });
  return dir;
}
test('tope acumulado incluye días anteriores y persiste tras reiniciar', (t) => {
  const dir=temporary(t); writeFileSync(path.join(dir,'db.json'), JSON.stringify({aiUsage:[{id:'2025-01-01',requests:2}]}));
  assert.deepEqual(run(dir,{},4), {results:['ok','ai_total_limit','ai_total_limit','ai_total_limit'],requests:3});
  assert.deepEqual(run(dir), {results:['ai_total_limit'],requests:3});
});
test('interruptor pausa antes de reservar un intento', (t) => {
  assert.deepEqual(run(temporary(t),{AI_ENABLED:'false'}),{results:['ai_paused'],requests:0});
});
test('tope cero bloquea y un contador inválido se rechaza', (t) => {
  const dir=temporary(t); assert.deepEqual(run(dir,{AI_MAX_REQUESTS_TOTAL:'0'}),{results:['ai_total_limit'],requests:0});
  writeFileSync(path.join(dir,'db.json'),JSON.stringify({aiUsage:[{id:'2025-01-01',requests:-1}]}));
  assert.equal(run(dir).results[0],'ai_usage_invalid');
});
