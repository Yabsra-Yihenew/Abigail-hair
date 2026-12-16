import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage, T } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { price, safeImage } from '../lib/utils';

function ProductImageSlot({ product, variant }) {
  const { t } = useLanguage();
  const [loaded, setLoaded] = useState(false);
  const [missing, setMissing] = useState(false);
  const code = /^[A-Za-z0-9-]+$/.test(String(product.code || '')) ? product.code.toLowerCase() : '';
  const src = code ? `/images/products/${code}.jpg` : '';
  const placeholderClass = variant === 'home' ? 'home-product-placeholder' : variant === 'guide' ? 'photo-placeholder' : 'product-placeholder';
  return <div className={`product-image-slot product-image-slot--${variant}`}>
    {src && !missing && <img className={loaded ? 'is-ready' : ''} src={src} alt={t(product.name)} loading="lazy" onLoad={() => setLoaded(true)} onError={() => setMissing(true)}/>}
    {!loaded && <div className={`product-image-placeholder ${placeholderClass}`} role="img" aria-label={t('Product photo not yet provided')}><span className="placeholder-mark" aria-hidden="true">A</span><b><T>{product.name}</T></b><small><T>Product photo</T><br/><T>not yet provided</T></small></div>}
  </div>;
}

export function Art({ product, kind = 'home' }) {
  if (kind === 'home') return <><ProductImageSlot product={product} variant="home"/><span className="home-product-code">{product.code}</span></>;
  if (kind === 'guide') return <div className="guide-photo"><ProductImageSlot product={product} variant="guide"/></div>;
  const tone = product.image === 'mask' ? 'mask' : product.image === 'butter' ? 'butter' : product.image === 'cream' ? 'cream' : 'cream';
  return <div className={`product-art tone-${tone}`}><ProductImageSlot product={product} variant="shop"/><span className="product-code">{product.code}</span></div>;
}

export function HomeProduct({ product }) {
  const { t } = useLanguage();
  return <article className="home-product-card"><Link className="home-product-image" to={`/shop?code=${encodeURIComponent(product.code)}`} aria-label={`${t('See')} ${t(product.name)} ${t('in the shop')}`}><Art product={product}/></Link><div className="home-product-copy"><p className="product-category"><T>{product.category || 'Hair care'}</T></p><h3><T>{product.name}</T></h3><p><T>{product.shortDescription || product.description}</T></p><div className="home-product-actions"><span><T>{price(product)}</T></span><Link to={`/shop?code=${encodeURIComponent(product.code)}`}><T>See product</T> <span aria-hidden="true">↗</span></Link></div></div></article>;
}

export function ShopProduct({ product }) {
  const { t } = useLanguage(); const { add, setNotice } = useStore();
  return <article className="product-card"><Art product={product} kind="shop"/><div className="product-meta"><span className="product-category"><T>{product.category}</T>{product.size && ` · ${product.size}`}</span><h3><T>{product.name}</T></h3><p><T>{product.shortDescription || product.description}</T></p><details className="product-details-disclosure"><summary><T>Full details, ingredients &amp; how to use</T></summary><div className="product-details-copy"><T>{product.description || product.shortDescription}</T></div></details><div className="product-bottom"><strong><T>{price(product)}</T></strong><button type="button" aria-label={`${t('Add')} ${t(product.name)} ${t('to bag')}`} onClick={() => { add(product.code); setNotice(`${product.name} added. Tap My bag when you are ready to review.`); }}><T>Add to bag</T> +</button></div><div className="card-links"><Link to={`/guide?code=${encodeURIComponent(product.code)}`}><T>How to use</T> ↗</Link><Link to="/contact"><T>Ask us</T> ↗</Link></div></div></article>;
}

export function PackageGrid({ id = 'package-feedback' }) {
  const { packages, products, packagesLoading, packagesError, addPackage, setNotice } = useStore();
  const { language, t } = useLanguage();
  const local = (item, key) => language === 'am' ? (item[`${key}Am`] || item[key] || '') : (item[key] || '');
  const valid = packages.filter(pkg => pkg.enabled !== false && pkg.items?.length && pkg.items.every(item => products.some(product => product.code === item.code && product.enabled !== false)));
  if (packagesLoading) return <div className="bundle-grid"><div className="loading-state"><T>Loading packages…</T></div></div>;
  if (packagesError) return <div className="bundle-grid"><p className="empty-state"><T>Packages could not be loaded.</T></p></div>;
  return <><div className="bundle-grid" data-package-grid>{valid.length ? valid.map(pkg => {
    const selected = pkg.items.map(item => ({ item, product: products.find(p => p.code === item.code) }));
    const name = local(pkg, 'name'), label = local(pkg, 'label') || t('HAIR-CARE SETS'), note = local(pkg, 'note') || t('Ask the shop for today’s package price.');
    return <article className="bundle-card bundle-card--photo" key={pkg.id}><div className={`package-media${selected.length === 1 ? ' package-media--single' : selected.length >= 3 ? ' package-media--dry' : ''}`} aria-label={t(`Products in ${pkg.name}`)}>{selected.map(({ item, product }) => {
      const src = safeImage(product.imageUrl), quantity = Math.max(1, Number(item.quantity) || 1);
      return src ? <figure className="package-tile package-tile-photo" key={item.code}><img src={src} alt={t(product.name)} loading="lazy"/><figcaption>{quantity > 1 && `${quantity} × `}<T>{product.name}</T></figcaption></figure> : <figure className="package-tile package-tile-illustration" key={item.code} role="img" aria-label={`${t(product.name)} ${t('Product illustration')}`}><span className="package-mark" aria-hidden="true">A</span><b><T>{product.name}</T></b><small><T>Product illustration</T></small></figure>;
    })}</div><div className="bundle-card-content"><p className="product-category">{label}</p><h3>{name}</h3><ul className="bundle-items">{selected.map(({ item, product }) => <li key={item.code}><strong>{Math.max(1, Number(item.quantity) || 1)} ×</strong> <T>{product.name}</T></li>)}</ul><p className="bundle-note">{note}</p><div className="bundle-actions"><button className="button button-dark" type="button" aria-label={t(`Add ${pkg.name} to bag`)} onClick={() => { addPackage(pkg); setNotice(`${pkg.name} added. The included products are in your bag as separate items.`); }}><T>Add package to bag</T></button><Link className="button button-light" to={`/contact?topic=${encodeURIComponent(name)}`}><T>Ask about this package</T></Link></div></div></article>;
  }) : <p className="empty-state"><T>No packages are currently listed.</T></p>}</div><p className="package-status" id={id} role="status" aria-live="polite"></p></>;
}
