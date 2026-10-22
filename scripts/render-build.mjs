import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
for (const args of [['ci', '--prefix', 'server', '--omit=dev'], ['ci', '--prefix', 'client', '--include=dev'], ['run', 'build', '--prefix', 'client']]) {
  const result = spawnSync('npm', args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32', windowsHide: true });
  if (result.error || result.status !== 0) { console.error('No se pudo completar la compilación para Render.'); process.exit(result.status || 1); }
}
