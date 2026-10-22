// Render injects its final HTTPS URL and listening port at runtime.
// Keep secrets in Render's environment, never in the repository or client build.
if (!process.env.PUBLIC_URL && process.env.RENDER_EXTERNAL_URL) process.env.PUBLIC_URL = process.env.RENDER_EXTERNAL_URL;
if (process.env.RENDER === 'true') {
  const required = ['PUBLIC_URL', 'JWT_SECRET', 'DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'GROQ_API_KEY'];
  const missing = required.filter((name) => !process.env[name]?.trim());
  if (missing.length) throw new Error('Falta configurar en Render: ' + missing.join(', ') + '.');
  if (process.env.NODE_ENV !== 'production') throw new Error('Render debe ejecutar Mostrador con NODE_ENV=production.');
  if (process.env.BETA_REGISTRATION_OPEN !== 'true' && !process.env.BETA_ALLOWED_EMAILS?.trim()) throw new Error('Agregá el correo de acceso inicial en BETA_ALLOWED_EMAILS.');
}
await import('../server/src/index.js');
