import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { getConfig, validateConfig } from '../server/config.js';
import { createStore } from '../server/store.js';
import { createApp } from '../server/app.js';
import { provisionStaff } from '../server/seed.js';
import { applyTelegramBotSettings, customerBotResponse, DEFAULT_TELEGRAM_BOT_SETTINGS, getTelegramBotSettings, handleTelegramWebhook, TELEGRAM_BOT_SETTINGS_ID, validateTelegramBotSettings } from '../server/telegram.js';

const customSettings = {
  shopName: 'Test Hair Shop',
  username: '@TestHairBot',
  channelName: 'Test Hair Channel',
  welcomeMessage: 'Welcome to the test shop.\nChoose a command.',
  supportPhone: '+251 911 222 333',
  telebirrNumber: '+251 911 444 555',
  cbeAccountNumber: '1234567890',
  accountHolderName: 'Test Account Holder',
  deliveryFee: '125.50',
  freeDeliveryThreshold: '2500'
};

let app, store, config, agent, applied, webhookUpdates;
before(async () => {
  config = getConfig({ NODE_ENV: 'test', STAFF_USERNAME: 'telegram-owner', STAFF_PASSWORD: 'test-only-password-123', SESSION_SECRET: 'a-test-secret-that-is-long-enough-for-sessions', TELEGRAM_BOT_TOKEN: 'unit-test-bot-token', TELEGRAM_ADMIN_CHAT_ID: 'unit-test-admin-chat', PUBLIC_APP_URL: 'https://shop.example', TELEGRAM_WEBHOOK_SECRET: 'unit-test-webhook-secret' });
  validateConfig(config);
  store = createStore('memory');
  await provisionStaff(store, config.staff);
  applied = []; webhookUpdates = [];
  app = createApp({
    store, config,
    telegramSettingsApplier: async (receivedConfig, settings) => { applied.push({ config: receivedConfig, settings }); return { applied: true, webhookConfigured: true }; },
    telegramWebhookHandler: async ({ update }) => { webhookUpdates.push(update); return { handled: true }; }
  });
  agent = request.agent(app);
  await agent.post('/api/auth/login').send({ username: 'telegram-owner', password: 'test-only-password-123' }).expect(200);
});

test('Telegram settings validate all customer introduction and checkout fields', () => {
  const saved = validateTelegramBotSettings(customSettings);
  assert.equal(saved.username, 'TestHairBot');
  assert.equal(saved.welcomeMessage.includes('\n'), true);
  assert.equal(saved.deliveryFee, 125.5);
  assert.equal(saved.freeDeliveryThreshold, 2500);
  assert.deepEqual(validateTelegramBotSettings({}), DEFAULT_TELEGRAM_BOT_SETTINGS);
  assert.throws(() => validateTelegramBotSettings({ ...customSettings, username: 'x' }), /5–32/);
  assert.throws(() => validateTelegramBotSettings({ ...customSettings, deliveryFee: -1 }), /non-negative/);
  assert.throws(() => validateTelegramBotSettings({ ...customSettings, supportPhone: 'not-a-phone' }), /valid support phone/);
});

test('customer commands use the latest saved introduction and checkout settings', async () => {
  const memory = createStore('memory');
  await memory.put('meta', { id: TELEGRAM_BOT_SETTINGS_ID, value: { ...customSettings, username: 'TestHairBot', deliveryFee: 125.5, freeDeliveryThreshold: 2500 } });
  const settings = await getTelegramBotSettings(memory);
  assert.match(customerBotResponse('/start@AnotherBot', settings), /Welcome to the test shop/);
  const checkout = customerBotResponse('/checkout', settings);
  assert.match(checkout, /Test Hair Shop checkout/);
  assert.match(checkout, /\+251 911 444 555/);
  assert.match(checkout, /1234567890/);
  assert.match(checkout, /125\.50/);
  assert.match(checkout, /2,500/);
  const sent = [];
  await handleTelegramWebhook({ config, store: memory, update: { message: { chat: { id: 123 }, text: '/support' } }, sender: async (...args) => sent.push(args) });
  assert.equal(sent.length, 1);
  assert.equal(sent[0][1], 123);
  assert.match(sent[0][2], /\+251 911 222 333/);
});

