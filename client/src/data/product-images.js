// Exact filenames supplied in client/public/images/products. Keep this manifest
// in sync with the assets rather than deriving filenames from product codes.
export const LOGO_IMAGE = '/images/products/Logo.png';
export const HOME_HERO_IMAGE = '/images/products/hero.PNG';

export const PRODUCT_IMAGE_PATHS = Object.freeze({
  'AHF-KIDS-OIL': '/images/products/kids oil.PNG',
  'AHF-HAIR-OIL': '/images/products/hair oil.PNG',
  'AHF-OIL': '/images/products/treatment oil.PNG',
  'AHF-CLEANSER': '/images/products/hair cleanser and treatment.PNG',
  'AHF-MASK': '/images/products/Hair Mask.PNG',
  'AHF-CREAM': '/images/products/moisturizer cream.PNG',
  'AHF-ANTI-DANDRUFF': '/images/products/Anti-Dandruff.PNG'
});

export const PACKAGE_IMAGE_PATHS = Object.freeze({
  'pkg-kids-coily': '/images/products/Kids Coily & Curly Hair Package (2–6 years).jpeg',
  'pkg-kids-thin-straight': '/images/products/Kids Thin & Straight Hair Package (2–6 years).jpeg',
  'pkg-adult-coily': '/images/products/Adult Coily & Curly Hair Package (over 6 years).jpeg',
  'pkg-adult-thin-straight': '/images/products/Adult Thin & Straight Hair Package (over 6 years).jpeg',
  'pkg-baby-oil': '/images/products/Kids Hair Oil Set (4 months–2 years).jpeg',
  'pkg-anti-dandruff': '/images/products/Anti-Dandruff Care Package.jpeg',
  'pkg-build-up': '/images/products/Build-Up Care Package.jpeg'
});

export function bundledProductImage(product) {
  const code = String(product?.code || '').toUpperCase();
  return PRODUCT_IMAGE_PATHS[code] || '';
}

export function bundledPackageImage(pkg) {
  return PACKAGE_IMAGE_PATHS[String(pkg?.id || '')] || '';
}

// Sizes are supplied and confirmed by the shop. Missing values stay blank so
// the UI can flag them instead of guessing.
export function confirmedProductSize(product) {
  return String(product?.size || '').trim();
}
