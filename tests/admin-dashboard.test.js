import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdminDashboard } from '../client/src/lib/adminDashboard.js';

const now = new Date('2026-12-15T12:00:00.000Z');

const sampleOrders = [
  {
    id: 'paid-now',
    status: 'paid',
    createdAt: '2026-12-15T08:00:00.000Z',
    totalETB: 500,
    items: [{ code: 'AHF-OIL', name: 'Hair Oil', quantity: 2 }],
    payments: [{ id: 'p1', status: 'approved', amountETB: 450, reviewedAt: '2026-12-15T09:00:00.000Z' }]
  },
  {
    id: 'waiting-now',
    status: 'payment_submitted',
    createdAt: '2026-12-15T09:00:00.000Z',
    totalETB: 700,
    items: [{ code: 'AHF-OIL', name: 'Hair Oil', quantity: 1 }],
    payments: [{ id: 'p2', status: 'submitted', amountETB: 700, createdAt: '2026-12-15T09:30:00.000Z' }]
  },
  {
    id: 'completed-last-week',
    status: 'completed',
    createdAt: '2026-12-05T08:00:00.000Z',
    totalETB: 1000,
    items: [{ code: 'AHF-BUTTER', name: 'Hair Butter', quantity: 5 }],
    payments: [{ id: 'p3', status: 'approved', amountETB: 1000, reviewedAt: '2026-12-07T09:00:00.000Z' }]
  }
];

test('dashboard metrics use verified payments and current stock, not submitted proofs', () => {
  const stats = buildAdminDashboard({
    orders: sampleOrders,
    totalOrders: 18,
    inventory: [
      { code: 'AHF-OIL', name: 'Hair Oil', stock: 0, minimumStock: 3 },
      { code: 'AHF-BUTTER', name: 'Hair Butter', stock: 12, minimumStock: 4 }
    ],
    materials: [{ name: 'Labels', quantity: null }],
    now
  });

  assert.equal(stats.revenue7d, 450);
  assert.equal(stats.verifiedOrders7d, 1);
  assert.equal(stats.averageOrderValue7d, 450);
  assert.equal(stats.ordersToday, 2);
  assert.equal(stats.totalOrders, 18);
  assert.equal(stats.productsCount, 2);
  assert.equal(stats.lowStockCount, 1);
  assert.deepEqual(stats.topProducts.map(item => [item.code, item.quantity]), [['AHF-BUTTER', 5], ['AHF-OIL', 2]]);
  assert.equal(stats.days.at(-1).amount, 450);
});

test('dashboard does not count payments outside the seven-day window as current revenue', () => {
  const stats = buildAdminDashboard({
    orders: [sampleOrders[2]],
    now,
    inventory: [],
    materials: []
  });
  assert.equal(stats.revenue7d, 0);
  assert.equal(stats.verifiedOrders7d, 0);
});
