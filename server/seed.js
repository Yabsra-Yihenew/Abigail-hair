import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { getConfig, validateConfig } from './config.js';
import { createStore } from './store.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = async file => JSON.parse(await fs.readFile(path.join(here, 'data', file), 'utf8'));

const catalogTextFields = ['code', 'name', 'category', 'description', 'shortDescription', 'image', 'imageUrl', 'priceETB', 'priceLabel', 'size', 'guide', 'guideTitle', 'guideSteps', 'guideNote', 'instructions', 'youtubeUrl', 'guideSource', 'verifiedNotes'];
const retiredCatalogIds = new Set(['demo-ahf-butter']);
const retiredPackageIds = ['pkg-kids', 'pkg-dry'];

async function migrateCatalogV2(store, data) {
  if (await store.get('meta', 'catalog-v2')) return;
  for (const product of data.products) {
    const existing = await store.get('products', product.id);
    if (!existing) {
      await store.insertIfMissing('products', product);
      continue;
    }
    const updated = { ...existing };
    for (const field of catalogTextFields) updated[field] = product[field];
    if (existing.enabled === undefined || existing.enabled === null || retiredCatalogIds.has(product.id)) updated.enabled = product.enabled;
    if (existing.stock === undefined) updated.stock = product.stock ?? null;
    if (existing.minimumStock === undefined) updated.minimumStock = product.minimumStock ?? null;
    if (existing.stockUnit === undefined) updated.stockUnit = product.stockUnit || 'units';
    await store.put('products', updated);
  }
  const currentPackageIds = new Set(data.packages.map(pkg => pkg.id));
  for (const pkg of data.packages) {
    const existing = await store.get('packages', pkg.id);
    if (!existing) {
      await store.insertIfMissing('packages', pkg);
      continue;
    }
    await store.put('packages', { ...existing, ...pkg, enabled: existing.enabled ?? pkg.enabled });
  }
  for (const id of retiredPackageIds) {
    if (currentPackageIds.has(id)) continue;
    const existing = await store.get('packages', id);
    if (existing) await store.put('packages', { ...existing, enabled: false });
  }
  await store.put('meta', { id: 'catalog-v2', value: true });
}

async function migrateCatalogV3(store, data) {
  if (await store.get('meta', 'catalog-v3')) return;
  for (const product of data.products) {
    const existing = await store.get('products', product.id);
    if (!existing) {
      await store.insertIfMissing('products', product);
      continue;
    }
    const updated = { ...existing };
    for (const field of catalogTextFields) updated[field] = product[field];
    if (existing.enabled === undefined || existing.enabled === null || retiredCatalogIds.has(product.id)) updated.enabled = product.enabled;
    if (existing.stock === undefined) updated.stock = product.stock ?? null;
    if (existing.minimumStock === undefined) updated.minimumStock = product.minimumStock ?? null;
    if (existing.stockUnit === undefined) updated.stockUnit = product.stockUnit || 'units';
    await store.put('products', updated);
  }
  for (const pkg of data.packages) {
    const existing = await store.get('packages', pkg.id);
    if (!existing) {
      await store.insertIfMissing('packages', pkg);
      continue;
    }
    await store.put('packages', { ...existing, ...pkg, enabled: existing.enabled ?? pkg.enabled });
  }
  await store.put('meta', { id: 'catalog-v3', value: true });
}

async function migrateCatalogSources(store, data, marker) {
  if (await store.get('meta', marker)) return;
  for (const product of data.products) {
    const existing = await store.get('products', product.id);
    if (!existing) {
      await store.insertIfMissing('products', product);
      continue;
    }
    if (!Array.isArray(product.guideSources)) continue;
    await store.put('products', { ...existing, guideSource: product.guideSource || '', guideSources: product.guideSources });
  }
  await store.put('meta', { id: marker, value: true });
}

export async function seedCatalog(store, { force = false, samples = false } = {}) {
  const data = await read('seed.json');
  const marker = await store.get('meta', 'catalog-v1');
  if (force || !marker) {
    for (const product of data.products) await store.insertIfMissing('products', product);
    for (const pkg of data.packages) await store.insertIfMissing('packages', pkg);
    if (!marker) await store.put('meta', { id: 'catalog-v1', value: true });
  }
  await migrateCatalogV2(store, data);
  await migrateCatalogV3(store, data);
  await migrateCatalogSources(store, data, 'catalog-v4');
  await migrateCatalogSources(store, data, 'catalog-v5');
  if (samples && !(await store.get('meta', 'sample-materials-v1'))) {
    for (const material of await read('sample-materials.json')) await store.insertIfMissing('materials', material);
    await store.put('meta', { id: 'sample-materials-v1', value: true });
  }
}

export async function provisionStaff(store, staff) {
  if (!staff) return null;
  const username = staff.username.toLowerCase();
  const existing = await store.find('users', 'username', username);
  if (existing) return existing;
  return store.put('users', { username, name: staff.name, role: 'owner', passwordHash: await bcrypt.hash(staff.password, 12) });
}

async function run() {
  const config = getConfig();
  if (!config.mongoUri) { console.error('Set MONGODB_URI before running seed or staff:create.'); process.exitCode = 1; return; }
  validateConfig(config);
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 });
  try {
    const store = createStore('mongo');
    if (!process.argv.includes('--staff-only')) await seedCatalog(store, { force: true, samples: config.sampleMaterials });
    if (config.staff) { await provisionStaff(store, config.staff); console.log('Staff account is ready (existing accounts are not overwritten).'); }
    else if (process.argv.includes('--staff-only')) { console.error('Set STAFF_USERNAME and STAFF_PASSWORD to provision a staff account.'); process.exitCode = 1; }
    else console.log('Catalog seed complete.');
  } finally { await mongoose.disconnect(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run().catch(error => { console.error(error.message); process.exitCode = 1; });
