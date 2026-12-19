import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { getConfig, validateConfig } from '../server/config.js';
import { createStore } from '../server/store.js';
import { createApp } from '../server/app.js';
import { provisionStaff, seedCatalog } from '../server/seed.js';

let app, store, config, agent, notifications, telegramChecks, failTelegramTest = false;
before(async () => {
  config = getConfig({ NODE_ENV: 'test', STAFF_USERNAME: 'test-staff', STAFF_PASSWORD: 'test-only-password-123', STAFF_NAME: 'Test Staff', SESSION_SECRET: 'a-test-secret-that-is-long-enough-for-sessions', TELEGRAM_BOT_TOKEN: 'unit-test-bot-token', TELEGRAM_ADMIN_CHAT_ID: 'unit-test-admin-chat' });
  validateConfig(config); store = createStore('memory'); await seedCatalog(store); await provisionStaff(store, config.staff); notifications = []; telegramChecks = [];
  app = createApp({ store, config, notifyAdmin: async (order, payment) => notifications.push({ order, payment }), telegramTester: async received => { telegramChecks.push({ token: received.telegramBotToken, chatId: received.telegramAdminChatId }); if (failTelegramTest) throw new Error('test failure'); return { botUsername: 'AbigailHairFoodTestBot' }; } });
  agent = request.agent(app);
});
after(() => {});

test('public catalog and packages include the supplied products without staff-only fields', async () => {
  const health = await request(app).get('/api/health').expect(200);
  assert.deepEqual(health.body, { status: 'ok', database: 'memory' });
  const cfg = await request(app).get('/api/config').expect(200);
  assert.equal(cfg.body.ready, true); assert.equal(cfg.body.telegramEnabled, true); assert.equal(cfg.body.paymentsEnabled, true); assert.equal(cfg.body.telegramNotificationsConfigured, true);
  assert.equal(JSON.stringify(cfg.body).includes(config.telegramBotToken), false); assert.equal(JSON.stringify(cfg.body).includes(config.telegramAdminChatId), false);
  const catalog = await request(app).get('/api/catalog').expect(200);
  assert.equal(catalog.body.items.length, 7); assert.equal(catalog.body.items[0].code, 'AHF-KIDS-OIL');
  const products = Object.fromEntries(catalog.body.items.map(item => [item.code, item]));
  assert.equal(products['AHF-KIDS-OIL'].priceETB, null); assert.equal(products['AHF-HAIR-OIL'].priceETB, null);
  assert.equal(products['AHF-KIDS-OIL'].priceLabel, '1500 — currency not confirmed'); assert.equal(products['AHF-HAIR-OIL'].priceLabel, '1500 — currency not confirmed');
  assert.match(products['AHF-KIDS-OIL'].description, /12-in-1.*2–3 times a week.*4 months–6 years.*all ages/s); assert.match(products['AHF-KIDS-OIL'].guideNote, /Rozmery free/);
  assert.match(products['AHF-HAIR-OIL'].description, /13-in-1.*adults and children over 6 years.*400 ml/s);
  assert.equal(products['AHF-OIL'].name, 'Treatment Oil'); assert.equal(products['AHF-OIL'].priceETB, null); assert.equal(products['AHF-OIL'].priceLabel, '1200 — currency not confirmed'); assert.equal(products['AHF-OIL'].size, '500 ml');
  assert.match(products['AHF-OIL'].description, /Size: 500 ml/);
  assert.match(products['AHF-OIL'].description, /wet hair.*about 3 hours.*exact sequence needs confirmation/s);
  assert.equal(products['AHF-CLEANSER'].size, '700 g'); assert.equal(products['AHF-CLEANSER'].priceETB, null); assert.equal(products['AHF-CLEANSER'].priceLabel, '2200 — currency not confirmed');
  assert.match(products['AHF-CLEANSER'].description, /Sidr.*Moringa.*Rice.*Fenugreek.*45–60 minutes/s);
  assert.equal(products['AHF-MASK'].priceETB, 1200); assert.match(products['AHF-MASK'].description, /300 ml of warm water.*2 hours.*45–90 minutes.*45–60 minutes/s);
  assert.equal(products['AHF-CREAM'].priceETB, 1500); assert.equal(products['AHF-CREAM'].size, '200 ml');
  assert.match(products['AHF-CREAM'].description, /How to use.*Size: 200 ml/s);
  assert.doesNotMatch(products['AHF-CREAM'].description, /200 g|size needs confirmation/i);
  assert.equal(products['AHF-ANTI-DANDRUFF'].priceETB, null); assert.match(products['AHF-ANTI-DANDRUFF'].description, /400 ml.*Onion.*2–3 times per week.*no need to wash it out/s);
  assert.match(products['AHF-OIL'].guideNote, /wet hair.*3 hours/s);
  assert.match(products['AHF-MASK'].guideNote, /45–90 minutes.*45–60 minutes/s);
  assert.match(products['AHF-CREAM'].guideNote, /200 ml/);
  assert.doesNotMatch(products['AHF-CREAM'].guideNote, /200 g|conflict|not confirmed/i);
  assert.equal(catalog.body.items.some(item => item.code === 'AHF-BUTTER'), false);
  assert.equal(products['AHF-OIL'].imageUrl, 'assets/treatment-oil-photo.jpg');
  assert.equal(catalog.body.items[0].minimumStock, undefined); assert.equal(catalog.body.items[0].stock, undefined);
  const packages = await request(app).get('/api/packages').expect(200); assert.equal(packages.body.items.length, 7);
  const packageItems = Object.fromEntries(packages.body.items.map(pkg => [pkg.id, pkg.items.map(item => item.code)]));
  assert.deepEqual(packageItems['pkg-kids-coily'], ['AHF-KIDS-OIL', 'AHF-OIL', 'AHF-CREAM']);
  assert.deepEqual(packageItems['pkg-kids-thin-straight'], ['AHF-KIDS-OIL', 'AHF-OIL', 'AHF-MASK']);
  assert.deepEqual(packageItems['pkg-adult-coily'], ['AHF-HAIR-OIL', 'AHF-OIL', 'AHF-CREAM']);
  assert.deepEqual(packageItems['pkg-adult-thin-straight'], ['AHF-HAIR-OIL', 'AHF-OIL', 'AHF-MASK']);
  assert.deepEqual(packageItems['pkg-baby-oil'], ['AHF-KIDS-OIL']);
  assert.deepEqual(packageItems['pkg-anti-dandruff'], ['AHF-ANTI-DANDRUFF', 'AHF-OIL', 'AHF-MASK', 'AHF-CLEANSER']);
  assert.deepEqual(packageItems['pkg-build-up'], ['AHF-CLEANSER']);
  const adultPackage = packages.body.items.find(pkg => pkg.id === 'pkg-adult-coily');
  assert.match(adultPackage.name, /over 6 years/); assert.match(adultPackage.note, /package guidance is for people over 6 years/);
  const legacy = await request(app).get('/products.json').expect(200); assert.equal(legacy.body.length, 7);
});

