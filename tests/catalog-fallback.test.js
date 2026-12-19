import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { FALLBACK_PACKAGES, FALLBACK_PRODUCTS, resolvePackages, resolveProducts } from '../client/src/data/catalog-fallback.js';
import { HOME_HERO_IMAGE, PRODUCT_IMAGE_PATHS, bundledProductImage, confirmedProductSize } from '../client/src/data/product-images.js';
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

test('product and guide cards use the exact bundled image manifest and keep an empty photo box fallback', () => {
  const components = readFileSync(new URL('../client/src/components/Products.jsx', import.meta.url), 'utf8');
  const home = readFileSync(new URL('../client/src/pages/Home.jsx', import.meta.url), 'utf8');
  const shop = readFileSync(new URL('../client/src/pages/Shop.jsx', import.meta.url), 'utf8');
  const guide = readFileSync(new URL('../client/src/pages/Guide.jsx', import.meta.url), 'utf8');
  const folder = new URL('../client/public/images/products/README.md', import.meta.url);
  assert.ok(existsSync(folder), 'Image asset README should be tracked');
  const readme = readFileSync(folder, 'utf8');
  assert.match(components, /bundledProductImage/);
  assert.doesNotMatch(components, /images\/products\/\$\{code\}\.jpg/);
  assert.match(components, /Product photo not yet provided/);
  assert.match(home, /homeProducts\.map\(product => <HomeProduct/);
  assert.match(shop, /shown\.map\(product => <ShopProduct/);
  assert.match(guide, /shown\.map\(item/);

  for (const product of FALLBACK_PRODUCTS) {
    const imagePath = PRODUCT_IMAGE_PATHS[product.code];
    assert.ok(imagePath, `Missing bundled image manifest entry for ${product.code}`);
    assert.equal(bundledProductImage(product), imagePath);
    assert.ok(existsSync(new URL(`../client/public${imagePath}`, import.meta.url)), `Missing image file for ${product.code}: ${imagePath}`);
    assert.ok(readme.includes(imagePath.split('/').pop()), `README missing ${imagePath}`);
  }
  assert.ok(existsSync(new URL(`../client/public${HOME_HERO_IMAGE}`, import.meta.url)), 'Hero image should exist');
});

test('size labels never guess when catalog and supplied photo evidence conflict', () => {
  assert.equal(confirmedProductSize({ code: 'AHF-KIDS-OIL', size: '400 ml' }), '400 ml');
  assert.equal(confirmedProductSize({ code: 'AHF-OIL', size: '400 ml' }), '');
  assert.equal(confirmedProductSize({ code: 'AHF-OIL', size: '500 ml' }), '500 ml');
  assert.equal(confirmedProductSize({ code: 'AHF-CLEANSER', size: '700 g' }), '');
  assert.equal(confirmedProductSize({ code: 'AHF-CREAM', size: '' }), '');
});