test('owner settings APIs save immediately and never return Telegram credentials', async () => {
  await request(app).get('/api/staff/telegram/settings').expect(401);
  const initial = await agent.get('/api/staff/telegram/settings').expect(200);
  assert.equal(initial.body.settings.shopName, DEFAULT_TELEGRAM_BOT_SETTINGS.shopName);
  assert.equal(initial.body.commands.length, 6);
  const saved = await agent.put('/api/staff/telegram/settings').send(customSettings).expect(200);
  assert.equal(saved.body.settings.shopName, 'Test Hair Shop');
  assert.equal(saved.body.applied, true);
  assert.equal(applied.length, 1);
  assert.equal(applied[0].settings.telebirrNumber, customSettings.telebirrNumber);
  assert.equal(JSON.stringify(saved.body).includes(config.telegramBotToken), false);
  assert.equal(JSON.stringify(saved.body).includes(config.telegramWebhookSecret), false);
  const commands = await agent.get('/api/staff/telegram/commands').expect(200);
  assert.equal(commands.body.items.some(item => item.command === 'checkout'), true);
  await agent.post('/api/staff/telegram/apply').send({}).expect(200);
  assert.equal(applied.length, 2);
});

test('Telegram settings and apply routes reject non-owners', async () => {
  await agent.post('/api/staff/users').send({ username: 'telegram-staff', name: 'Staff', password: 'staff-password-123' }).expect(201);
  const staff = request.agent(app);
  await staff.post('/api/auth/login').send({ username: 'telegram-staff', password: 'staff-password-123' }).expect(200);
  await staff.get('/api/staff/telegram/settings').expect(403);
  await staff.put('/api/staff/telegram/settings').send(customSettings).expect(403);
  await staff.post('/api/staff/telegram/apply').send({}).expect(403);
  await staff.get('/api/staff/telegram/commands').expect(403);
});

test('Telegram webhook requires the configured secret and forwards valid updates', async () => {
  const update = { update_id: 1, message: { chat: { id: 123 }, text: '/start' } };
  await request(app).post('/api/telegram/webhook').send(update).expect(401);
  await request(app).post('/api/telegram/webhook').set('X-Telegram-Bot-Api-Secret-Token', 'wrong').send(update).expect(401);
  await request(app).post('/api/telegram/webhook').set('X-Telegram-Bot-Api-Secret-Token', config.telegramWebhookSecret).send(update).expect(200);
  assert.deepEqual(webhookUpdates, [update]);
});

test('Telegram synchronization updates commands, profile, and the public webhook', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    return { ok: true, json: async () => ({ ok: true, result: {} }) };
  };
  try {
    const result = await applyTelegramBotSettings(config, validateTelegramBotSettings(customSettings));
    assert.equal(result.applied, true);
    assert.equal(result.webhookConfigured, true);
    assert.deepEqual(calls.map(call => call.url.split('/').at(-1)), ['setMyCommands', 'setMyName', 'setMyDescription', 'setMyShortDescription', 'setWebhook']);
    assert.equal(calls.at(-1).body.url, 'https://shop.example/api/telegram/webhook');
    assert.equal(calls.at(-1).body.secret_token, config.telegramWebhookSecret);
    assert.equal(calls[0].body.commands.some(item => item.command === 'checkout'), true);
    const missing = await applyTelegramBotSettings({ ...config, telegramBotToken: '' }, validateTelegramBotSettings(customSettings));
    assert.deepEqual(missing, { applied: false, reason: 'not_configured' });
  } finally { globalThis.fetch = originalFetch; }
});
