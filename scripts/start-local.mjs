import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const envFile = fileURLToPath(new URL('.env', root));
if (existsSync(envFile)) process.loadEnvFile(envFile);
const flag = process.argv.indexOf('--port');
const port = flag >= 0 ? process.argv[flag + 1] : process.env.LOCAL_PORT || '4173';
if (!/^\d+$/.test(port || '') || Number(port) < 1024 || Number(port) > 65535) throw new Error('Elegí un puerto entre 1024 y 65535. Ejemplo: npm run local -- --port 4173');
if (!existsSync(new URL('client/dist/index.html', root))) throw new Error('Primero ejecutá npm run build para compilar la página.');
process.env.PORT = port;
process.env.HOST = '127.0.0.1';
process.env.PUBLIC_URL = `http://localhost:${port}`;
await import('../server/src/index.js');
