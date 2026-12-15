import crypto from 'node:crypto';
import { models } from './models.js';

const clone = value => structuredClone(value);
const clean = doc => {
  if (!doc) return null;
  const value = typeof doc.toObject === 'function' ? doc.toObject({ versionKey: false }) : clone(doc);
  delete value._id;
  delete value.__v;
  return value;
};

export function createStore(mode = 'memory') {
  const maps = Object.fromEntries(Object.keys(models).map(name => [name, new Map()]));
  const model = name => {
    if (!models[name]) throw new Error(`Unknown collection: ${name}`);
    return models[name];
  };
  return {
    mode,
    async list(name) {
      if (mode === 'mongo') return (await model(name).find().sort({ createdAt: 1, _id: 1 }).lean()).map(clean);
      return [...maps[name].values()].map(clean);
    },
    async get(name, id) {
      if (mode === 'mongo') return clean(await model(name).findOne({ id }).lean());
      return clean(maps[name].get(id));
    },
    async find(name, field, value) {
      if (mode === 'mongo') return clean(await model(name).findOne({ [field]: value }).lean());
      return clean([...maps[name].values()].find(item => item[field] === value));
    },
    async put(name, data) {
      const id = data.id || crypto.randomUUID();
      const value = { ...data, id };
      if (mode === 'mongo') return clean(await model(name).findOneAndUpdate({ id }, { $set: value }, { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true }).lean());
      maps[name].set(id, clone(value));
      return clean(value);
    },
    async insertIfMissing(name, data) {
      if (await this.get(name, data.id)) return false;
      if (mode === 'mongo') {
        try { await model(name).create(data); return true; }
        catch (error) { if (error?.code === 11000) return false; throw error; }
      }
      maps[name].set(data.id, clone(data));
      return true;
    },
    async remove(name, id) {
      if (mode === 'mongo') return Boolean(await model(name).findOneAndDelete({ id }));
      return maps[name].delete(id);
    }
  };
}
