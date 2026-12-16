import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { FALLBACK_PACKAGES, FALLBACK_PRODUCTS, resolvePackages, resolveProducts } from '../client/src/data/catalog-fallback.js';
import { price } from '../client/src/lib/utils.js';

const productNames = [
  'Kids Hair Oil',
  'Hair Oil',
  'Treatment Oil',
  'Hair Cleanser + Treatment',
  'Herbal Powder Hair Mask',
  'Moisturizer Cream',
  'Anti-Dandruff & Hair Growth Oil'
];

test('empty or unavailable API catalogs fall back to the seven public products and packages', () => {
  assert.deepEqual(FALLBACK_PRODUCTS.map(product => product.name), productNames);
  assert.equal(FALLBACK_PACKAGES.length, 7);
  assert.deepEqual(resolveProducts([]), FALLBACK_PRODUCTS);
  assert.deepEqual(resolveProducts(null), FALLBACK_PRODUCTS);
  assert.deepEqual(resolveProducts([{ id: 'disabled', enabled: false }]), FALLBACK_PRODUCTS);
  assert.deepEqual(resolvePackages([]), FALLBACK_PACKAGES);

  for (const product of FALLBACK_PRODUCTS) {
    assert.equal(product.enabled, true);
    assert.ok(product.guideSteps.length, `${product.name} needs visible product-use steps`);
    for (const field of ['stock', 'minimumStock', 'stockUnit', 'available']) {
      assert.equal(field in product, false, `${field} must not be in the public fallback catalog`);
    }
  }
  const apiProducts = [{ code: 'CURRENT', enabled: true }, { code: 'HIDDEN', enabled: false }];
  assert.deepEqual(resolveProducts(apiProducts), [apiProducts[0]]);
});

test('price labels do not invent ETB when the catalog says to ask the shop', () => {
  assert.equal(price({ priceETB: 1200, priceLabel: "Ask for today's price" }), "Ask for today's price");
  assert.equal(price({ priceETB: null, priceLabel: '1200 — currency not confirmed' }), '1200 — currency not confirmed');
});

test('product and guide cards use the image drop folder and keep a visible empty photo box', () => {
  const components = readFileSync(new URL('../client/src/components/Products.jsx', import.meta.url), 'utf8');
  const home = readFileSync(new URL('../client/src/pages/Home.jsx', import.meta.url), 'utf8');
  const shop = readFileSync(new URL('../client/src/pages/Shop.jsx', import.meta.url), 'utf8');
  const guide = readFileSync(new URL('../client/src/pages/Guide.jsx', import.meta.url), 'utf8');
  const folder = new URL('../client/public/images/products/README.md', import.meta.url);
  assert.ok(existsSync(folder), 'Image drop folder README should be tracked');
  const readme = readFileSync(folder, 'utf8');
  assert.match(components, /images\/products\/\$\{code\}\.jpg/);
  assert.match(components, /Product photo not yet provided/);
  assert.match(home, /products\.map\(product => <HomeProduct/);
  assert.match(shop, /shown\.map\(product => <ShopProduct/);
  assert.match(guide, /shown\.map\(item/);
  for (const product of FALLBACK_PRODUCTS) assert.ok(readme.includes(`${product.code.toLowerCase()}.jpg`), `Missing image filename for ${product.code}`);
});
