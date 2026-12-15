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

export async function seedCatalog(store, { force = false, samples = false } = {}) {
  const data = await read('seed.json');
  const marker = await store.get('meta', 'catalog-v1');
  if (force || !marker) {
    for (const product of data.products) await store.insertIfMissing('products', product);
    for (const pkg of data.packages) await store.insertIfMissing('packages', pkg);
    if (!marker) await store.put('meta', { id: 'catalog-v1', value: true });
  }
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
