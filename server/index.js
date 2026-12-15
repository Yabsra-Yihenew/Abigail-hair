import 'dotenv/config';
import mongoose from 'mongoose';
import { getConfig, validateConfig } from './config.js';
import { createStore } from './store.js';
import { createApp } from './app.js';
import { provisionStaff, seedCatalog } from './seed.js';

const config = getConfig();
validateConfig(config);
if (config.mode === 'mongo') await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 });
const store = createStore(config.mode);
if (config.autoSeed) await seedCatalog(store, { samples: config.sampleMaterials });
await provisionStaff(store, config.staff);
const app = createApp({ store, config });
const server = app.listen(config.port, '0.0.0.0', () => console.log(`Abigail Hair Food API listening on 0.0.0.0:${config.port} (${store.mode} database)`));

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(async () => { if (mongoose.connection.readyState) await mongoose.disconnect(); process.exit(0); }));