test('catalog v2 updates seeded content while preserving stock and disabling retired defaults', async () => {
  const legacy = createStore('memory');
  await legacy.put('meta', { id: 'catalog-v1', value: true });
  await legacy.put('products', { id: 'demo-ahf-oil', code: 'AHF-OIL', name: 'Old Treatment Oil', category: 'Treatments', description: 'Old copy', enabled: true, stock: 7, minimumStock: 2, stockUnit: 'bottles' });
  await legacy.put('products', { id: 'demo-ahf-kids-oil', code: 'AHF-KIDS-OIL', name: 'Old Kids Oil', category: 'Oils', priceETB: 1500, enabled: true });
  await legacy.put('products', { id: 'demo-ahf-butter', code: 'AHF-BUTTER', name: 'Hair Butter', category: 'Moisturize', enabled: true, stock: 4 });
  await legacy.put('packages', { id: 'pkg-kids', name: 'Old Kids Package', items: [], enabled: true });
  await legacy.put('packages', { id: 'pkg-dry', name: 'Old Dry Package', items: [], enabled: true });

  await seedCatalog(legacy);
  const oil = await legacy.get('products', 'demo-ahf-oil');
  assert.equal(oil.name, 'Treatment Oil'); assert.equal(oil.priceETB, null); assert.equal(oil.priceLabel, '1200 — currency not confirmed'); assert.equal(oil.stock, 7); assert.equal(oil.minimumStock, 2); assert.equal(oil.enabled, true);
  const kidsOil = await legacy.get('products', 'demo-ahf-kids-oil');
  assert.equal(kidsOil.priceETB, null); assert.equal(kidsOil.priceLabel, '1500 — currency not confirmed');
  assert.equal((await legacy.get('products', 'demo-ahf-butter')).enabled, false);
  assert.equal((await legacy.get('packages', 'pkg-kids')).enabled, false);
  assert.equal((await legacy.get('packages', 'pkg-dry')).enabled, false);
  assert.equal((await legacy.list('packages')).filter(pkg => pkg.enabled !== false).length, 7);
});

