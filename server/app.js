import crypto from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import mongoose from 'mongoose';
import multer from 'multer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { authenticate, publicUser, requireStaff } from './auth.js';
import { notifyPaymentProof } from './notifications.js';
import { adminOrder, hashOrderToken, hasOrderToken, MAX_PAYMENT_PROOF_BYTES, newOrderToken, parsePositiveAmount, paymentProofType, validatePaymentMethod, publicOrder, snapshotOrderItems, validateOrderRequest, validatePaymentProof } from './orders.js';
import { ApiError, validateGuide, validateMaterial, validatePackage, validateProduct } from './validation.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const publicProduct = p => {
  const { minimumStock, stockUnit, stock, ...product } = p;
  return { ...product, available: stock == null ? null : Number(stock) > 0 };
};
const guide = p => ({ itemId: p.id, productId: p.id, id: p.id, code: p.code, name: p.name, category: p.category, description: p.shortDescription || p.description || '', shortDescription: p.shortDescription || p.description || '', guideTitle: p.guideTitle || 'How to use', instructions: p.instructions || '', guideSteps: Array.isArray(p.guideSteps) ? p.guideSteps : [], guideNote: p.guideNote || '', youtubeUrl: p.youtubeUrl || '', guideSource: p.guideSource || '', verifiedNotes: p.verifiedNotes || '', imageUrl: p.imageUrl || '' });
const proofUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PAYMENT_PROOF_BYTES, files: 1, fields: 2, parts: 3, fieldNameSize: 80, fieldSize: 64 },
  fileFilter: (_req, file, done) => paymentProofType(file.mimetype) ? done(null, true) : done(new ApiError(400, 'invalid_payment_proof', 'Upload a JPG, PNG, WebP image, or PDF receipt.'))
});
const own = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);
const timestamp = () => new Date().toISOString();

export function createApp({ store, config, sessionStore, notifyAdmin } = {}) {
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
  const catalogOrder = new Map(['AHF-KIDS-OIL', 'AHF-HAIR-OIL', 'AHF-OIL', 'AHF-CLEANSER', 'AHF-MASK', 'AHF-CREAM', 'AHF-ANTI-DANDRUFF'].map((code, index) => [code, index]));
  const getCatalog = async () => (await store.list('products')).filter(p => p.enabled !== false).sort((a, b) => (catalogOrder.get(a.code) ?? 1000) - (catalogOrder.get(b.code) ?? 1000) || a.name.localeCompare(b.name));
  const staffReady = async () => Boolean(config.secret && (config.staff || (await store.list('users')).length));
  const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, skip: () => config.test, handler: (_req, res) => res.status(429).json({ error: 'too_many_attempts', message: 'Too many sign-in attempts. Try again later.' }) });
  const orderCreateLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false, skip: () => config.test, handler: (_req, res) => res.status(429).json({ error: 'too_many_orders', message: 'Too many order requests. Try again later.' }) });
  const paymentUploadLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 6, standardHeaders: 'draft-7', legacyHeaders: false, skip: () => config.test, handler: (_req, res) => res.status(429).json({ error: 'too_many_payment_uploads', message: 'Too many payment uploads. Try again later.' }) });
  const sendPaymentNotice = notifyAdmin || ((order, payment) => notifyPaymentProof(config, { order, payment }));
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
