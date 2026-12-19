export const BRAND_TELEGRAM = 'https://t.me/Abigailhairfoods';
export const BRAND_TIKTOK = 'https://www.tiktok.com/@mihertzenebe116';
export const BOT_TELEGRAM = 'https://t.me/AbigailHairFoodbot';
export const PHONE = '0993934070';
export const PHONE_LINK = 'tel:+251993934070';

export function safeImage(value) {
  const raw = String(value || '');
  const local = raw.startsWith('/') ? raw.slice(1) : raw;
  if (/^assets\/[A-Za-z0-9._/-]+$/.test(local) && !local.includes('..')) return `/${local}`;
  if (/^https:\/\//i.test(raw)) { try { const url = new URL(raw); if (url.protocol === 'https:' && !url.username && !url.password) return raw; } catch {} }
  return '';
}

export const safeWeb = value => {
  try { const url = new URL(String(value || '')); return url.protocol === 'https:' && !url.username && !url.password ? url.href : ''; } catch { return ''; }
};

export function tiktokUrls(product = {}) {
  const candidates = [
    ...(Array.isArray(product.guideSources) ? product.guideSources : []),
    product.tiktokUrl,
    product.guideSource
  ];
  const urls = candidates.map(value => {
    const url = safeWeb(value);
    if (!url) return '';
    try {
      const host = new URL(url).hostname.toLowerCase();
      return ['tiktok.com', 'www.tiktok.com', 'vt.tiktok.com'].includes(host) ? url : '';
    } catch { return ''; }
  }).filter(Boolean);
  return [...new Set(urls)];
}

export function telegramDraft(text) { return `${BRAND_TELEGRAM}?text=${encodeURIComponent(text)}`; }
export function openDraft(text) { const url = telegramDraft(text); window.open(url, '_blank', 'noopener,noreferrer'); return url; }
export function money(value) { return new Intl.NumberFormat('en-ET', { style: 'currency', currency: 'ETB', maximumFractionDigits: 2 }).format(Number(value)); }
export function price(product) { const label = String(product.priceLabel || '').trim(); if (/^ask\b/i.test(label)) return label; return Number(product.priceETB) > 0 ? money(product.priceETB) : (label || 'Ask for today’s price'); }
export function youtube(product) { const url = safeWeb(product.youtubeUrl); if (/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(url)) return { url, label: 'Watch on YouTube' }; return { url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`Abigail Hair Food ${product.name} how to use`)}`, label: 'Search YouTube' }; }

export function readCart() {
  try {
    const value = JSON.parse(localStorage.getItem('ahf_cart') || '[]');
    if (!Array.isArray(value)) return [];
    const unique = new Map();
    value.forEach(item => { if (typeof item?.code === 'string' && Number.isFinite(Number(item.qty)) && Number(item.qty) > 0) unique.set(item.code, { code: item.code, qty: Math.min(20, Math.max(1, Math.floor(Number(item.qty)))) }); });
    return [...unique.values()];
  } catch { return []; }
}

export function cartRows(cart, products) { return cart.map(item => ({ ...item, product: products.find(product => product.code === item.code) })).filter(item => item.product); }