test('catalog v3 refreshes existing v2 product copy and packages without resetting stock or enabled state', async () => {
  const migrated = createStore('memory');
  await migrated.put('meta', { id: 'catalog-v1', value: true });
  await migrated.put('meta', { id: 'catalog-v2', value: true });
  await migrated.put('products', { id: 'demo-ahf-oil', code: 'AHF-OIL', name: 'Stale v2 Treatment Oil', category: 'Treatments', description: 'Stale v2 product copy', guideSteps: ['Stale step'], enabled: false, stock: 13, minimumStock: 3, stockUnit: 'bottles' });
  await migrated.put('packages', { id: 'pkg-kids-coily', name: 'Stale v2 Kids Package', items: [], enabled: false });

  await seedCatalog(migrated);
  const oil = await migrated.get('products', 'demo-ahf-oil');
  assert.equal(oil.name, 'Treatment Oil');
  assert.match(oil.description, /exact sequence needs confirmation/);
  assert.equal(oil.guideSteps[0], 'Apply to wet hair before washing.');
  assert.equal(oil.stock, 13); assert.equal(oil.minimumStock, 3); assert.equal(oil.stockUnit, 'bottles'); assert.equal(oil.enabled, false);
  const kidsPackage = await migrated.get('packages', 'pkg-kids-coily');
  assert.equal(kidsPackage.name, 'Kids Coily & Curly Hair Package (2–6 years)');
  assert.equal(kidsPackage.enabled, false);
  assert.equal((await migrated.get('meta', 'catalog-v3')).value, true);
});

test('staff routes require authentication and login sets an HTTP-only session cookie', async () => {
  await request(app).get('/api/inventory').expect(401);
  await agent.post('/api/auth/login').send({ username: 'test-staff', password: 'wrong' }).expect(401);
  const login = await agent.post('/api/auth/login').send({ username: 'test-staff', password: 'test-only-password-123' }).expect(200);
  assert.equal(login.body.user.username, 'test-staff'); assert.equal(login.body.user.passwordHash, undefined); assert.match(login.headers['set-cookie'][0], /HttpOnly/); assert.match(login.headers['set-cookie'][0], /SameSite=Lax/);
  const me = await agent.get('/api/auth/me').expect(200); assert.equal(me.body.user.role, 'owner');
  await agent.get('/api/inventory').expect(200);
});

