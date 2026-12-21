import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_DEMO_STORAGE_KEY, createAdminDemoData, readAdminDemoData, resetAdminDemoData, writeAdminDemoData } from '../client/src/lib/adminDemoStore.js';

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
}

test('browser admin demo starts with fictional sample data', () => {
  const data = readAdminDemoData(memoryStorage());
  assert.equal(data.products.length, 5);
  assert.equal(data.materials.every(item => item.demoExample), true);
  assert.equal(data.orders.every(order => order.id.startsWith('DEMO-')), true);
  assert.equal(data.payments.length, 3);
  assert.equal(data.payments.filter(payment => payment.status === 'submitted').length, 2);
  assert.equal(data.payments.some(payment => payment.status === 'approved' && payment.orderId === 'DEMO-1044'), true);
  assert.equal(data.payments.map(payment => payment.paymentMethod).sort().join(','), 'bank,bank,telebirr');
});

test('browser admin demo upgrades existing browser data with a verified payment sample', () => {
  const storage = memoryStorage();
  const legacy = createAdminDemoData();
  legacy.payments = legacy.payments.filter(payment => payment.id !== 'DEMO-PAY-1044');
  writeAdminDemoData(legacy, storage);
  const upgraded = readAdminDemoData(storage);
  assert.equal(upgraded.payments.some(payment => payment.id === 'DEMO-PAY-1044' && payment.status === 'approved'), true);
});

test('browser admin demo saves and reloads edits in its own storage key', () => {
  const storage = memoryStorage();
  const data = createAdminDemoData();
  data.products[0].stock = 7;
  assert.equal(writeAdminDemoData(data, storage), true);
  assert.equal(storage.getItem(ADMIN_DEMO_STORAGE_KEY) !== null, true);
  assert.equal(readAdminDemoData(storage).products[0].stock, 7);
});

test('reset restores the sample data without mutating the defaults', () => {
  const storage = memoryStorage();
  const edited = createAdminDemoData();
  edited.products.pop();
  writeAdminDemoData(edited, storage);
  const reset = resetAdminDemoData(storage);
  assert.equal(reset.products.length, 5);
  assert.equal(readAdminDemoData(storage).products.length, 5);
  assert.equal(createAdminDemoData().products.length, 5);
});

test('invalid or unavailable browser storage falls back without throwing', () => {
  const corrupt = memoryStorage({ [ADMIN_DEMO_STORAGE_KEY]: '{bad json' });
  assert.equal(readAdminDemoData(corrupt).products.length, 5);
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.equal(readAdminDemoData(blocked).orders.length, 3);
  assert.equal(writeAdminDemoData(createAdminDemoData(), blocked), false);
});

test('browser admin demo migrates local team accounts and preserves staff edits', () => {
  const storage = memoryStorage();
  const legacy = createAdminDemoData();
  delete legacy.staff;
  writeAdminDemoData(legacy, storage);
  const upgraded = readAdminDemoData(storage);
  assert.equal(upgraded.staff.length, 2);
  assert.deepEqual(upgraded.staff.map(user => user.role), ['owner', 'staff']);
  upgraded.staff[1].enabled = false;
  writeAdminDemoData(upgraded, storage);
  assert.equal(readAdminDemoData(storage).staff[1].enabled, false);
  const reset = resetAdminDemoData(storage);
  assert.equal(reset.staff[1].enabled, true);
});

test('reset restores Telegram demo settings together with the sample shop data', () => {
  const storage = memoryStorage();
  const edited = createAdminDemoData();
  edited.telegramBot.shopName = 'Changed demo shop';
  edited.telegramBot.telebirrNumber = '+251900000000';
  writeAdminDemoData(edited, storage);
  const reset = resetAdminDemoData(storage);
  assert.equal(reset.telegramBot.shopName, 'Abigail Hair Food');
  assert.equal(reset.telegramBot.telebirrNumber, '');
  assert.equal(readAdminDemoData(storage).telegramBot.shopName, 'Abigail Hair Food');
});
