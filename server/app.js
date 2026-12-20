import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import mongoose from 'mongoose';
import multer from 'multer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { authenticate, publicUser, requireOwner, requireStaff } from './auth.js';
import { notifyPaymentProof, testTelegramBot } from './notifications.js';
import { applyTelegramBotSettings, CUSTOMER_BOT_COMMANDS, getTelegramBotSettings, handleTelegramWebhook, telegramWebhookSecret, telegramWebhookUrl, TELEGRAM_BOT_SETTINGS_ID, validateTelegramBotSettings } from './telegram.js';
import { adminOrder, hashOrderToken, hasOrderToken, MAX_PAYMENT_PROOF_BYTES, newOrderToken, parsePositiveAmount, paymentProofType, validatePaymentMethod, publicOrder, snapshotOrderItems, validateOrderRequest, validatePaymentProof } from './orders.js';
import { ApiError, validateChannelPost, validateGuide, validateMaterial, validatePackage, validateProduct, validateStaffAccount, validateStaffProfile } from './validation.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const publicProduct = p => {
  const { minimumStock, stockUnit, stock, ...product } = p;
  return { ...product, available: stock == null ? null : Number(stock) > 0 };
};
const guide = p => ({ itemId: p.id, productId: p.id, id: p.id, code: p.code, name: p.name, category: p.category, description: p.shortDescription || p.description || '', shortDescription: p.shortDescription || p.description || '', guideTitle: p.guideTitle || 'How to use', instructions: p.instructions || '', guideSteps: Array.isArray(p.guideSteps) ? p.guideSteps : [], guideNote: p.guideNote || '', youtubeUrl: p.youtubeUrl || '', guideSource: p.guideSource || '', guideSources: Array.isArray(p.guideSources) ? p.guideSources : [], verifiedNotes: p.verifiedNotes || '', imageUrl: p.imageUrl || '' });
const proofUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PAYMENT_PROOF_BYTES, files: 1, fields: 2, parts: 3, fieldNameSize: 80, fieldSize: 64 },
  fileFilter: (_req, file, done) => paymentProofType(file.mimetype) ? done(null, true) : done(new ApiError(400, 'invalid_payment_proof', 'Upload a JPG, PNG, WebP image, or PDF receipt.'))
});
const own = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);
const timestamp = () => new Date().toISOString();

