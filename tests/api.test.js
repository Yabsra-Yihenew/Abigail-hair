import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { getConfig, validateConfig } from '../server/config.js';
import { createStore } from '../server/store.js';
import { createApp } from '../server/app.js';
import { provisionStaff, seedCatalog } from '../server/seed.js';

let app, store, config, agent;
before(async () => {
  config = getConfig({ NODE_ENV: 'test', STAFF_USERNAME: 'test-staff', STAFF_PASSWORD: 'test-only-password-123', STAFF_NAME: 'Test Staff', SESSION_SECRET: 'a-test-secret-that-is-long-enough-for-sessions' });
  validateConfig(config); store = createStore('memory'); await seedCatalog(store); await provisionStaff(store, config.staff); app = createApp({ store, config }); agent = request.agent(app);
});
after(() => {});

test('public catalog and packages match recovered data without staff-only fields', async () => {
  const health = await request(app).get('/api/health').expect(200);
  assert.deepEqual(health.body, { status: 'ok', database: 'memory' });
  const cfg = await request(app).get('/api/config').expect(200);
  assert.equal(cfg.body.ready, true); assert.equal(cfg.body.telegramEnabled, true); assert.equal(cfg.body.paymentsEnabled, false);
  const catalog = await request(app).get('/api/catalog').expect(200);
  assert.equal(catalog.body.items.length, 4); assert.equal(catalog.body.items[0].code, 'AHF-OIL'); assert.equal(catalog.body.items[0].imageUrl, 'assets/treatment-oil-photo.jpg'); assert.equal(catalog.body.items[0].minimumStock, undefined); assert.equal(catalog.body.items[0].stock, undefined);
  const packages = await request(app).get('/api/packages').expect(200); assert.equal(packages.body.items.length, 2); assert.equal(packages.body.items[0].items.length, 2);
  const legacy = await request(app).get('/products.json').expect(200); assert.equal(legacy.body.length, 4);
});

test('staff routes require authentication and login sets an HTTP-only session cookie', async () => {
  await request(app).get('/api/inventory').expect(401);
  await agent.post('/api/auth/login').send({ username: 'test-staff', password: 'wrong' }).expect(401);
  const login = await agent.post('/api/auth/login').send({ username: 'test-staff', password: 'test-only-password-123' }).expect(200);
  assert.equal(login.body.user.username, 'test-staff'); assert.equal(login.body.user.passwordHash, undefined); assert.match(login.headers['set-cookie'][0], /HttpOnly/); assert.match(login.headers['set-cookie'][0], /SameSite=Lax/);
  const me = await agent.get('/api/auth/me').expect(200); assert.equal(me.body.user.role, 'owner');
  await agent.get('/api/inventory').expect(200);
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
