import { test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createStore } from '../server/store.js';
import { seedCatalog } from '../server/seed.js';

const enabled = process.env.MONGO_TEST === '1';

test('Mongoose persists catalog and staff data in a real MongoDB process', { skip: !enabled, timeout: 120000 }, async () => {
  const server = await MongoMemoryServer.create({ binary: { version: '7.0.14' }, instance: { dbName: 'abigail-test' } });
  try {
    await mongoose.connect(server.getUri(), { serverSelectionTimeoutMS: 10000 });
    const first = createStore('mongo'); await seedCatalog(first); await first.put('materials', { id: 'mongo-material', name: 'Mongo test material', quantity: 2 });
    const second = createStore('mongo'); const products = await second.list('products'); assert.equal(products.length, 8); assert.equal(products.find(product => product.code === 'AHF-OIL').priceETB, null); assert.equal(products.find(product => product.code === 'AHF-OIL').priceLabel, '1200 — currency not confirmed'); assert.equal(products.find(product => product.code === 'AHF-BUTTER').enabled, false);
    const material = await second.get('materials', 'mongo-material'); assert.equal(material.quantity, 2);
    const proofBuffer = Buffer.from('%PDF-1.4 integration proof');
    const proofId = await first.saveFile({ buffer: proofBuffer, filename: 'mongo-proof.pdf', metadata: { test: true } });
    assert.deepEqual(await second.readFile(proofId), proofBuffer); assert.equal(await second.deleteFile(proofId), true); assert.equal(await first.readFile(proofId), null);
    await seedCatalog(second); assert.equal((await second.list('products')).length, 8);
    await second.remove('materials', 'mongo-material'); assert.equal(await first.get('materials', 'mongo-material'), null);
  } finally { await mongoose.disconnect(); await server.stop(); }
});