export function createApp({ store, config, sessionStore, notifyAdmin, telegramTester = testTelegramBot, telegramSettingsApplier = applyTelegramBotSettings, telegramWebhookHandler = handleTelegramWebhook } = {}) {
  const app = express();
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' }, frameguard: false }));
  app.use(express.json({ limit: '128kb' }));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/.netlify/functions/api')) res.setHeader('Cache-Control', 'no-store');
    if (config.clientOrigin && req.get('origin') === config.clientOrigin) {
      res.setHeader('Access-Control-Allow-Origin', config.clientOrigin); res.setHeader('Access-Control-Allow-Credentials', 'true'); res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,X-Order-Token'); res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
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
  const owner = requireOwner(store);
  const catalogOrder = new Map(['AHF-KIDS-OIL', 'AHF-HAIR-OIL', 'AHF-OIL', 'AHF-CLEANSER', 'AHF-MASK', 'AHF-CREAM', 'AHF-ANTI-DANDRUFF'].map((code, index) => [code, index]));
  const getCatalog = async () => (await store.list('products')).filter(p => p.enabled !== false).sort((a, b) => (catalogOrder.get(a.code) ?? 1000) - (catalogOrder.get(b.code) ?? 1000) || a.name.localeCompare(b.name));
  const staffReady = async () => Boolean(config.secret && (config.staff || (await store.list('users')).some(user => user.enabled !== false)));
  const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, skip: () => config.test, handler: (_req, res) => res.status(429).json({ error: 'too_many_attempts', message: 'Too many sign-in attempts. Try again later.' }) });
  const orderCreateLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false, skip: () => config.test, handler: (_req, res) => res.status(429).json({ error: 'too_many_orders', message: 'Too many order requests. Try again later.' }) });
  const paymentUploadLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 6, standardHeaders: 'draft-7', legacyHeaders: false, skip: () => config.test, handler: (_req, res) => res.status(429).json({ error: 'too_many_payment_uploads', message: 'Too many payment uploads. Try again later.' }) });
  const telegramTestLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 3, standardHeaders: 'draft-7', legacyHeaders: false, skip: () => config.test, handler: (_req, res) => res.status(429).json({ error: 'too_many_telegram_tests', message: 'Too many Telegram checks. Try again later.' }) });
  const telegramApplyLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 3, standardHeaders: 'draft-7', legacyHeaders: false, skip: () => config.test, handler: (_req, res) => res.status(429).json({ error: 'too_many_telegram_applies', message: 'Too many Telegram updates. Try again later.' }) });
  const sendPaymentNotice = notifyAdmin || ((order, payment) => notifyPaymentProof(config, { order, payment }));
  const telegramSettingsResponse = (settings, extra = {}) => ({
    settings,
    commands: CUSTOMER_BOT_COMMANDS,
    botTokenConfigured: Boolean(config.telegramBotToken),
    adminChatConfigured: Boolean(config.telegramAdminChatId),
    notificationsConfigured: Boolean(config.telegramBotToken && config.telegramAdminChatId),
    telegramConfigured: Boolean(config.telegramBotToken),
    webhookReady: Boolean(config.telegramBotToken && telegramWebhookUrl(config) && telegramWebhookSecret(config)),
    ...extra
  });
  const applySavedSettings = async settings => {
    if (!config.telegramBotToken) return { applied: false, reason: 'not_configured' };
    try { return await telegramSettingsApplier(config, settings); }
    catch { return { applied: false, error: 'Telegram could not be updated. Your settings are saved; use Apply to retry.' }; }
  };
  const orderPayments = orderId => store.listBy('payments', 'orderId', orderId);
  const requireCustomerOrder = asyncRoute(async (req, _res, next) => {
    const order = await store.get('orders', req.params.id);
    const token = req.get('x-order-token') || '';
    if (!order || !hasOrderToken(order, token)) throw new ApiError(404, 'order_not_found', 'This order link is invalid or expired.');
    if (order.status !== 'awaiting_payment') throw new ApiError(409, 'payment_not_ready', 'Payment proof can be uploaded after the shop confirms your order.');
    req.customerOrder = order;
    next();
  });

  router.get('/health', (_req, res) => res.json({ status: 'ok', database: store.mode }));
  router.get('/config', asyncRoute(async (_req, res) => {
    const ready = await staffReady();
    res.json({ ready, enabled: ready, database: store.mode, demo: store.mode === 'memory', checkoutEnabled: true, paymentsEnabled: true, telegramEnabled: true, telegramNotificationsConfigured: Boolean(config.telegramBotToken && config.telegramAdminChatId) });
  }));
  router.get(['/catalog', '/products'], asyncRoute(async (_req, res) => res.json({ items: (await getCatalog()).map(publicProduct) })));
  router.get('/packages', asyncRoute(async (_req, res) => res.json({ items: (await store.list('packages')).filter(p => p.enabled !== false) })));
  router.get('/auth/me', asyncRoute(async (req, res) => {
    if (!req.session.userId) throw new ApiError(401, 'unauthorized', 'Sign in to continue.');
    const user = await store.get('users', req.session.userId);
    if (!user || user.enabled === false || Number(req.session.credentialVersion || 0) !== Number(user.credentialVersion || 0)) throw new ApiError(401, 'unauthorized', 'Sign in to continue.');
    res.json({ user: publicUser(user) });
  }));
  router.put('/auth/profile', staff, asyncRoute(async (req, res) => {
    const profile = validateStaffProfile(req.body);
    const user = await store.get('users', req.session.userId);
    if (!user || user.enabled === false || Number(req.session.credentialVersion || 0) !== Number(user.credentialVersion || 0)) throw new ApiError(401, 'unauthorized', 'Sign in to continue.');
    if (profile.currentPassword && !(await bcrypt.compare(profile.currentPassword, user.passwordHash))) throw new ApiError(400, 'incorrect_current_password', 'Your current password is incorrect.');
    if (profile.username) {
      const duplicate = await store.find('users', 'username', profile.username);
      if (duplicate && duplicate.id !== user.id) throw new ApiError(409, 'duplicate_username', 'That username is already in use.');
    }
    const updated = { ...user, ...(profile.name ? { name: profile.name } : {}), ...(profile.username ? { username: profile.username } : {}), updatedAt: timestamp() };
    if (profile.newPassword) {
      updated.passwordHash = await bcrypt.hash(profile.newPassword, 12);
      updated.credentialVersion = Number(user.credentialVersion || 0) + 1;
    }
    const saved = await store.put('users', updated);
    if (profile.newPassword) req.session.credentialVersion = Number(saved.credentialVersion || 0);
    res.json({ user: publicUser(saved) });
  }));
  router.post('/auth/login', loginLimit, asyncRoute(async (req, res) => {
    if (!(await staffReady())) throw new ApiError(503, 'setup_required', 'Secure staff access is not configured yet.');
    const username = String(req.body?.username || req.body?.email || '').trim();
    const password = String(req.body?.password || '');
    if (!username || username.length > 100 || !password || password.length > 1024) throw new ApiError(400, 'invalid_credentials', 'Enter a username and password.');
    const user = await authenticate(store, username, password);
    const account = await store.get('users', user.id);
    await new Promise((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
    req.session.userId = user.id;
    req.session.credentialVersion = Number(account?.credentialVersion || 0);
    res.json({ user });
  }));
  router.post('/auth/logout', (req, res, next) => req.session.destroy(error => {
    if (error) return next(error);
    res.clearCookie('ahf.sid', { path: '/', httpOnly: true, sameSite: config.cookieSameSite, secure: config.cookieSecure });
    res.json({ ok: true });
  }));

  router.get('/staff/users', owner, asyncRoute(async (_req, res) => {
    const users = (await store.list('users')).sort((a, b) => String(a.name || a.username).localeCompare(String(b.name || b.username)));
    res.json({ items: users.map(publicUser) });
  }));
  router.post('/staff/users', owner, asyncRoute(async (req, res) => {
    const account = validateStaffAccount(req.body);
    if (await store.find('users', 'username', account.username)) throw new ApiError(409, 'duplicate_username', 'That username is already in use.');
    const saved = await store.put('users', { username: account.username, name: account.name, role: 'staff', enabled: account.enabled, passwordHash: await bcrypt.hash(account.password, 12) });
    res.status(201).json({ user: publicUser(saved) });
  }));
  router.patch('/staff/users/:id', owner, asyncRoute(async (req, res) => {
    const existing = await store.get('users', req.params.id);
    if (!existing) throw new ApiError(404, 'staff_user_not_found', 'Staff account not found.');
    if (existing.role === 'owner') throw new ApiError(403, 'protected_owner', 'Owner accounts cannot be changed from staff management.');
    const account = validateStaffAccount(req.body, existing);
    if (account.username) {
      const duplicate = await store.find('users', 'username', account.username);
      if (duplicate && duplicate.id !== existing.id) throw new ApiError(409, 'duplicate_username', 'That username is already in use.');
    }
    const accessChanged = account.enabled !== undefined && account.enabled !== (existing.enabled !== false);
    const updated = {
      ...existing, ...account,
      ...(account.password ? { passwordHash: await bcrypt.hash(account.password, 12) } : {}),
      ...(account.password || accessChanged ? { credentialVersion: Number(existing.credentialVersion || 0) + 1 } : {}),
      updatedAt: timestamp()
    };
    delete updated.password;
    const saved = await store.put('users', updated);
    res.json({ user: publicUser(saved) });
  }));
  router.delete('/staff/users/:id', owner, asyncRoute(async (req, res) => {
    const existing = await store.get('users', req.params.id);
    if (!existing) throw new ApiError(404, 'staff_user_not_found', 'Staff account not found.');
    if (existing.role === 'owner' || existing.id === req.staff.id) throw new ApiError(403, 'protected_owner', 'Owner accounts cannot be removed from staff management.');
    await store.remove('users', existing.id);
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

  router.post('/telegram/webhook', asyncRoute(async (req, res) => {
    const expectedSecret = telegramWebhookSecret(config);
    if (!expectedSecret || !config.telegramBotToken) throw new ApiError(503, 'telegram_webhook_not_configured', 'Configure the Telegram bot and webhook secret before receiving customer messages.');
    const providedSecret = String(req.get('x-telegram-bot-api-secret-token') || '');
    const expected = Buffer.from(expectedSecret);
    const provided = Buffer.from(providedSecret);
    if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) throw new ApiError(401, 'invalid_webhook_secret', 'The Telegram webhook secret is invalid.');
    await telegramWebhookHandler({ config, store, update: req.body });
    res.json({ ok: true });
  }));

  router.get('/staff/telegram/settings', owner, asyncRoute(async (_req, res) => {
    res.json(telegramSettingsResponse(await getTelegramBotSettings(store)));
  }));
  router.put('/staff/telegram/settings', owner, asyncRoute(async (req, res) => {
    const input = req.body?.settings && typeof req.body.settings === 'object' && !Array.isArray(req.body.settings) ? req.body.settings : req.body;
    const settings = validateTelegramBotSettings(input, await getTelegramBotSettings(store));
    const saved = await store.put('meta', { id: TELEGRAM_BOT_SETTINGS_ID, value: { ...settings, updatedAt: timestamp(), updatedBy: req.staff.name || req.staff.username } });
    const application = await applySavedSettings(saved.value);
    res.json(telegramSettingsResponse(saved.value, { applied: application?.applied === true, application }));
  }));
  router.post('/staff/telegram/apply', owner, telegramApplyLimit, asyncRoute(async (_req, res) => {
    if (!config.telegramBotToken) throw new ApiError(503, 'telegram_not_configured', 'Set TELEGRAM_BOT_TOKEN on the API server before applying bot settings.');
    const settings = await getTelegramBotSettings(store);
    try {
      const application = await telegramSettingsApplier(config, settings);
      if (!application?.applied) throw new Error('Telegram did not confirm the update.');
      res.json(telegramSettingsResponse(settings, { ok: true, applied: true, application }));
    } catch {
      throw new ApiError(502, 'telegram_apply_failed', 'Telegram did not accept the saved settings. Check the bot connection and try again.');
    }
  }));
  router.get('/staff/telegram/commands', owner, (_req, res) => res.json({ items: CUSTOMER_BOT_COMMANDS }));

  router.get('/staff/telegram/status', owner, (_req, res) => {
    const botTokenConfigured = Boolean(config.telegramBotToken);
    const adminChatConfigured = Boolean(config.telegramAdminChatId);
    res.json({ botTokenConfigured, adminChatConfigured, notificationsConfigured: botTokenConfigured && adminChatConfigured });
  });
  router.post('/staff/telegram/test', owner, telegramTestLimit, asyncRoute(async (_req, res) => {
    if (!config.telegramBotToken || !config.telegramAdminChatId) throw new ApiError(503, 'telegram_not_configured', 'Set TELEGRAM_BOT_TOKEN and TELEGRAM_ADMIN_CHAT_ID on the API server first.');
    try {
      const result = await telegramTester(config);
      res.json({ ok: true, testedAt: timestamp(), botUsername: String(result?.botUsername || '').slice(0, 64) });
    } catch {
      throw new ApiError(502, 'telegram_test_failed', 'Telegram did not accept the test message. Check the server bot token, admin chat ID, and network access.');
    }
  }));

  router.get('/staff/channel-posts', owner, asyncRoute(async (_req, res) => {
    const items = (await store.list('posts')).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    res.json({ items });
  }));
  router.post('/staff/channel-posts', owner, asyncRoute(async (req, res) => {
    const post = validateChannelPost(req.body);
    const saved = await store.put('posts', { ...post, createdBy: req.staff.name || req.staff.username, createdAt: timestamp(), updatedAt: timestamp() });
    res.status(201).json({ item: saved });
  }));
  router.patch('/staff/channel-posts/:id', owner, asyncRoute(async (req, res) => {
    const existing = await store.get('posts', req.params.id);
    if (!existing) throw new ApiError(404, 'channel_post_not_found', 'Post draft not found.');
    const post = validateChannelPost(req.body, existing);
    const saved = await store.put('posts', { ...existing, ...post, updatedAt: timestamp() });
    res.json({ item: saved });
  }));
  router.delete('/staff/channel-posts/:id', owner, asyncRoute(async (req, res) => {
    if (!(await store.remove('posts', req.params.id))) throw new ApiError(404, 'channel_post_not_found', 'Post draft not found.');
    res.json({ ok: true });
  }));

  router.post('/orders', orderCreateLimit, asyncRoute(async (req, res) => {
    const details = validateOrderRequest(req.body);
    const items = await snapshotOrderItems(details.items, store);
    const accessToken = newOrderToken();
    const now = timestamp();
    const order = await store.put('orders', {
      id: crypto.randomUUID(), accessTokenHash: hashOrderToken(accessToken), customer: details.customer, items,
      totalETB: null, paymentInstructions: '', status: 'pending_review', adminNote: '', createdAt: now, updatedAt: now
    });
    res.status(201).json({ order: publicOrder(order), accessToken });
  }));

  router.get('/orders', staff, asyncRoute(async (_req, res) => {
    const allOrders = (await store.list('orders'))
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    const allPayments = await store.list('payments');
    const pendingPayments = allPayments.filter(payment => payment.status === 'submitted');
    const pendingOrderIds = new Set(pendingPayments.map(payment => payment.orderId));
    const orders = allOrders.filter((order, index) => index < 200 || pendingOrderIds.has(order.id));
    const items = await Promise.all(orders.map(async order => adminOrder(order, await orderPayments(order.id))));
    res.json({ items, counts: { pendingPaymentProofs: pendingPayments.length, totalOrders: allOrders.length } });
  }));

  router.get('/orders/:id', asyncRoute(async (req, res) => {
    const order = await store.get('orders', req.params.id);
    const token = req.get('x-order-token') || '';
    if (!order || !hasOrderToken(order, token)) throw new ApiError(404, 'order_not_found', 'This order link is invalid or expired.');
    res.json({ order: publicOrder(order, await orderPayments(order.id)) });
  }));

  router.patch('/orders/:id', staff, asyncRoute(async (req, res) => {
    const existing = await store.get('orders', req.params.id);
    if (!existing) throw new ApiError(404, 'order_not_found', 'Order not found.');
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw new ApiError(400, 'invalid_order_update', 'Provide valid order updates.');
    const hasPaymentDetails = own(req.body, 'totalETB') || own(req.body, 'paymentInstructions');
    const hasAdminNote = own(req.body, 'adminNote');
    const hasStatus = own(req.body, 'status');
    if (!hasPaymentDetails && !hasAdminNote && !hasStatus) throw new ApiError(400, 'empty_order_update', 'Provide an order field to update.');
    const order = { ...existing, updatedAt: timestamp() };
    if (own(req.body, 'totalETB')) order.totalETB = parsePositiveAmount(req.body.totalETB);
    if (own(req.body, 'paymentInstructions')) {
      if (typeof req.body.paymentInstructions !== 'string' || req.body.paymentInstructions.trim().length > 4000) throw new ApiError(400, 'invalid_payment_instructions', 'Payment instructions must be 1 to 4000 characters.');
      order.paymentInstructions = req.body.paymentInstructions.trim();
    }
    if (hasAdminNote) {
      if (typeof req.body.adminNote !== 'string' || req.body.adminNote.length > 2000) throw new ApiError(400, 'invalid_admin_note', 'Staff notes must be 2000 characters or fewer.');
      order.adminNote = req.body.adminNote.trim();
    }
    if (hasPaymentDetails) {
      if (['payment_submitted', 'paid', 'processing', 'ready', 'completed', 'cancelled'].includes(existing.status)) throw new ApiError(409, 'order_not_editable', 'Payment details cannot be changed while a payment is under review or after fulfillment begins.');
      if (!order.totalETB || !order.paymentInstructions) throw new ApiError(400, 'payment_details_required', 'Set both the confirmed total and payment instructions.');
      order.status = 'awaiting_payment';
    }
    if (hasStatus) {
      const status = String(req.body.status || '');
      if (!['processing', 'ready', 'completed', 'cancelled'].includes(status)) throw new ApiError(400, 'invalid_order_status', 'Choose a valid fulfillment status.');
      if (status === 'cancelled') {
        if (['payment_submitted', 'paid', 'processing', 'ready', 'completed'].includes(existing.status)) throw new ApiError(409, 'order_status_conflict', 'Orders with a payment under review or that are paid cannot be cancelled here.');
      } else {
        const nextStatus = { paid: 'processing', processing: 'ready', ready: 'completed' }[existing.status];
        if (status !== nextStatus) throw new ApiError(409, 'order_status_conflict', 'Fulfillment must advance from paid to processing, ready, then completed.');
      }
      order.status = status;
    }
    const saved = await store.put('orders', order);
    res.json({ order: adminOrder(saved, await orderPayments(saved.id)) });
  }));

  router.post('/orders/:id/payments', paymentUploadLimit, requireCustomerOrder, proofUpload.single('proof'), asyncRoute(async (req, res) => {
    const file = req.file;
    const proofType = validatePaymentProof(file);
    const amountETB = req.body?.amountETB === undefined || req.body.amountETB === '' ? null : parsePositiveAmount(req.body.amountETB);
    const paymentMethod = validatePaymentMethod(req.body?.paymentMethod);
    const id = crypto.randomUUID();
    const originalName = path.basename(String(file.originalname || 'receipt')).replace(/[\\/\r\n"]/g, '').slice(0, 120) || 'receipt';
    const fileId = await store.saveFile({ buffer: file.buffer, filename: `${id}.${proofType.extension}`, metadata: { paymentId: id, orderId: req.customerOrder.id, mimeType: file.mimetype } });
    const now = timestamp();
    const payment = {
      id, orderId: req.customerOrder.id, fileId, mimeType: file.mimetype, originalName, size: file.size,
      amountETB, paymentMethod, status: 'submitted', rejectionReason: '', reviewedAt: null, createdAt: now, updatedAt: now
    };
    const updatedOrder = { ...req.customerOrder, status: 'payment_submitted', updatedAt: now };
    let savedPayment = false;
    try {
      await store.put('payments', payment);
      savedPayment = true;
      await store.put('orders', updatedOrder);
    } catch (error) {
      if (savedPayment) await store.remove('payments', id).catch(() => {});
      await store.deleteFile(fileId).catch(() => {});
      throw error;
    }
    try { await sendPaymentNotice(updatedOrder, payment); }
    catch (error) { console.error('Telegram payment notification failed. Check the bot configuration and network.'); }
    res.status(201).json({ order: publicOrder(updatedOrder, [...await orderPayments(updatedOrder.id)]) });
  }));

  router.get('/orders/:orderId/payments/:paymentId/proof', staff, asyncRoute(async (req, res) => {
    const payment = await store.get('payments', req.params.paymentId);
    if (!payment || payment.orderId !== req.params.orderId) throw new ApiError(404, 'payment_proof_not_found', 'Payment proof not found.');
    const buffer = await store.readFile(payment.fileId);
    if (!buffer) throw new ApiError(404, 'payment_proof_not_found', 'Payment proof not found.');
    const inline = payment.mimeType.startsWith('image/');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${payment.id}.${payment.mimeType === 'application/pdf' ? 'pdf' : payment.mimeType.split('/')[1]}"`);
    res.type(payment.mimeType).send(buffer);
  }));

  router.patch('/payments/:id', staff, asyncRoute(async (req, res) => {
    const payment = await store.get('payments', req.params.id);
    if (!payment) throw new ApiError(404, 'payment_not_found', 'Payment not found.');
    if (payment.status !== 'submitted') throw new ApiError(409, 'payment_already_reviewed', 'This payment has already been reviewed.');
    const order = await store.get('orders', payment.orderId);
    if (!order || order.status !== 'payment_submitted') throw new ApiError(409, 'order_status_conflict', 'The order is no longer awaiting payment review.');
    const status = String(req.body?.status || '');
    if (!['approved', 'rejected'].includes(status)) throw new ApiError(400, 'invalid_payment_status', 'Choose approved or rejected.');
    const now = timestamp();
    const reviewed = { ...payment, status, reviewedAt: now, updatedAt: now };
    const updatedOrder = { ...order, status: status === 'approved' ? 'paid' : 'awaiting_payment', updatedAt: now };
    if (status === 'rejected') {
      const reason = String(req.body?.rejectionReason || '').trim().slice(0, 500);
      if (!reason) throw new ApiError(400, 'rejection_reason_required', 'Add a short reason so the customer knows what to correct.');
      reviewed.rejectionReason = reason;
    } else reviewed.rejectionReason = '';
    await store.put('payments', reviewed);
    const savedOrder = await store.put('orders', updatedOrder);
    res.json({ order: adminOrder(savedOrder, await orderPayments(savedOrder.id)) });
  }));

  router.use((_req, res) => res.status(404).json({ error: 'not_found', message: 'This API route does not exist.' }));
  app.use('/api', router);
  app.use('/.netlify/functions/api', router);
  app.get('/products.json', asyncRoute(async (_req, res) => res.json((await getCatalog()).map(publicProduct))));
  app.use(express.static(path.join(root, 'dist'), { index: false }));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/.netlify/')) return res.status(404).json({ error: 'not_found', message: 'This API route does not exist.' });
    res.sendFile(path.join(root, 'dist', 'index.html'), error => {
      if (error && !res.headersSent) res.status(404).send('Build the React client with npm run build, or use npm run dev.');
    });
  });
  app.use((error, _req, res, _next) => {
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === 'LIMIT_FILE_SIZE';
      return res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? 'payment_proof_too_large' : 'invalid_upload', message: tooLarge ? 'Payment proof must be 5 MB or smaller.' : 'Upload one payment proof, a valid payment method, and an optional amount.' });
    }
    if (error?.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid_json', message: 'Send valid JSON.' });
    if (error?.code === 11000) return res.status(409).json({ error: 'duplicate', message: 'This record already exists.' });
    if (error instanceof ApiError) return res.status(error.status).json({ error: error.code, message: error.message });
    console.error(error);
    res.status(500).json({ error: 'internal_error', message: 'Something went wrong. Please try again.' });
  });
  return app;
}
