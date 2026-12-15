import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import mongoose from 'mongoose';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { authenticate, publicUser, requireStaff } from './auth.js';
import { ApiError, validateGuide, validateMaterial, validatePackage, validateProduct } from './validation.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const publicProduct = p => {
  const { minimumStock, stockUnit, stock, ...product } = p;
  return { ...product, available: stock == null ? null : Number(stock) > 0 };
};
const guide = p => ({ itemId: p.id, productId: p.id, id: p.id, code: p.code, name: p.name, category: p.category, description: p.shortDescription || p.description || '', shortDescription: p.shortDescription || p.description || '', guideTitle: p.guideTitle || 'How to use', instructions: p.instructions || '', guideSteps: Array.isArray(p.guideSteps) ? p.guideSteps : [], guideNote: p.guideNote || '', youtubeUrl: p.youtubeUrl || '', guideSource: p.guideSource || '', verifiedNotes: p.verifiedNotes || '', imageUrl: p.imageUrl || '' });

export function createApp({ store, config, sessionStore }) {
  const app = express();
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' }, frameguard: false }));
  app.use(express.json({ limit: '128kb' }));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/.netlify/functions/api')) res.setHeader('Cache-Control', 'no-store');
    if (config.clientOrigin && req.get('origin') === config.clientOrigin) {
      res.setHeader('Access-Control-Allow-Origin', config.clientOrigin); res.setHeader('Access-Control-Allow-Credentials', 'true'); res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type'); res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      if (req.method === 'OPTIONS') return res.sendStatus(204);
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('origin')) {
      const origin = req.get('origin');
      const host = req.get('x-forwarded-host') || req.get('host');
      const forwarded = req.get('x-forwarded-proto') || req.protocol;
      const allowed = [config.clientOrigin, `http://${host}`, `https://${host}`, `${forwarded}://${host}`].filter(Boolean);
      if (!allowed.includes(origin)) return res.status(403).json({ error: 'origin_not_allowed', message: 'This request origin is not allowed.' });
    }
    next();
  });
  const sessions = sessionStore || (store.mode === 'mongo' ? MongoStore.create({ client: mongoose.connection.getClient(), collectionName: 'sessions', ttl: 60 * 60 * 8 }) : new session.MemoryStore());
  app.use(session({ name: 'ahf.sid', secret: config.secret, resave: false, saveUninitialized: false, store: sessions, cookie: { httpOnly: true, sameSite: config.cookieSameSite, secure: config.cookieSecure, maxAge: 8 * 60 * 60 * 1000, path: '/' } }));

  const router = express.Router();
  const staff = requireStaff(store);
  const getCatalog = async () => (await store.list('products')).filter(p => p.enabled !== false);
  const staffReady = async () => Boolean(config.secret && (config.staff || (await store.list('users')).length));
  const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, skip: () => config.test, handler: (_req, res) => res.status(429).json({ error: 'too_many_attempts', message: 'Too many sign-in attempts. Try again later.' }) });

  router.get('/health', (_req, res) => res.json({ status: 'ok', database: store.mode }));
  router.get('/config', asyncRoute(async (_req, res) => {
    const ready = await staffReady();
    res.json({ ready, enabled: ready, database: store.mode, demo: store.mode === 'memory', checkoutEnabled: false, paymentsEnabled: false, telegramEnabled: true });
  }));
  router.get(['/catalog', '/products'], asyncRoute(async (_req, res) => res.json({ items: (await getCatalog()).map(publicProduct) })));
  router.get('/packages', asyncRoute(async (_req, res) => res.json({ items: (await store.list('packages')).filter(p => p.enabled !== false) })));
  router.get('/auth/me', asyncRoute(async (req, res) => {
    if (!req.session.userId) throw new ApiError(401, 'unauthorized', 'Sign in to continue.');
    const user = await store.get('users', req.session.userId);
    if (!user) throw new ApiError(401, 'unauthorized', 'Sign in to continue.');
    res.json({ user: publicUser(user) });
  }));
  router.post('/auth/login', loginLimit, asyncRoute(async (req, res) => {
    if (!(await staffReady())) throw new ApiError(503, 'setup_required', 'Secure staff access is not configured yet.');
    const username = String(req.body?.username || req.body?.email || '').trim();
    const password = String(req.body?.password || '');
    if (!username || username.length > 100 || !password || password.length > 1024) throw new ApiError(400, 'invalid_credentials', 'Enter a username and password.');
    const user = await authenticate(store, username, password);
    await new Promise((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
    req.session.userId = user.id;
    res.json({ user });
  }));
  router.post('/auth/logout', (req, res, next) => req.session.destroy(error => {
    if (error) return next(error);
    res.clearCookie('ahf.sid', { path: '/', httpOnly: true, sameSite: config.cookieSameSite, secure: config.cookieSecure });
    res.json({ ok: true });
  }));

  router.get('/inventory', staff, asyncRoute(async (_req, res) => res.json({ items: await store.list('products') })));
  const saveProduct = async (data, existing = {}) => {
    if (data?.id && !existing.id) throw new ApiError(404, 'product_not_found', 'Product not found.');
    const validated = validateProduct(data, existing);
    const duplicate = await store.find('products', 'code', validated.code);
    if (duplicate && duplicate.id !== existing.id) throw new ApiError(409, 'duplicate_product_code', 'A product with this code already exists.');
    return store.put('products', { ...validated, ...(existing.id ? { id: existing.id } : {}) });
  };
  router.post('/inventory', staff, asyncRoute(async (req, res) => res.status(201).json({ item: await saveProduct(req.body) })));
  router.patch('/inventory', staff, asyncRoute(async (req, res) => {
    if (!Array.isArray(req.body?.items) || !req.body.items.length || req.body.items.length > 100) throw new ApiError(400, 'items_array_required', 'Provide between 1 and 100 products.');
    const result = [];
    for (const data of req.body.items) {
      const existing = data?.id ? await store.get('products', data.id) : {};
      result.push(await saveProduct(data, existing || {}));
    }
    res.json({ items: result });
  }));
  router.patch('/inventory/:id', staff, asyncRoute(async (req, res) => {
    const existing = await store.get('products', req.params.id);
    if (!existing) throw new ApiError(404, 'product_not_found', 'Product not found.');
    res.json({ item: await saveProduct({ ...req.body, id: req.params.id }, existing) });
  }));
  router.delete('/inventory/:id', staff, asyncRoute(async (req, res) => {
    if (!(await store.remove('products', req.params.id))) throw new ApiError(404, 'product_not_found', 'Product not found.');
    res.json({ ok: true });
  }));

  router.get('/materials', staff, asyncRoute(async (_req, res) => res.json({ items: await store.list('materials') })));
  router.post('/materials', staff, asyncRoute(async (req, res) => res.status(201).json({ item: await store.put('materials', validateMaterial(req.body)) })));
  router.put('/materials/:id', staff, asyncRoute(async (req, res) => {
    const existing = await store.get('materials', req.params.id);
    if (!existing) throw new ApiError(404, 'material_not_found', 'Material not found.');
    res.json({ item: await store.put('materials', validateMaterial(req.body, existing)) });
  }));
  router.patch('/materials/:id', staff, asyncRoute(async (req, res) => {
    const existing = await store.get('materials', req.params.id);
    if (!existing) throw new ApiError(404, 'material_not_found', 'Material not found.');
    res.json({ item: await store.put('materials', validateMaterial(req.body, existing)) });
  }));
  router.delete('/materials/:id', staff, asyncRoute(async (req, res) => {
    if (!(await store.remove('materials', req.params.id))) throw new ApiError(404, 'material_not_found', 'Material not found.');
    res.json({ ok: true });
  }));

  router.get('/guides', staff, asyncRoute(async (_req, res) => res.json({ items: (await store.list('products')).map(guide) })));
  router.patch('/guides/:id', staff, asyncRoute(async (req, res) => {
    const existing = await store.get('products', req.params.id);
    if (!existing) throw new ApiError(404, 'product_not_found', 'Product not found.');
    const product = await store.put('products', validateGuide(req.body, existing));
    res.json({ item: guide(product) });
  }));

  router.get('/staff/packages', staff, asyncRoute(async (_req, res) => res.json({ items: await store.list('packages') })));
  const savePackage = async (data, existing = {}) => {
    const pkg = validatePackage(data, existing);
    const codes = new Set((await store.list('products')).map(p => p.code));
    if (pkg.items.some(item => !codes.has(item.code))) throw new ApiError(400, 'invalid_package_item', 'Every included product must exist in the catalog.');
    return store.put('packages', pkg);
  };
  router.post('/packages', staff, asyncRoute(async (req, res) => res.status(201).json({ item: await savePackage(req.body) })));
  router.put('/packages/:id', staff, asyncRoute(async (req, res) => {
    const existing = await store.get('packages', req.params.id);
    if (!existing) throw new ApiError(404, 'package_not_found', 'Package not found.');
    res.json({ item: await savePackage(req.body, existing) });
  }));
  router.delete('/packages/:id', staff, asyncRoute(async (req, res) => {
    if (!(await store.remove('packages', req.params.id))) throw new ApiError(404, 'package_not_found', 'Package not found.');
    res.json({ ok: true });
  }));

  router.use((_req, res) => res.status(404).json({ error: 'not_found', message: 'This API route does not exist.' }));
  app.use('/api', router);
  app.use('/.netlify/functions/api', router);
  app.get('/products.json', asyncRoute(async (_req, res) => res.json((await getCatalog()).map(publicProduct))));
  app.use(express.static(path.join(root, 'client', 'dist'), { index: false }));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/.netlify/')) return res.status(404).json({ error: 'not_found', message: 'This API route does not exist.' });
    res.sendFile(path.join(root, 'client', 'dist', 'index.html'), error => {
      if (error && !res.headersSent) res.status(404).send('Build the React client with npm run build, or use npm run dev.');
    });
  });
  app.use((error, _req, res, _next) => {
    if (error?.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid_json', message: 'Send valid JSON.' });
    if (error?.code === 11000) return res.status(409).json({ error: 'duplicate', message: 'This record already exists.' });
    if (error instanceof ApiError) return res.status(error.status).json({ error: error.code, message: error.message });
    console.error(error);
    res.status(500).json({ error: 'internal_error', message: 'Something went wrong. Please try again.' });
  });
  return app;
}
