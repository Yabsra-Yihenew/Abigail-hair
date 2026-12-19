import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const home = read('client/src/pages/Home.jsx');
const storefrontUpdates = read('client/src/styles/storefront-updates.css');
const products = read('client/src/components/Products.jsx');
const shop = read('client/src/pages/Shop.jsx');
const translations = JSON.parse(read('client/src/translations.json'));

test('homepage limits products and packages and exposes visible shop destinations', () => {
  assert.match(home, /products\.slice\(0, 4\)/);
  assert.match(home, /<PackageGrid limit=\{4\}\/>/);
  assert.match(home, /home-section-more[\s\S]*?to="\/shop"[\s\S]*?Show more/);
  assert.match(home, /home-package-more[\s\S]*?to="\/shop#packages"[\s\S]*?Show more/);
  assert.match(shop, /<PackageGrid\/>/);
});

test('home and package cards use the existing cart workflow and size badges replace codes', () => {
  assert.match(products, /add\(product\.code\)/);
  assert.match(products, /addPackage\(pkg\)/);
  assert.match(products, /home-add-button/);
  assert.match(products, /home-product-size/);
  assert.match(products, /product-size/);
  assert.match(products, /Size not confirmed/);
  assert.doesNotMatch(products, /home-product-code|product-code\}/);
  assert.match(products, /PackageImageSlot/);
  assert.doesNotMatch(products, /package-tile/);
});

test('hero and service strip use the uploaded hero asset and requested Shop now actions', () => {
  assert.match(home, /src=\{HOME_HERO_IMAGE\}/);
  assert.match(home, /button button-dark hero-collection-button/);
  assert.match(home, /hero-collection-button[\s\S]*?<Icon name="arrow"\/><T>Shop now<\/T>/);
  assert.match(home, /store-service-strip[\s\S]*?<Icon name="shop"\/><span><b><T>Shop now<\/T>/);
  assert.doesNotMatch(home, /<T>Browse the collection<\/T>/);
  assert.match(home, /to="\/shop"/);
  assert.ok(translations['Shop now']);
  assert.match(home, /hero-actions[\s\S]*?button button-light[\s\S]*?<T>How to use<\/T>/);
});

test('home visual updates keep the hero accents, compact question form, and smaller wordmarks', () => {
  assert.match(storefrontUpdates, /\.store-hero \.hero-shortcuts a\s*\{[^}]*text-decoration: underline;[^}]*text-decoration-color: #b7d7a8;/s);
  assert.match(storefrontUpdates, /\.home-page \.faq-section > \.quick-question\s*\{[^}]*max-width: 860px;[^}]*margin: 24px auto 0;/s);
  assert.match(storefrontUpdates, /\.home-page \.faq-section > \.quick-question textarea\s*\{[^}]*min-height: 90px;/s);
  assert.match(storefrontUpdates, /\.wordmark-logo\s*\{[^}]*width: 88px;[^}]*height: 56px;/s);
  assert.match(storefrontUpdates, /@media \(max-width: 760px\)[\s\S]*?\.wordmark-logo \{ width: 56px; height: 36px; \}/);
});
