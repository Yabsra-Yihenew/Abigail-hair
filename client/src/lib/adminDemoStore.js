import { DEFAULT_TELEGRAM_BOT_SETTINGS } from '../../../shared/telegramBot.js';

export const ADMIN_DEMO_STORAGE_KEY = 'ahf_admin_demo_v2';

const DEFAULT_DATA = {
  telegramBot: { ...DEFAULT_TELEGRAM_BOT_SETTINGS },
  products: [
    { id: 'demo-product-kids-oil', name: 'Kids Hair Oil', code: 'DEMO-KIDS-OIL', category: 'Oils', priceETB: null, priceLabel: '1500 · currency unconfirmed', stock: 18, minimumStock: 5, stockUnit: 'bottles', enabled: true },
    { id: 'demo-product-treatment-oil', name: 'Treatment Oil', code: 'DEMO-TREATMENT-OIL', category: 'Treatments', priceETB: 1200, priceLabel: '', stock: 4, minimumStock: 6, stockUnit: 'bottles', enabled: true },
    { id: 'demo-product-hair-mask', name: 'Herbal Powder Hair Mask', code: 'DEMO-HAIR-MASK', category: 'Treatments', priceETB: 1200, priceLabel: '', stock: 15, minimumStock: 5, stockUnit: 'packs', enabled: true },
    { id: 'demo-product-cream', name: 'Moisturizer Cream', code: 'DEMO-CREAM', category: 'Moisturize', priceETB: 1500, priceLabel: '', stock: 0, minimumStock: 4, stockUnit: 'jars', enabled: true },
    { id: 'demo-product-butter', name: 'Sample Hair Butter', code: 'DEMO-BUTTER', category: 'Moisturize', priceETB: null, priceLabel: 'Sample · not for sale', stock: 2, minimumStock: 3, stockUnit: 'jars', enabled: false }
  ],
  materials: [
    { id: 'demo-material-bottles', name: 'Example bottles', category: 'Packaging', quantity: 20, minimumStock: 10, unit: 'pieces', supplier: 'Sample supplier', demoExample: true },
    { id: 'demo-material-labels', name: 'Example labels', category: 'Packaging', quantity: 4, minimumStock: 8, unit: 'sheets', supplier: 'Sample supplier', demoExample: true },
    { id: 'demo-material-base', name: 'Example base oil', category: 'Ingredients', quantity: 3, minimumStock: 2, unit: 'litres', supplier: 'Sample supplier', demoExample: true }
  ],
  staff: [
    { id: 'demo-owner', name: 'Shop owner', username: 'owner', role: 'owner', enabled: true },
    { id: 'demo-staff', name: 'Staff member', username: 'staff', role: 'staff', enabled: true }
  ],
  orders: [
    { id: 'DEMO-1042', customer: 'Sample Customer A', items: 'Kids Hair Oil × 1', totalETB: 850, status: 'Payment submitted', paymentMethod: 'bank', createdAt: '14 Dec · 11:39 AM' },
    { id: 'DEMO-1043', customer: 'Sample Customer B', items: 'Treatment Oil × 2', totalETB: 2400, status: 'Payment submitted', paymentMethod: 'telebirr', createdAt: '14 Dec · 11:37 AM' },
    { id: 'DEMO-1044', customer: 'Sample Customer C', items: 'Herbal Powder Hair Mask × 1', totalETB: 1200, status: 'Preparing', paymentMethod: 'bank', createdAt: '13 Dec · 4:12 PM' }
  ],
  payments: [
    { id: 'DEMO-PAY-1042', orderId: 'DEMO-1042', customer: 'Sample Customer A', amountETB: 850, paymentMethod: 'bank', referenceNumber: 'DEMO-1042', status: 'submitted', proofPath: '/demo-payment-bank.svg', createdAt: '14 Dec · 11:39 AM' },
    { id: 'DEMO-PAY-1043', orderId: 'DEMO-1043', customer: 'Sample Customer B', amountETB: 2400, paymentMethod: 'telebirr', referenceNumber: 'DEMO-1043', status: 'submitted', proofPath: '/demo-payment-telebirr.svg', createdAt: '14 Dec · 11:37 AM' },
    { id: 'DEMO-PAY-1044', orderId: 'DEMO-1044', customer: 'Sample Customer C', amountETB: 1200, paymentMethod: 'bank', referenceNumber: 'DEMO-1044', status: 'approved', proofPath: '/demo-payment-verified.svg', createdAt: '13 Dec · 4:12 PM' }
  ]
};

const clone = value => JSON.parse(JSON.stringify(value));

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  try { return globalThis.localStorage; } catch { return null; }
}

export function createAdminDemoData() { return clone(DEFAULT_DATA); }

function migrateDemoData(data) {
  const withBotSettings = {
    ...data,
    telegramBot: data.telegramBot && typeof data.telegramBot === 'object' && !Array.isArray(data.telegramBot)
      ? { ...DEFAULT_TELEGRAM_BOT_SETTINGS, ...data.telegramBot }
      : { ...DEFAULT_TELEGRAM_BOT_SETTINGS }
  };
  const withStaff = Array.isArray(withBotSettings.staff) ? withBotSettings.staff : clone(DEFAULT_DATA.staff);
  const verifiedExample = DEFAULT_DATA.payments.find(payment => payment.id === 'DEMO-PAY-1044');
  const payments = withBotSettings.payments.map(payment => ['DEMO-PAY-1042', 'DEMO-PAY-1043'].includes(payment.id) && !payment.referenceNumber
    ? { ...payment, referenceNumber: payment.orderId }
    : payment);
  if (withBotSettings.orders.some(order => order.id === verifiedExample.orderId) && !payments.some(payment => payment.id === verifiedExample.id)) {
    payments.push(clone(verifiedExample));
  }
  return payments.some((payment, index) => payment !== withBotSettings.payments[index]) || payments.length !== withBotSettings.payments.length
    ? { ...withBotSettings, staff: withStaff, payments }
    : { ...withBotSettings, staff: withStaff };
}

export function readAdminDemoData(storage) {
  try {
    const target = resolveStorage(storage);
    const raw = target?.getItem(ADMIN_DEMO_STORAGE_KEY);
    if (!raw) return createAdminDemoData();
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.products) || !Array.isArray(data.materials) || !Array.isArray(data.orders) || !Array.isArray(data.payments)) return createAdminDemoData();
    return migrateDemoData(data);
  } catch {
    return createAdminDemoData();
  }
}

export function writeAdminDemoData(data, storage) {
  try {
    const target = resolveStorage(storage);
    if (!target) return false;
    target.setItem(ADMIN_DEMO_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function resetAdminDemoData(storage) {
  const data = createAdminDemoData();
  writeAdminDemoData(data, storage);
  return data;
}
