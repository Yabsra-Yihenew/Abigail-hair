export class ApiError extends Error {
  constructor(status, code, message = code) { super(message); this.status = status; this.code = code; }
}

const text = (value, max = 1000) => String(value ?? '').trim().slice(0, max);
const required = (value, code, max) => { const result = text(value, max); if (!result) throw new ApiError(400, code, `A valid ${code.replaceAll('_', ' ')} is required.`); return result; };
const nullable = (value, { integer = false, max = Infinity } = {}) => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'boolean' || (typeof value !== 'string' && typeof value !== 'number')) throw new ApiError(400, 'invalid_number', 'Enter a valid non-negative number.');
  const result = Number(value);
  if (!Number.isFinite(result) || result < 0 || result > max || (integer && !Number.isInteger(result))) throw new ApiError(400, 'invalid_number', integer ? 'Enter a whole non-negative number.' : 'Enter a valid non-negative number.');
  return result;
};
const boolean = (value, fallback = true) => typeof value === 'boolean' ? value : fallback;
const list = value => Array.isArray(value) ? value.filter(x => typeof x === 'string').map(x => text(x, 500)).filter(Boolean).slice(0, 100) : [];

export function safeImage(value) {
  const raw = text(value, 500);
  if (!raw) return '';
  const local = raw.startsWith('/') ? raw.slice(1) : raw;
  if (/^assets\/[A-Za-z0-9._/-]+$/.test(local) && !local.includes('..')) return local;
  if (/^https:\/\//i.test(raw)) {
    try { const url = new URL(raw); if (url.protocol === 'https:' && !url.username && !url.password) return raw; } catch {}
  }
  return '';
}

export function safeWeb(value) {
  const raw = text(value, 500);
  if (!raw) return '';
  try { const url = new URL(raw); if (url.protocol === 'https:' && !url.username && !url.password) return raw; } catch {}
  return '';
}

export function validateProduct(value = {}, existing = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400, 'invalid_inventory_item', 'Invalid product.');
  const code = required(value.code ?? existing.code, 'product_code', 40).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(code)) throw new ApiError(400, 'invalid_product_code', 'Use letters, numbers, hyphens or underscores in the product code.');
  const name = required(value.name ?? existing.name, 'product_name', 120);
  const category = required(value.category ?? existing.category, 'category', 80);
  const imageUrl = value.imageUrl === undefined ? (existing.imageUrl || '') : safeImage(value.imageUrl);
  if (value.imageUrl && !imageUrl) throw new ApiError(400, 'invalid_image', 'Use an HTTPS image link or a local assets/ path.');
  const guideSource = value.guideSource === undefined ? (existing.guideSource || '') : safeWeb(value.guideSource);
  const youtubeUrl = value.youtubeUrl === undefined ? (existing.youtubeUrl || '') : safeWeb(value.youtubeUrl);
  if (value.guideSource && !guideSource) throw new ApiError(400, 'invalid_source', 'Use an HTTPS source link.');
  if (value.youtubeUrl && (!youtubeUrl || !/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(youtubeUrl))) throw new ApiError(400, 'invalid_video', 'Enter a valid YouTube link or leave it blank.');
  const instructions = value.instructions === undefined ? (existing.instructions || '') : text(value.instructions, 4000);
  return {
    ...(existing.id ? { id: existing.id } : {}), code, name, category,
    description: value.description === undefined ? (existing.description || '') : text(value.description, 2000),
    shortDescription: value.shortDescription === undefined ? (existing.shortDescription || '') : text(value.shortDescription, 500),
    image: value.image === undefined ? (existing.image || '') : text(value.image, 30), imageUrl,
    priceETB: value.priceETB === undefined ? (existing.priceETB ?? null) : nullable(value.priceETB),
    priceLabel: value.priceLabel === undefined ? (existing.priceLabel || "Ask for today's price") : text(value.priceLabel, 100),
    size: value.size === undefined ? (existing.size || '') : text(value.size, 50),
    guide: value.guide === undefined ? (existing.guide || `guide.html?code=${code}`) : text(value.guide, 150),
    guideTitle: value.guideTitle === undefined ? (existing.guideTitle || 'How to use') : text(value.guideTitle, 120),
    guideSteps: value.guideSteps === undefined ? (existing.guideSteps || []) : list(value.guideSteps), guideNote: value.guideNote === undefined ? (existing.guideNote || '') : text(value.guideNote, 1000),
    instructions, youtubeUrl, guideSource, verifiedNotes: value.verifiedNotes === undefined ? (existing.verifiedNotes || '') : text(value.verifiedNotes, 1500),
    enabled: boolean(value.enabled, existing.enabled !== false), stock: value.stock === undefined ? (existing.stock ?? null) : nullable(value.stock, { integer: true }),
    minimumStock: value.minimumStock === undefined ? (existing.minimumStock ?? null) : nullable(value.minimumStock, { integer: true }),
    stockUnit: value.stockUnit === undefined ? (existing.stockUnit || 'units') : text(value.stockUnit, 40) || 'units'
  };
}