test('owners manage individual staff accounts and staff can update their own profile securely', async () => {
  const created = await agent.post('/api/staff/users').send({ username: 'shift.operator', name: 'Test Operator', password: 'long-staff-password-123' }).expect(201);
  const staffId = created.body.user.id;
  assert.equal(created.body.user.role, 'staff'); assert.equal(created.body.user.enabled, true);
  assert.equal(created.body.user.passwordHash, undefined); assert.equal(created.body.user.password, undefined);
  await agent.post('/api/staff/users').send({ username: 'shift.operator', name: 'Duplicate', password: 'another-long-password-123' }).expect(409);
  await agent.post('/api/staff/users').send({ username: 'short-pass', name: 'Short Pass', password: 'short' }).expect(400);

  const staffAgent = request.agent(app);
  const login = await staffAgent.post('/api/auth/login').send({ username: 'shift.operator', password: 'long-staff-password-123' }).expect(200);
  assert.equal(login.body.user.role, 'staff');
  await staffAgent.get('/api/inventory').expect(200);
  await staffAgent.get('/api/staff/users').expect(403);
  await staffAgent.get('/api/staff/telegram/status').expect(403);
  await staffAgent.get('/api/staff/channel-posts').expect(403);

  const profile = await staffAgent.put('/api/auth/profile').send({ name: 'Shift Operator', username: 'shift.operator.new' }).expect(200);
  assert.equal(profile.body.user.name, 'Shift Operator'); assert.equal(profile.body.user.username, 'shift.operator.new');
  assert.equal(profile.body.user.passwordHash, undefined);
  await staffAgent.put('/api/auth/profile').send({ currentPassword: 'wrong-password', newPassword: 'replacement-password-456' }).expect(400);
  const changed = await staffAgent.put('/api/auth/profile').send({ currentPassword: 'long-staff-password-123', newPassword: 'replacement-password-456' }).expect(200);
  assert.equal(changed.body.user.passwordHash, undefined);
  await staffAgent.get('/api/auth/me').expect(200);
  await staffAgent.post('/api/auth/logout').send({}).expect(200);
  await staffAgent.post('/api/auth/login').send({ username: 'shift.operator.new', password: 'long-staff-password-123' }).expect(401);
  await staffAgent.post('/api/auth/login').send({ username: 'shift.operator.new', password: 'replacement-password-456' }).expect(200);

  const users = await agent.get('/api/staff/users').expect(200);
  assert.ok(users.body.items.every(user => user.passwordHash === undefined && user.password === undefined));
  const ownerAccount = users.body.items.find(user => user.role === 'owner');
  await agent.patch(`/api/staff/users/${ownerAccount.id}`).send({ enabled: false }).expect(403);
  await agent.delete(`/api/staff/users/${ownerAccount.id}`).send({}).expect(403);
  await agent.patch(`/api/staff/users/${staffId}`).send({ password: 'owner-reset-password-987' }).expect(200);
  await staffAgent.get('/api/auth/me').expect(401);
  await staffAgent.post('/api/auth/login').send({ username: 'shift.operator.new', password: 'replacement-password-456' }).expect(401);
  await staffAgent.post('/api/auth/login').send({ username: 'shift.operator.new', password: 'owner-reset-password-987' }).expect(200);
  await agent.patch(`/api/staff/users/${staffId}`).send({ enabled: false }).expect(200);
  await staffAgent.get('/api/auth/me').expect(401);
  await staffAgent.post('/api/auth/login').send({ username: 'shift.operator.new', password: 'replacement-password-456' }).expect(401);
  await agent.patch(`/api/staff/users/${staffId}`).send({ enabled: true, password: 'reset-staff-password-789' }).expect(200);
  await staffAgent.get('/api/auth/me').expect(401);
  await staffAgent.post('/api/auth/login').send({ username: 'shift.operator.new', password: 'replacement-password-456' }).expect(401);
  await staffAgent.post('/api/auth/login').send({ username: 'shift.operator.new', password: 'reset-staff-password-789' }).expect(200);
  await agent.delete(`/api/staff/users/${staffId}`).send({}).expect(200);
});

test('owner-only Telegram tools keep secrets private and send an injectable test message', async () => {
  const anonymous = await request(app).get('/api/staff/telegram/status').expect(401);
  assert.equal(anonymous.body.botTokenConfigured, undefined);
  const status = await agent.get('/api/staff/telegram/status').expect(200);
  assert.deepEqual(status.body, { botTokenConfigured: true, adminChatConfigured: true, notificationsConfigured: true });
  assert.equal(JSON.stringify(status.body).includes(config.telegramBotToken), false);
  const test = await agent.post('/api/staff/telegram/test').send({}).expect(200);
  assert.equal(test.body.ok, true); assert.equal(test.body.botUsername, 'AbigailHairFoodTestBot'); assert.ok(Number.isFinite(Date.parse(test.body.testedAt)));
  assert.deepEqual(Object.keys(test.body).sort(), ['botUsername', 'ok', 'testedAt']);
  assert.deepEqual(telegramChecks.at(-1), { token: config.telegramBotToken, chatId: config.telegramAdminChatId });
  assert.equal(JSON.stringify(test.body).includes(config.telegramBotToken), false);
  failTelegramTest = true;
  try { await agent.post('/api/staff/telegram/test').send({}).expect(502); }
  finally { failTelegramTest = false; }

  const missingConfig = { ...config, telegramBotToken: '', telegramAdminChatId: '' };
  const unconfiguredApp = createApp({ store, config: missingConfig, telegramTester: async () => { throw new Error('must not be called'); } });
  const unconfiguredOwner = request.agent(unconfiguredApp);
  await unconfiguredOwner.post('/api/auth/login').send({ username: 'test-staff', password: 'test-only-password-123' }).expect(200);
  const missing = await unconfiguredOwner.get('/api/staff/telegram/status').expect(200);
  assert.deepEqual(missing.body, { botTokenConfigured: false, adminChatConfigured: false, notificationsConfigured: false });
  await unconfiguredOwner.post('/api/staff/telegram/test').send({}).expect(503);
});

