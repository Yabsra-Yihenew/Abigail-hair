import crypto from 'node:crypto';

const truthy = value => ['1', 'true', 'yes'].includes(String(value ?? '').toLowerCase());

export function getConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const mode = env.MONGODB_URI ? 'mongo' : production ? 'invalid' : 'memory';
  const secret = env.SESSION_SECRET || (production ? '' : crypto.randomBytes(48).toString('hex'));
  const username = String(env.STAFF_USERNAME || '').trim();
  const staff = Boolean(username && env.STAFF_PASSWORD && String(env.STAFF_PASSWORD).trim());
  return {
    production,
    mode,
    port: Number(env.PORT || 4000),
    mongoUri: env.MONGODB_URI || '',
    secret,
    staff: staff ? { username, password: String(env.STAFF_PASSWORD), name: String(env.STAFF_NAME || 'Staff').trim() } : null,
    autoSeed: env.AUTO_SEED === undefined ? true : truthy(env.AUTO_SEED),
    sampleMaterials: truthy(env.SEED_SAMPLE_MATERIALS),
    cookieSecure: env.COOKIE_SECURE === undefined ? production : truthy(env.COOKIE_SECURE),
    cookieSameSite: env.COOKIE_SAME_SITE || (env.CLIENT_ORIGIN ? 'none' : 'lax'),
    trustProxy: env.TRUST_PROXY === undefined ? (production ? 1 : false) : (env.TRUST_PROXY === 'false' ? false : Number(env.TRUST_PROXY) || env.TRUST_PROXY),
    clientOrigin: env.CLIENT_ORIGIN || '',
    telegramBotToken: String(env.TELEGRAM_BOT_TOKEN || '').trim(),
    telegramAdminChatId: String(env.TELEGRAM_ADMIN_CHAT_ID || '').trim(),
    telegramWebhookSecret: String(env.TELEGRAM_WEBHOOK_SECRET || '').trim(),
    publicAppUrl: String(env.PUBLIC_APP_URL || '').trim(),
    test: env.NODE_ENV === 'test'
  };
}

export function validateConfig(config) {
  if (config.mode === 'invalid') throw new Error('MONGODB_URI is required in production. No in-memory fallback is allowed.');
  if (config.production && (!config.secret || config.secret.length < 32)) throw new Error('SESSION_SECRET must be at least 32 characters in production.');
  if (config.staff && config.production && config.staff.password.length < 12) throw new Error('STAFF_PASSWORD must be at least 12 characters in production.');
  if (!['lax', 'strict', 'none'].includes(config.cookieSameSite)) throw new Error('COOKIE_SAME_SITE must be lax, strict, or none.');
  if (config.cookieSameSite === 'none' && !config.cookieSecure) throw new Error('COOKIE_SECURE=true is required when COOKIE_SAME_SITE=none.');
}
