export const ADMIN_DEMO_STORAGE_KEY = 'ahf_admin_demo_v1';

const DEFAULT_DATA = {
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
  orders: [
    { id: 'DEMO-1042', customer: 'Sample Customer A', items: 'Kids Hair Oil × 1', totalETB: null, status: 'Needs review' },
    { id: 'DEMO-1043', customer: 'Sample Customer B', items: 'Treatment Oil × 2', totalETB: 2400, status: 'Awaiting payment' },
    { id: 'DEMO-1044', customer: 'Sample Customer C', items: 'Herbal Powder Hair Mask × 1', totalETB: 1200, status: 'Preparing' }
  ]
};

const clone = value => JSON.parse(JSON.stringify(value));

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  try { return globalThis.localStorage; } catch { return null; }
}

export function createAdminDemoData() { return clone(DEFAULT_DATA); }

export function readAdminDemoData(storage) {
  try {
    const target = resolveStorage(storage);
    const raw = target?.getItem(ADMIN_DEMO_STORAGE_KEY);
    if (!raw) return createAdminDemoData();
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.products) || !Array.isArray(data.materials) || !Array.isArray(data.orders)) return createAdminDemoData();
    return data;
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