test('owners can save channel post drafts without publishing them', async () => {
  await agent.post('/api/staff/channel-posts').send({ title: '', body: 'Missing title' }).expect(400);
  await agent.post('/api/staff/channel-posts').send({ title: 'Unsafe image', body: 'Draft text', imageUrl: 'javascript:alert(1)' }).expect(400);
  const created = await agent.post('/api/staff/channel-posts').send({ title: 'Weekend care note', body: 'A draft for the channel.', imageUrl: 'assets/treatment-oil-photo.jpg' }).expect(201);
  const id = created.body.item.id;
  assert.equal(created.body.item.status, 'draft'); assert.equal(created.body.item.createdBy, 'Test Staff');
  const updated = await agent.patch(`/api/staff/channel-posts/${id}`).send({ title: 'Updated care note', body: 'Revised copy.' }).expect(200);
  assert.equal(updated.body.item.title, 'Updated care note'); assert.equal(updated.body.item.imageUrl, 'assets/treatment-oil-photo.jpg');
  const drafts = await agent.get('/api/staff/channel-posts').expect(200);
  assert.equal(drafts.body.items.some(item => item.id === id && item.status === 'draft'), true);
  await agent.delete(`/api/staff/channel-posts/${id}`).send({}).expect(200);
  await agent.delete(`/api/staff/channel-posts/${id}`).send({}).expect(404);
});

test('staff can create, edit and delete products and guides with validation', async () => {
  const created = await agent.post('/api/inventory').send({ name: 'Test product', code: 'AHF-TEST', category: 'Treatments', stock: 3, priceETB: 125, imageUrl: 'assets/treatment-oil-photo.jpg' }).expect(201);
  const id = created.body.item.id; assert.ok(id);
  await agent.post('/api/inventory').send({ name: 'Duplicate', code: 'AHF-TEST', category: 'Treatments' }).expect(409);
  await agent.patch(`/api/inventory/${id}`).send({ stock: -1 }).expect(400);
  await agent.patch(`/api/inventory/${id}`).send({ imageUrl: 'javascript:alert(1)' }).expect(400);
  await agent.patch(`/api/inventory/${id}`).send({ stock: 8, priceETB: 150 }).expect(200);
  const guide = await agent.patch(`/api/guides/${id}`).send({ shortDescription: 'Short', guideTitle: 'A guide', instructions: 'First\nSecond', imageUrl: '' }).expect(200);
  assert.deepEqual(guide.body.item.guideSteps, ['First', 'Second']); assert.equal(guide.body.item.shortDescription, 'Short');
  const savedProduct = (await agent.get('/api/inventory').expect(200)).body.items.find(item => item.id === id);
  assert.equal(savedProduct.shortDescription, 'Short'); assert.equal(savedProduct.description, '');
  const catalog = await agent.get('/api/catalog').expect(200); assert.ok(catalog.body.items.find(item => item.id === id));
  await agent.delete(`/api/inventory/${id}`).send({}).expect(200);
  await agent.delete(`/api/inventory/${id}`).send({}).expect(404);
});

test('staff can manage materials and packages, including hidden packages', async () => {
  const material = await agent.post('/api/materials').send({ name: 'Test bottles', category: 'Packaging', quantity: 10, minimumStock: 2 }).expect(201);
  const id = material.body.item.id; await agent.put(`/api/materials/${id}`).send({ name: 'Updated bottles', quantity: 5 }).expect(200);
  await agent.delete(`/api/materials/${id}`).send({}).expect(200);
  await agent.post('/api/packages').send({ name: 'Invalid', items: [{ code: 'AHF-OIL', quantity: 1 }, { code: 'AHF-OIL', quantity: 2 }] }).expect(400);
  await agent.post('/api/packages').send({ name: 'Invalid', items: [{ code: 'MISSING', quantity: 1 }] }).expect(400);
  const pkg = await agent.post('/api/packages').send({ name: 'Hidden set', items: [{ code: 'AHF-OIL', quantity: 2 }], enabled: false }).expect(201);
  const packageId = pkg.body.item.id; assert.ok(packageId);
  const staffPackages = await agent.get('/api/staff/packages').expect(200); assert.ok(staffPackages.body.items.find(item => item.id === packageId));
  const publicPackages = await request(app).get('/api/packages').expect(200); assert.equal(publicPackages.body.items.some(item => item.id === packageId), false);
  await agent.put(`/api/packages/${packageId}`).send({ name: 'Updated set', items: [{ code: 'AHF-OIL', quantity: 3 }], enabled: true }).expect(200);
  await agent.delete(`/api/packages/${packageId}`).send({}).expect(200);
});

