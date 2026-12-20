import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FALLBACK_PRODUCTS } from '../client/src/data/catalog-fallback.js';
import { tiktokUrls } from '../client/src/lib/utils.js';
import { createStore } from '../server/store.js';
import { seedCatalog } from '../server/seed.js';

const shared = 'https://vt.tiktok.com/ZSGRnT2G5/';
const cleanser = 'https://vt.tiktok.com/ZSGRW6JcS/';
const cream = 'https://vt.tiktok.com/ZSGRWPnhV/';
const kidsOil = 'https://vt.tiktok.com/ZSGRnnS5Q/';
const hairOil = 'https://vt.tiktok.com/ZSGR7REy5/';
const treatmentOilSources = [shared];
const legacyOil = 'https://www.tiktok.com/@mihertzenebe116/video/7705461968827714834';
const legacyMask = 'https://www.tiktok.com/@mihertzenebe116/video/7703832807683984647';

const byCode = products => Object.fromEntries(products.map(product => [product.code, product]));

test('How to Use products include the supplied TikTok links and retain legacy sources', () => {
  const products = byCode(FALLBACK_PRODUCTS);
  assert.deepEqual(tiktokUrls(products['AHF-CLEANSER']), [cleanser]);
  assert.deepEqual(tiktokUrls(products['AHF-MASK']), [shared, legacyMask]);
  assert.deepEqual(tiktokUrls(products['AHF-OIL']), treatmentOilSources);
  assert.deepEqual(tiktokUrls(products['AHF-CREAM']), [cream]);
  assert.deepEqual(tiktokUrls(products['AHF-KIDS-OIL']), [kidsOil]);
  assert.deepEqual(tiktokUrls(products['AHF-HAIR-OIL']), [hairOil]);
  assert.deepEqual(tiktokUrls(products['AHF-ANTI-DANDRUFF']), [legacyOil]);
});

test('TikTok source helper accepts supplied short links and rejects other hosts', () => {
  assert.deepEqual(tiktokUrls({ guideSources: [cleanser, 'https://example.com/video'], guideSource: cleanser }), [cleanser]);
  assert.deepEqual(tiktokUrls({ guideSource: legacyOil }), [legacyOil]);
  assert.deepEqual(tiktokUrls({ guideSource: 'https://example.com/video' }), []);
});

test('server seed exposes the same guide sources', async () => {
  const store = createStore('memory');
  await seedCatalog(store);
  const products = byCode(await store.list('products'));
  assert.deepEqual(products['AHF-CLEANSER'].guideSources, [cleanser]);
  assert.deepEqual(products['AHF-MASK'].guideSources, [shared]);
  assert.deepEqual(products['AHF-OIL'].guideSources, treatmentOilSources);
  assert.deepEqual(products['AHF-CREAM'].guideSources, [cream]);
  assert.deepEqual(products['AHF-KIDS-OIL'].guideSources, [kidsOil]);
  assert.deepEqual(products['AHF-HAIR-OIL'].guideSources, [hairOil]);
  assert.deepEqual(products['AHF-ANTI-DANDRUFF'].guideSources, [legacyOil]);
});

test('catalog v5 updates guide source lists without resetting inventory state', async () => {
  const store = createStore('memory');
  for (const version of ['catalog-v1', 'catalog-v2', 'catalog-v3', 'catalog-v4']) await store.put('meta', { id: version, value: true });
  await store.put('products', {
    id: 'demo-ahf-oil', code: 'AHF-OIL', name: 'Old Treatment Oil', category: 'Treatments',
    guideSource: 'https://example.com/old', guideSources: ['https://example.com/old'], enabled: false, stock: 13, minimumStock: 3, stockUnit: 'bottles'
  });
  await seedCatalog(store);
  const oil = await store.get('products', 'demo-ahf-oil');
  assert.deepEqual(oil.guideSources, treatmentOilSources);
  assert.equal(oil.guideSource, shared);
  assert.equal(oil.stock, 13);
  assert.equal(oil.minimumStock, 3);
  assert.equal(oil.stockUnit, 'bottles');
  assert.equal(oil.enabled, false);
  assert.equal((await store.get('meta', 'catalog-v5')).value, true);
});
