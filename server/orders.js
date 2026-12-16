import crypto from 'node:crypto';
import { ApiError } from './validation.js';

export const MAX_PAYMENT_PROOF_BYTES = 5 * 1024 * 1024;

export const newOrderToken = () => crypto.randomBytes(32).toString('base64url');
export const hashOrderToken = token => crypto.createHash('sha256').update(String(token || '')).digest('hex');

export function hasOrderToken(order, token) {
  if (!order?.accessTokenHash || typeof token !== 'string' || token.length < 32 || token.length > 100) return false;
  const actual = Buffer.from(hashOrderToken(token), 'hex');
  const expected = Buffer.from(order.accessTokenHash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

const cleanText = (value, max) => String(value ?? '').trim().slice(0, max);

export function validateOrderRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(400, 'invalid_order', 'Enter valid order details.');
  const customer = body.customer && typeof body.customer === 'object' ? body.customer : body;
  const name = cleanText(customer.name, 100);
  const phone = cleanText(customer.phone, 30);
  if (!name) throw new ApiError(400, 'invalid_customer_name', 'Enter your name.');
  if (!/^[+()0-9.\-\s]{7,30}$/.test(phone)) throw new ApiError(400, 'invalid_customer_phone', 'Enter a valid phone number.');
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 30) throw new ApiError(400, 'invalid_order_items', 'Choose between 1 and 30 products.');

  const seen = new Set();
  const items = [];
  for (const entry of body.items) {
    const code = cleanText(entry?.code, 40).toUpperCase();
    const quantity = Number(entry?.quantity ?? entry?.qty);
    if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(code) || !Number.isInteger(quantity) || quantity < 1 || quantity > 20 || seen.has(code)) {
      throw new ApiError(400, 'invalid_order_item', 'Each product must have a valid code and quantity from 1 to 20.');
    }
    seen.add(code);
    items.push({ code, quantity });
  }
  return { customer: { name, phone }, items };
}

export async function snapshotOrderItems(items, store) {
  const snapshot = [];
  for (const item of items) {
    const product = await store.find('products', 'code', item.code);
    if (!product || product.enabled === false) throw new ApiError(400, 'product_unavailable', `${item.code} is no longer available to order.`);
    snapshot.push({ productId: product.id, code: product.code, name: product.name, quantity: item.quantity });
  }
  return snapshot;
}

export function parsePositiveAmount(value, { optional = false } = {}) {
  if ((value === null || value === undefined || value === '') && optional) return null;
  if (typeof value === 'boolean' || (typeof value !== 'string' && typeof value !== 'number')) throw new ApiError(400, 'invalid_amount', 'Enter a valid amount in ETB.');
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) throw new ApiError(400, 'invalid_amount', 'Enter a valid positive amount in ETB.');
  return Math.round(amount * 100) / 100;
}

const allowedTypes = {
  'image/jpeg': { extension: 'jpg', matches: buffer => buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff },
  'image/png': { extension: 'png', matches: buffer => buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/webp': { extension: 'webp', matches: buffer => buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP' },
  'application/pdf': { extension: 'pdf', matches: buffer => buffer.length >= 5 && buffer.toString('ascii', 0, 5) === '%PDF-' }
};

export function validatePaymentMethod(value) {
  if (value === undefined || value === null || value === '') return 'unknown';
  const method = String(value).trim().toLowerCase();
  if (!['bank', 'telebirr'].includes(method)) throw new ApiError(400, 'invalid_payment_method', 'Choose bank transfer or Telebirr.');
  return method;
}

export function paymentProofType(mimeType) { return allowedTypes[mimeType] || null; }

export function validatePaymentProof(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || !file.buffer.length) throw new ApiError(400, 'payment_proof_required', 'Choose a payment receipt or screenshot to upload.');
  if (file.size > MAX_PAYMENT_PROOF_BYTES) throw new ApiError(413, 'payment_proof_too_large', 'Payment proof must be 5 MB or smaller.');
  const type = paymentProofType(file.mimetype);
  if (!type || !type.matches(file.buffer)) throw new ApiError(400, 'invalid_payment_proof', 'Upload a valid JPG, PNG, WebP image, or PDF receipt.');
  return type;
}

export function publicOrder(order, payments = []) {
  return {
    id: order.id,
    customer: order.customer,
    items: order.items,
    totalETB: order.totalETB ?? null,
    paymentInstructions: order.paymentInstructions || '',
    status: order.status,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    payments: payments.map(payment => ({
      id: payment.id,
      amountETB: payment.amountETB ?? null,
      paymentMethod: payment.paymentMethod || 'unknown',
      status: payment.status,
      rejectionReason: payment.status === 'rejected' ? payment.rejectionReason || '' : '',
      mimeType: payment.mimeType,
      createdAt: payment.createdAt
    }))
  };
}

export function adminOrder(order, payments = []) {
  return {
    ...publicOrder(order, payments),
    adminNote: order.adminNote || '',
    payments: payments.map(payment => ({
      id: payment.id,
      amountETB: payment.amountETB ?? null,
      paymentMethod: payment.paymentMethod || 'unknown',
      status: payment.status,
      rejectionReason: payment.rejectionReason || '',
      mimeType: payment.mimeType,
      originalName: payment.originalName,
      size: payment.size,
      createdAt: payment.createdAt,
      reviewedAt: payment.reviewedAt || null,
      proofUrl: `/api/orders/${encodeURIComponent(order.id)}/payments/${encodeURIComponent(payment.id)}/proof`
    }))
  };
}