test('customers create orders, upload private payment proofs, and staff review them', async () => {
  notifications.length = 0;
  const created = await request(app).post('/api/orders').send({ customer: { name: 'Mimi Example', phone: '+251 911 222 333' }, items: [{ code: 'AHF-OIL', quantity: 2 }] }).expect(201);
  const { order: initial, accessToken } = created.body;
  assert.equal(initial.status, 'pending_review'); assert.equal(initial.items[0].name, 'Treatment Oil'); assert.ok(accessToken);
  await request(app).get(`/api/orders/${initial.id}`).expect(404);
  await request(app).get(`/api/orders/${initial.id}`).query({ token: accessToken }).expect(404);
  await request(app).get(`/api/orders/${initial.id}`).set('X-Order-Token', accessToken).expect(200);
  await request(app).post(`/api/orders/${initial.id}/payments`).set('X-Order-Token', accessToken).attach('proof', Buffer.from('%PDF-1.4 receipt'), { filename: 'receipt.pdf', contentType: 'application/pdf' }).expect(409);

  await request(app).get('/api/orders').expect(401);
  await agent.patch(`/api/orders/${initial.id}`).send({ totalETB: 500, paymentInstructions: 'Transfer to the shop account and use the order reference.' }).expect(200);
  await request(app).post(`/api/orders/${initial.id}/payments`).set('X-Order-Token', accessToken).field('amountETB', '500').attach('proof', Buffer.from('not-a-pdf'), { filename: 'receipt.pdf', contentType: 'application/pdf' }).expect(400);
  await request(app).post(`/api/orders/${initial.id}/payments`).set('X-Order-Token', accessToken).field('paymentMethod', 'cash').attach('proof', Buffer.from('%PDF-1.4 receipt'), { filename: 'invalid-method.pdf', contentType: 'application/pdf' }).expect(400);
  const upload = await request(app).post(`/api/orders/${initial.id}/payments`).set('X-Order-Token', accessToken).field('amountETB', '500').field('paymentMethod', 'bank').attach('proof', Buffer.from('%PDF-1.4 receipt'), { filename: 'bank-slip.pdf', contentType: 'application/pdf' }).expect(201);
  assert.equal(upload.body.order.status, 'payment_submitted'); assert.equal(upload.body.order.payments[0].status, 'submitted'); assert.equal(upload.body.order.payments[0].paymentMethod, 'bank');
  assert.equal(notifications.length, 1); assert.equal(notifications[0].order.id, initial.id); assert.equal(notifications[0].payment.paymentMethod, 'bank');
  const adminOrders = await agent.get('/api/orders').expect(200);
  assert.equal(adminOrders.body.counts.pendingPaymentProofs, 1);
  assert.equal(adminOrders.body.counts.totalOrders, 1);
  const payment = adminOrders.body.items.find(item => item.id === initial.id).payments[0];
  assert.equal(adminOrders.body.items.find(item => item.id === initial.id).accessTokenHash, undefined);
  await agent.patch(`/api/orders/${initial.id}`).send({ status: 'cancelled' }).expect(409);
  await agent.patch(`/api/orders/${initial.id}`).send({ totalETB: 600, paymentInstructions: 'Change while review is pending.' }).expect(409);
  await request(app).get(payment.proofUrl).expect(401);
  const proof = await agent.get(payment.proofUrl).expect(200);
  assert.ok(proof.headers['content-type'].includes('application/pdf')); assert.match(proof.headers['content-disposition'], /attachment/);
  await agent.patch(`/api/payments/${payment.id}`).send({ status: 'rejected' }).expect(400);
  const rejected = await agent.patch(`/api/payments/${payment.id}`).send({ status: 'rejected', rejectionReason: 'Please send a clearer receipt.' }).expect(200);
  assert.equal(rejected.body.order.status, 'awaiting_payment');
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const second = await request(app).post(`/api/orders/${initial.id}/payments`).set('X-Order-Token', accessToken).field('paymentMethod', 'telebirr').attach('proof', png, { filename: 'proof.png', contentType: 'image/png' }).expect(201);
  const secondPayment = second.body.order.payments.find(item => item.status === 'submitted');
  assert.equal(secondPayment.paymentMethod, 'telebirr');
  const approved = await agent.patch(`/api/payments/${secondPayment.id}`).send({ status: 'approved' }).expect(200);
  assert.equal(approved.body.order.status, 'paid');
  await agent.patch(`/api/orders/${initial.id}`).send({ status: 'ready' }).expect(409);
  await agent.patch(`/api/orders/${initial.id}`).send({ status: 'processing' }).expect(200);
  await agent.patch(`/api/orders/${initial.id}`).send({ status: 'completed' }).expect(409);
  await agent.patch(`/api/orders/${initial.id}`).send({ status: 'ready' }).expect(200);
  await agent.patch(`/api/orders/${initial.id}`).send({ status: 'processing' }).expect(409);
  const completed = await agent.patch(`/api/orders/${initial.id}`).send({ status: 'completed' }).expect(200);
  assert.equal(completed.body.order.status, 'completed');
  await request(app).get(`/api/orders/${initial.id}`).set('X-Order-Token', accessToken).expect(200);
});

