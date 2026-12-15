import crypto from 'node:crypto';
import mongoose from 'mongoose';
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
  const files = new Map();
  const bucket = () => {
    if (!mongoose.connection.db) throw new Error('MongoDB must be connected before using file storage.');
    return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'paymentProofs' });
  };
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
    async listBy(name, field, value) {
      if (mode === 'mongo') return (await model(name).find({ [field]: value }).sort({ createdAt: 1, _id: 1 }).lean()).map(clean);
      return [...maps[name].values()].filter(item => item[field] === value).map(clean);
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
    },
    async saveFile({ buffer, filename, metadata = {} }) {
      if (mode !== 'mongo') {
        const id = crypto.randomUUID();
        files.set(id, { buffer: Buffer.from(buffer), filename, metadata: clone(metadata) });
        return id;
      }
      const stream = bucket().openUploadStream(filename, { metadata });
      await new Promise((resolve, reject) => {
        stream.once('error', reject);
        stream.once('finish', resolve);
        stream.end(buffer);
      });
      return stream.id.toString();
    },
    async readFile(id) {
      if (mode !== 'mongo') {
        const file = files.get(id);
        return file ? Buffer.from(file.buffer) : null;
      }
      let objectId;
      try { objectId = new mongoose.mongo.ObjectId(id); } catch { return null; }
      const chunks = [];
      try {
        await new Promise((resolve, reject) => {
          const stream = bucket().openDownloadStream(objectId);
          stream.on('data', chunk => chunks.push(chunk));
          stream.once('error', reject);
          stream.once('end', resolve);
        });
        return Buffer.concat(chunks);
      } catch (error) {
        if (error?.code === 'ENOENT' || error?.code === 26) return null;
        throw error;
      }
    },
    async deleteFile(id) {
      if (mode !== 'mongo') return files.delete(id);
      let objectId;
      try { objectId = new mongoose.mongo.ObjectId(id); } catch { return false; }
      try { await bucket().delete(objectId); return true; }
      catch (error) { if (error?.code === 'ENOENT' || error?.code === 26) return false; throw error; }
    }
  };
}
