import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

let root = fileURLToPath(new URL('../', import.meta.url));
// Native PostgreSQL interprets an accented Windows installation path using the system code page.
// Keep the installation and data paths in ASCII without changing the user's project directory.
if (process.platform === 'win32' && /[^\x00-\x7f]/.test(root)) {
  root = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '(New-Object -ComObject Scripting.FileSystemObject).GetFolder($env:MOSTRADOR_TEST_ROOT).ShortPath'],
    { encoding: 'utf8', windowsHide: true, env: { ...process.env, MOSTRADOR_TEST_ROOT: root } }).trim();
  if (/[^\x00-\x7f]/.test(root)) throw new Error('Las pruebas de PostgreSQL en Windows requieren una ruta corta ASCII habilitada.');
}
const child = spawn(process.execPath, ['--preserve-symlinks', '--preserve-symlinks-main', '--test', path.join(root, 'server/test/postgres.test.mjs')], { cwd: root, stdio: 'inherit', windowsHide: true });
child.on('exit', (code) => { process.exitCode = code ?? 1; }); child.on('error', () => { process.exitCode = 1; });