test('admin order list keeps old pending proofs visible outside the latest 200 and reports total count', async () => {
  const oldOrderIds = [];
  for (let index = 0; index < 205; index += 1) {
    const id = `old-order-${String(index).padStart(3, '0')}`;
    oldOrderIds.push(id);
    await store.put('orders', {
      id, accessTokenHash: 'not-returned', customer: { name: `Old customer ${index}`, phone: '+251911000000' }, items: [],
      totalETB: 100, paymentInstructions: 'Transfer to the shop.', status: 'completed', adminNote: '',
      createdAt: new Date(Date.UTC(2020, 0, 1 + index)).toISOString(), updatedAt: new Date(Date.UTC(2020, 0, 1 + index)).toISOString()
    });
  }
  await store.put('payments', { id: 'old-pending-proof', orderId: oldOrderIds[0], status: 'submitted', createdAt: '2020-01-01T00:00:00.000Z' });
  try {
    const response = await agent.get('/api/orders').expect(200);
    assert.equal(response.body.counts.totalOrders, 206);
    assert.equal(response.body.counts.pendingPaymentProofs, 1);
    assert.ok(response.body.items.length > 200);
    assert.ok(response.body.items.some(order => order.id === oldOrderIds[0]));
  } finally {
    await store.remove('payments', 'old-pending-proof');
    await Promise.all(oldOrderIds.map(id => store.remove('orders', id)));
  }
});

test('configured frontend can preflight the private order-token header', async () => {
  const corsApp = createApp({ store, config: { ...config, clientOrigin: 'https://store.example' } });
  const response = await request(corsApp).options('/api/orders/demo')
    .set('Origin', 'https://store.example')
    .set('Access-Control-Request-Method', 'GET')
    .set('Access-Control-Request-Headers', 'x-order-token')
    .expect(204);
  assert.match(response.headers['access-control-allow-headers'], /X-Order-Token/i);
});

test('origin checks reject cross-site mutations and logout revokes the session', async () => {
  await request(app).post('/api/auth/login').set('Origin', 'https://untrusted.example').send({ username: 'test-staff', password: 'test-only-password-123' }).expect(403);
  await agent.post('/api/auth/logout').send({}).expect(200);
  await agent.get('/api/auth/me').expect(401);
  await agent.get('/api/inventory').expect(401);
});

test('production refuses an in-memory database and weak staff configuration', () => {
  assert.throws(() => validateConfig(getConfig({ NODE_ENV: 'production' })), /MONGODB_URI/);
  assert.throws(() => validateConfig(getConfig({ NODE_ENV: 'production', MONGODB_URI: 'mongodb://localhost/test', STAFF_USERNAME: 'staff', STAFF_PASSWORD: 'short', SESSION_SECRET: 'short' })), /SESSION_SECRET/);
});
