import mongoose from 'mongoose';

const options = { versionKey: false, timestamps: true };
const base = { id: { type: String, required: true, unique: true } };
const packageItem = new mongoose.Schema({ code: { type: String, required: true }, quantity: { type: Number, required: true, min: 1, max: 20 } }, { _id: false });

const productSchema = new mongoose.Schema({
  ...base, code: { type: String, required: true, unique: true, uppercase: true }, name: { type: String, required: true }, category: { type: String, required: true },
  description: String, shortDescription: String, image: String, imageUrl: String, priceETB: { type: Number, default: null }, priceLabel: String, size: String,
  guide: String, guideTitle: String, guideSteps: [String], guideNote: String, instructions: String, youtubeUrl: String, guideSource: String, guideSources: [String], verifiedNotes: String,
  enabled: { type: Boolean, default: true }, stock: { type: Number, default: null }, minimumStock: { type: Number, default: null }, stockUnit: { type: String, default: 'units' }
}, options);

const packageSchema = new mongoose.Schema({
  ...base, name: { type: String, required: true }, nameAm: String, label: String, labelAm: String, note: String, noteAm: String,
  items: { type: [packageItem], required: true }, enabled: { type: Boolean, default: true }
}, options);

const materialSchema = new mongoose.Schema({
  ...base, name: { type: String, required: true }, category: String, description: String, quantity: { type: Number, default: null }, unit: String,
  supplier: String, minimumStock: { type: Number, default: null }, demoExample: { type: Boolean, default: false }
}, options);

const userSchema = new mongoose.Schema({
  ...base, username: { type: String, required: true, unique: true, lowercase: true, trim: true }, name: String,
  passwordHash: { type: String, required: true }, role: { type: String, enum: ['owner', 'staff'], default: 'owner' }, enabled: { type: Boolean, default: true }, credentialVersion: { type: Number, default: 0, min: 0 }
}, options);

const channelPostSchema = new mongoose.Schema({
  ...base, title: { type: String, required: true, maxlength: 100 }, body: { type: String, required: true, maxlength: 3000 },
  imageUrl: { type: String, default: '' }, status: { type: String, enum: ['draft'], default: 'draft' }, createdBy: { type: String, default: '' }
}, options);

const orderLine = new mongoose.Schema({
  productId: { type: String, required: true }, code: { type: String, required: true }, name: { type: String, required: true },
  quantity: { type: Number, required: true, min: 1, max: 20 }
}, { _id: false });

const orderSchema = new mongoose.Schema({
  ...base, accessTokenHash: { type: String, required: true, unique: true, index: true },
  customer: { name: { type: String, required: true }, phone: { type: String, required: true } },
  items: { type: [orderLine], required: true }, totalETB: { type: Number, default: null, min: 0 },
  paymentInstructions: { type: String, default: '' },
  status: { type: String, enum: ['pending_review', 'awaiting_payment', 'payment_submitted', 'paid', 'processing', 'ready', 'completed', 'cancelled'], default: 'pending_review' },
  adminNote: { type: String, default: '' }
}, options);

const paymentSchema = new mongoose.Schema({
  ...base, orderId: { type: String, required: true, index: true }, fileId: { type: String, required: true },
  mimeType: { type: String, required: true, enum: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] },
  originalName: { type: String, required: true, maxlength: 120 }, size: { type: Number, required: true, min: 1, max: 5 * 1024 * 1024 },
  amountETB: { type: Number, default: null, min: 0 },
  paymentMethod: { type: String, enum: ['bank', 'telebirr', 'unknown'], default: 'unknown' },
  status: { type: String, enum: ['submitted', 'approved', 'rejected'], default: 'submitted' },
  rejectionReason: { type: String, default: '' }, reviewedAt: { type: Date, default: null }
}, options);

const metaSchema = new mongoose.Schema({ ...base, value: mongoose.Schema.Types.Mixed }, options);

export const models = {
  products: mongoose.models.Product || mongoose.model('Product', productSchema),
  packages: mongoose.models.Package || mongoose.model('Package', packageSchema),
  materials: mongoose.models.Material || mongoose.model('Material', materialSchema),
  users: mongoose.models.User || mongoose.model('User', userSchema),
  posts: mongoose.models.ChannelPost || mongoose.model('ChannelPost', channelPostSchema),
  orders: mongoose.models.Order || mongoose.model('Order', orderSchema),
  payments: mongoose.models.Payment || mongoose.model('Payment', paymentSchema),
  meta: mongoose.models.Meta || mongoose.model('Meta', metaSchema)
};