export function validateMaterial(value = {}, existing = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400, 'invalid_material', 'Invalid material.');
  return {
    ...(existing.id ? { id: existing.id } : {}), name: required(value.name ?? existing.name, 'material_name', 120),
    category: value.category === undefined ? (existing.category || '') : text(value.category, 100),
    description: value.description === undefined ? (existing.description || '') : text(value.description, 1000),
    quantity: value.quantity === undefined ? (existing.quantity ?? null) : nullable(value.quantity), unit: value.unit === undefined ? (existing.unit || '') : text(value.unit, 40),
    supplier: value.supplier === undefined ? (existing.supplier || '') : text(value.supplier, 120),
    minimumStock: value.minimumStock === undefined ? (existing.minimumStock ?? null) : nullable(value.minimumStock),
    demoExample: value.demoExample === undefined ? Boolean(existing.demoExample) : Boolean(value.demoExample)
  };
}

export function validatePackage(value = {}, existing = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400, 'invalid_package', 'Invalid package.');
  const name = required(value.name ?? existing.name, 'package_name', 100);
  const items = value.items ?? existing.items;
  if (!Array.isArray(items) || !items.length || items.length > 20) throw new ApiError(400, 'package_items_required', 'Choose between 1 and 20 products.');
  const seen = new Set();
  const cleanItems = items.map(item => {
    const code = required(item?.code, 'package_product', 40).toUpperCase();
    const quantity = nullable(item?.quantity, { integer: true, max: 20 });
    if (!quantity || seen.has(code)) throw new ApiError(400, 'invalid_package_item', 'Choose each product once with a quantity from 1 to 20.');
    seen.add(code); return { code, quantity };
  });
  return { ...(existing.id ? { id: existing.id } : {}), name, nameAm: value.nameAm === undefined ? (existing.nameAm || '') : text(value.nameAm, 120), label: value.label === undefined ? (existing.label || '') : text(value.label, 60), labelAm: value.labelAm === undefined ? (existing.labelAm || '') : text(value.labelAm, 80), note: value.note === undefined ? (existing.note || '') : text(value.note, 500), noteAm: value.noteAm === undefined ? (existing.noteAm || '') : text(value.noteAm, 500), items: cleanItems, enabled: boolean(value.enabled, existing.enabled !== false) };
}

export function validateGuide(value = {}, existing = {}) {
  const changes = {};
  if (typeof value.shortDescription === 'string') { changes.shortDescription = text(value.shortDescription, 500); changes.description = changes.shortDescription; }
  if (typeof value.guideTitle === 'string') changes.guideTitle = text(value.guideTitle, 120);
  if (typeof value.instructions === 'string') { changes.instructions = text(value.instructions, 4000); changes.guideSteps = changes.instructions.split(/\n+/).map(x => x.trim()).filter(Boolean); }
  if (Array.isArray(value.guideSteps)) changes.guideSteps = list(value.guideSteps);
  if (typeof value.guideNote === 'string') changes.guideNote = text(value.guideNote, 1000);
  if (typeof value.youtubeUrl === 'string') { const url = safeWeb(value.youtubeUrl); if (value.youtubeUrl.trim() && (!url || !/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(url))) throw new ApiError(400, 'invalid_video', 'Enter a valid YouTube link or leave it blank.'); changes.youtubeUrl = url; }
  if (typeof value.imageUrl === 'string') { const url = safeImage(value.imageUrl); if (value.imageUrl.trim() && !url) throw new ApiError(400, 'invalid_image', 'Use an HTTPS image link or a local assets/ path.'); changes.imageUrl = url; }
  return { ...existing, ...changes };
}
