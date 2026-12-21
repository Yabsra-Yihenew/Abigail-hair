import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const guide = read('client/src/pages/Guide.jsx');
const products = read('client/src/components/Products.jsx');
const main = read('client/src/main.jsx');
const css = read('client/src/styles/card-layout.css');

test('Shop and How to Use grids use equal rows and original contained product media', () => {
  assert.match(css, /\.shop-page \.shop-results \.product-grid,[\s\S]*?\.guide-page \.guide-grid\s*\{[^}]*grid-auto-rows: 1fr/s);
  assert.match(css, /\.guide-page \.guide-grid\s*\{\s*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/);
  assert.match(css, /height: 230px;/);
  assert.doesNotMatch(css, /aspect-ratio: 4 \/ 5/);
  assert.match(css, /\.shop-page \.shop-results \.product-art \.product-image-slot > img\s*\{[^}]*object-fit: contain;/s);
  assert.match(css, /\.guide-page \.guide-card \.guide-photo img\s*\{[^}]*object-fit: contain;/s);
  assert.match(css, /\.guide-page \.guide-package-card \.guide-photo img\s*\{[^}]*object-fit: cover;/s);
  assert.match(css, /\.guide-page \.guide-card-copy\s*\{\s*min-height: 282px;/);
});

test('Home Add to bag and the product-detail TikTok action are green', () => {
  assert.match(css, /\.home-add-button\s*\{[^}]*background: var\(--green\);[^}]*color: #fffefa;/s);
  assert.match(css, /\.guide-modal \.guide-detail-actions \.guide-tiktok\s*\{[^}]*background: var\(--green\);[^}]*color: #fffefa;/s);
  assert.match(css, /\.guide-modal \.guide-detail-actions \.guide-tiktok svg\s*\{[^}]*fill: currentColor/s);
});

test('How to Use includes package cards and working product-guide destinations', () => {
  assert.match(guide, /id="package-guide-grid"/);
  assert.match(guide, /guidePackages\.map\(pkg => <PackageGuideCard/);
  assert.match(guide, /className="guide-card guide-package-card"/);
  assert.match(guide, /className="guide-package-product"/);
  assert.match(guide, /viewMore\(includedProduct\)/);
  assert.match(products, /export function PackageImageSlot/);
  assert.match(main, /import '\.\/styles\/card-layout\.css';/);
});
