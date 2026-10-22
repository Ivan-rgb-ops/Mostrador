import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
const { generate, providerStatus } = await import('../server/src/llm.js');
const status = providerStatus();
console.log(`Proveedor: ${status.provider}. Modelo: ${status.model || 'ninguno'}.`);
if (!status.generative) {
  console.error('Falta configurar una API key real en .env. No se enviaron consultas.');
  process.exitCode = 1;
} else {
  try {
    const reply = await generate({ system: 'Respondé en español y usá solo la información de referencia.', messages: [{ role: 'user', content: 'Información de referencia: la tienda abre de lunes a viernes de 9 a 18. ¿Cuál es el horario de la tienda?' }], temperature: 0.4, context: [] });
    console.log('Conexión real verificada. Respuesta del modelo:');
    console.log(reply);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
const { closeDatabase } = await import('../server/src/db.js');
await closeDatabase();
