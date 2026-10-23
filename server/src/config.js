import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import crypto from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');

const env = process.env;
const dataDir = path.resolve(env.DATA_DIR || path.join(ROOT, 'data'));
const publicUrl = (env.PUBLIC_URL || `http://localhost:${env.PORT || 4000}`).replace(/\/$/, '');
const authProvider = env.AUTH_PROVIDER || 'supabase';
if (!['supabase', 'local'].includes(authProvider)) throw new Error('AUTH_PROVIDER debe ser supabase o local.');
if (env.NODE_ENV === 'production' && (authProvider !== 'supabase' || new URL(publicUrl).protocol !== 'https:')) throw new Error('En producción usá autenticación Supabase y PUBLIC_URL con HTTPS.');
if (env.NODE_ENV === 'production' && env.DATABASE_SSL === 'false') throw new Error('En producción PostgreSQL debe usar TLS verificado.');

function signingSecret() {
  const supplied = env.JWT_SECRET || '';
  if (supplied.length >= 32 && !/^(dev-secret|cambiame|change[-_]?me)/i.test(supplied)) return supplied;
  if (env.NODE_ENV === 'production') throw new Error('Configurá JWT_SECRET con un valor propio de al menos 32 caracteres antes de iniciar en producción.');
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const file = path.join(dataDir, '.jwt-secret');
  try { fs.writeFileSync(file, crypto.randomBytes(48).toString('base64url'), { flag: 'wx', mode: 0o600 }); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  const saved = fs.readFileSync(file, 'utf8').trim();
  if (saved.length < 32) throw new Error('El secreto local de sesiones está dañado o vacío. Restaurá una copia válida antes de iniciar; no se sobrescribió el archivo.');
  return saved;
}

function detectProvider() {
  if (env.LLM_PROVIDER) return env.LLM_PROVIDER;
  if (env.GROQ_API_KEY) return 'groq';
  if (env.OLLAMA_API_KEY) return 'ollama';
  if (env.GEMINI_API_KEY) return 'gemini';
  if (env.OPENAI_API_KEY) return 'openai';
  return 'mock';
}

export const config = {
  port: Number(env.PORT || 4000),
  host: env.HOST || '0.0.0.0',
  trustProxy: /^\d+$/.test(env.TRUST_PROXY || '') ? Number(env.TRUST_PROXY) : false,
  jwtSecret: signingSecret(),
  publicUrl,
  auth: {
    provider: authProvider,
    emailEnabled: env.AUTH_EMAIL_ENABLED !== 'false',
    supabaseUrl: (env.SUPABASE_URL || '').replace(/\/$/, ''),
    publishableKey: env.SUPABASE_PUBLISHABLE_KEY?.trim() || '',
    secureCookies: new URL(publicUrl).protocol === 'https:',
    allowedOrigins: [...new Set([new URL(publicUrl).origin, ...(env.AUTH_ALLOWED_ORIGINS || (env.NODE_ENV === 'production' ? '' : 'http://localhost:5173')).split(',').map((v) => v.trim()).filter(Boolean)])],
  },
  dataDir,
  database: { url: env.DATABASE_URL?.trim() || '', ssl: env.DATABASE_SSL !== 'false', caFile: env.DATABASE_CA_FILE?.trim() ? path.resolve(ROOT, '..', env.DATABASE_CA_FILE.trim()) : '' },
  beta: { open: env.BETA_REGISTRATION_OPEN === 'true' || (env.NODE_ENV !== 'production' && env.BETA_REGISTRATION_OPEN !== 'false'),
    allowedEmails: (env.BETA_ALLOWED_EMAILS || '').split(',').map((v) => v.trim().toLowerCase()).filter(Boolean), maxAccounts: Number(env.BETA_MAX_ACCOUNTS || (env.NODE_ENV === 'test' ? 100 : 10)) },
  aiEnabled: env.AI_ENABLED !== 'false',
  aiLimits: { totalRequests: Number(env.AI_MAX_REQUESTS_TOTAL ?? 1000), dailyRequests: Number(env.AI_MAX_REQUESTS_PER_DAY || 300), concurrent: Number(env.AI_MAX_CONCURRENT || 3), perAccount: Number(env.AI_MAX_CONCURRENT_PER_ACCOUNT || 2) },
  clientDist: path.resolve(ROOT, '..', 'client', 'dist'),
  maxBotsPerUser: Number(env.MAX_BOTS_PER_USER || 10),
  trialResponses: Number(env.TRIAL_RESPONSES ?? 100),
  contact: { email: env.SUPPORT_EMAIL?.trim() || '', website: env.SUPPORT_WEBSITE?.trim() || '' },
  supportAdminIds: (env.SUPPORT_ADMIN_USER_IDS || '').split(',').map((id) => id.trim()).filter(Boolean),
  legal: {
    operatorName: env.LEGAL_OPERATOR_NAME?.trim() || '',
    address: env.LEGAL_OPERATOR_ADDRESS?.trim() || '',
    taxId: env.LEGAL_OPERATOR_TAX_ID?.trim() || '',
    email: env.LEGAL_CONTACT_EMAIL?.trim() || env.SUPPORT_EMAIL?.trim() || '',
    hostRegion: env.LEGAL_HOST_REGION?.trim() || '',
    approved: env.LEGAL_PUBLICATION_APPROVED === 'true',
  },
  llm: {
    provider: detectProvider(),
    groq: { key: env.GROQ_API_KEY?.trim(), base: (env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/$/, ''), model: env.GROQ_MODEL || 'openai/gpt-oss-20b' },
    ollama: { host: (env.OLLAMA_HOST || 'https://ollama.com').replace(/\/$/, ''), key: env.OLLAMA_API_KEY, model: env.OLLAMA_MODEL || 'gpt-oss:20b' },
    gemini: { key: env.GEMINI_API_KEY, model: env.GEMINI_MODEL || 'gemini-2.5-flash' },
    openai: { key: env.OPENAI_API_KEY, base: (env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''), model: env.OPENAI_MODEL || 'gpt-4o-mini' },
  },
};
