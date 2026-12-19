// Exact filenames supplied in client/public/images/products. Keep this manifest
// in sync with the assets rather than deriving filenames from product codes.
export const PRODUCT_IMAGE_PATHS = Object.freeze({
  'AHF-KIDS-OIL': '/images/products/kids oil.PNG',
  'AHF-HAIR-OIL': '/images/products/hair oil.PNG',
  'AHF-OIL': '/images/products/treatment oil.PNG',
  'AHF-CLEANSER': '/images/products/hair cleanser and treatment.PNG',
  'AHF-MASK': '/images/products/Hair Mask.PNG',
  'AHF-CREAM': '/images/products/moisturizer cream.PNG',
  'AHF-ANTI-DANDRUFF': '/images/products/Anti-Dandruff.PNG'
});

export const HOME_HERO_IMAGE = '/images/products/hero.PNG';

// The uploaded labels for these products conflict with the supplied catalog
// values. Do not present either value as confirmed until the shop clarifies it.
const SIZE_CONFLICTS = {
  'AHF-OIL': ['400 ml'],
  'AHF-CLEANSER': ['700 g'],
  'AHF-CREAM': ['200 g', '200 ml']
};

export function bundledProductImage(product) {
  const code = String(product?.code || '').toUpperCase();
  return PRODUCT_IMAGE_PATHS[code] || '';
}

export function confirmedProductSize(product) {
  const size = String(product?.size || '').trim();
  if (!size) return '';
  const code = String(product?.code || '').toUpperCase();
  const conflicts = SIZE_CONFLICTS[code] || [];
  return conflicts.some(value => value.toLowerCase() === size.toLowerCase()) ? '' : size;
}
