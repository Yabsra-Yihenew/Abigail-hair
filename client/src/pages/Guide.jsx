import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { T, useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { Art, PackageImageSlot } from '../components/Products';
import { FAQ, Question } from '../components/FAQ';
import { Icon } from '../components/Icons';
import { FAQ_ITEMS } from '../data/faq';
import { tiktokUrls } from '../lib/utils';

function getProductSteps(item) {
  return item.guideSteps?.length
    ? item.guideSteps
    : String(item.instructions || '').split(/\r?\n|\\n+/).map(value => value.trim()).filter(Boolean);
}

function packageField(pkg, key, language) {
  return language === 'am' ? pkg[`${key}Am`] || pkg[key] || '' : pkg[key] || '';
}

function packageItems(pkg, products) {
  return (pkg.items || []).map(entry => ({
    entry,
    product: products.find(product => product.code === entry.code && product.enabled !== false)
  })).filter(item => item.product);
}

function TikTokAction({ product, url = tiktokUrls(product)[0] || '', className = '', videoNumber = 0 }) {
  const { t } = useLanguage();
  const content = <><Icon name="tiktok"/><T>TikTok</T>{videoNumber > 0 && <span aria-hidden="true"> {videoNumber}</span>}{url && <span aria-hidden="true">↗</span>}</>;
  if (!url) return <button className={`button button-light guide-tiktok ${className}`} type="button" disabled title={t('TikTok video coming soon')} aria-label={t('TikTok video coming soon')}>{content}</button>;
  return <a className={`button button-light guide-tiktok ${className}`} href={url} target="_blank" rel="noopener noreferrer" aria-label={`${t('Watch on TikTok')}: ${t(product.name)}${videoNumber ? ` ${videoNumber}` : ''}`}>{content}</a>;
}

function GuideCard({ item, onViewMore }) {
  return <article className="guide-card" id={`guide-${item.code}`} key={item.id}>
    <Art product={item} kind="guide"/>
    <div className="guide-card-copy">
      <p className="product-category"><T>{item.category || 'Hair care'}</T> · {item.code}</p>
      <h2><T>{item.name}</T></h2>
      <p className="guide-card-description"><T>{item.shortDescription || item.description}</T></p>
      <div className="guide-card-actions">
        <button className="button button-dark guide-view-more" type="button" onClick={onViewMore}><T>View more</T></button>
        <TikTokAction product={item}/>
      </div>
    </div>
  </article>;
}

function PackageGuideArt({ pkg, name }) {
  return <div className="guide-photo guide-package-photo"><PackageImageSlot pkg={pkg} name={name}/></div>;
}

function PackageGuideCard({ pkg, products, onViewMore }) {
  const { language, t } = useLanguage();
  const name = packageField(pkg, 'name', language);
  const label = packageField(pkg, 'label', language);
  const note = packageField(pkg, 'note', language);
  const items = packageItems(pkg, products);
  const contents = items.map(({ entry, product }) => `${Math.max(1, Number(entry.quantity) || 1)} × ${t(product.name)}`).join(' · ');

  return <article className="guide-card guide-package-card" id={`guide-package-${pkg.id}`}>
    <PackageGuideArt pkg={pkg} name={name}/>
    <div className="guide-card-copy">
      <p className="product-category"><T>{label || 'Package'}</T></p>
      <h2><T>{name}</T></h2>
      <p className="guide-card-description">{contents ? <><T>Included products</T>: {contents}</> : <T>{note || 'Package details are not confirmed yet.'}</T>}</p>
      <div className="guide-card-actions">
        <button className="button button-dark guide-view-more" type="button" onClick={onViewMore}><T>View more</T></button>
      </div>
    </div>
  </article>;
}

export default function Guide() {
  const { products, packages, loading, packagesLoading, error, packagesError, refresh } = useStore();
  const { language, t } = useLanguage();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const dialog = useRef(null), close = useRef(null);
  const code = params.get('code') || '';
  const packageId = params.get('package') || '';
  const product = products.find(item => item.code.toUpperCase() === code.toUpperCase());
  const selectedPackage = packages.find(item => item.id === packageId);
  const productTiktoks = product ? tiktokUrls(product) : [];
  const selectedPackageName = selectedPackage ? packageField(selectedPackage, 'name', language) : '';
  const selectedPackageLabel = selectedPackage ? packageField(selectedPackage, 'label', language) : '';
  const selectedPackageNote = selectedPackage ? packageField(selectedPackage, 'note', language) : '';
  const selectedPackageItems = selectedPackage ? packageItems(selectedPackage, products) : [];
  const guideLoading = code ? loading : packagesLoading;

  useEffect(() => {
    if ((code || packageId) && !guideLoading) {
      if (!dialog.current?.open) dialog.current?.showModal();
      close.current?.focus();
    } else if (dialog.current?.open) dialog.current.close();
  }, [code, packageId, guideLoading]);

  const clearCode = () => {
    const next = new URLSearchParams(params);
    next.delete('code');
    next.delete('package');
    setParams(next, { replace: true });
  };
  const viewMore = item => {
    const next = new URLSearchParams(params);
    next.delete('package');
    next.set('code', item.code);
    setParams(next);
  };
  const viewPackageMore = pkg => {
    const next = new URLSearchParams(params);
    next.delete('code');
    next.set('package', pkg.id);
    setParams(next);
  };
  const shown = products.filter(item => `${item.name} ${item.code} ${item.category || ''}`.toLowerCase().includes(query.trim().toLowerCase()));
  const steps = product ? getProductSteps(product) : [];
  const guidePackages = packages.filter(pkg => pkg.enabled !== false && pkg.items?.length);

  return <>
    <main className="guide-page">
      <section className="guide-intro">
        <p className="eyebrow"><T>ABIGAIL HAIR FOOD · SIMPLE PRODUCT GUIDES</T></p>
        <h1><T>How to use</T><br/><em><T>your products.</T></em></h1>
        <p className="lead"><T>Search by product name or code. Open a card to see the steps the brand has shared. Always follow the directions on your own package.</T></p>
        <label className="guide-search-label" htmlFor="guide-search"><T>Find a product</T></label>
        <div className="guide-search-wrap">
          <span aria-hidden="true">⌕</span>
          <input id="guide-search" type="search" placeholder={t('Search by name or product code…')} autoComplete="off" value={query} onChange={event => setQuery(event.target.value)}/>
          {query && <button className="clear-search" type="button" onClick={() => { setQuery(''); document.querySelector('#guide-search')?.focus(); }}><T>Clear</T></button>}
        </div>
      </section>

      <section id="guide-overview" aria-label={t('Product guides')}>
        <div id="guide-grid" className="guide-grid" aria-live="polite">
          {loading ? <p className="loading-state"><T>Loading product guides…</T></p> : error ? <p className="guide-empty"><T>The guides could not be loaded. Please try again later or contact the shop.</T> <button className="text-link" type="button" onClick={refresh}><T>Try again</T></button></p> : shown.length ? shown.map(item => <GuideCard item={item} key={item.id} onViewMore={() => viewMore(item)}/>) : <p className="guide-empty"><T>No product matched. Try the product name or code, or call 0993934070.</T></p>}
        </div>
      </section>

      <section id="package-guide-overview" aria-labelledby="package-guide-title">
        <div className="guide-package-heading">
          <div><p className="eyebrow"><T>HAIR-CARE SETS</T></p><h2 id="package-guide-title"><T>How to use</T> <em><T>Packages</T></em></h2></div>
          <p><T>Open a package to see its included products and usage guides.</T></p>
        </div>
        <div id="package-guide-grid" className="guide-grid guide-package-grid" aria-live="polite">
          {packagesLoading ? <p className="loading-state"><T>Loading packages…</T></p> : packagesError ? <p className="guide-empty"><T>Packages could not be loaded.</T> <button className="text-link" type="button" onClick={refresh}><T>Try again</T></button></p> : guidePackages.length ? guidePackages.map(pkg => <PackageGuideCard pkg={pkg} products={products} key={pkg.id} onViewMore={() => viewPackageMore(pkg)}/>) : <p className="guide-empty"><T>No package guides are currently listed.</T></p>}
        </div>
      </section>

      <FAQ items={FAQ_ITEMS} id="guide-faq-title" title="Frequently asked questions"><Question id="guide-question" label="Ask a product question" button="Ask on Telegram" status="Telegram will prepare a message. Choose @Abigailhairfoods and tap Send; it is not sent until you do."/></FAQ>
      <div className="guide-warning"><b><T>Read before use.</T></b> <T>Some product details have not been confirmed publicly. Follow the directions on your own product package, and contact Abigail Hair Food if anything is unclear.</T></div>
    </main>

    <dialog ref={dialog} className="guide-modal" aria-label={t('Product guide details')} onCancel={event => { event.preventDefault(); clearCode(); }} onClick={event => { if (event.target === dialog.current) clearCode(); }}>
      <button ref={close} className="guide-modal-close" type="button" aria-label={t('Close guide')} onClick={clearCode}>×</button>
      <div id="guide-detail">
        {product ? <article className="guide-detail-layout">
          <Art product={product} kind="guide"/>
          <div className="guide-detail-copy">
            <p className="product-category"><T>{product.category || 'Hair care'}</T> · {product.code}</p>
            <h2 id="guide-modal-title"><T>{product.name}</T></h2>
            <p className="detail-description"><T>{product.description || product.shortDescription}</T></p>
            <h3><T>Application steps</T></h3>
            {steps.length ? <ol className="detail-steps">{steps.map((step, index) => <li key={index}><T>{step}</T></li>)}</ol> : <p><T>Specific steps are not confirmed yet. Follow the package directions.</T></p>}
            <aside className="guide-detail-note"><b><T>Important:</T></b> <T>{product.guideNote || product.verifiedNotes || 'Complete product-specific directions have not been confirmed. Follow the directions on the package or ask the shop.'}</T> <T>This page does not replace the directions on your product packaging.</T></aside>
            <div className="guide-detail-actions">
              <TikTokAction product={product} url={productTiktoks[0] || ''} videoNumber={productTiktoks.length > 1 ? 1 : 0} className="guide-modal-tiktok"/>
              {productTiktoks.slice(1).map((url, index) => <TikTokAction key={url} product={product} url={url} videoNumber={index + 2} className="guide-modal-tiktok"/>)}
              <Link className="text-link" to="/contact"><T>Ask the shop a question</T></Link>
            </div>
            {productTiktoks[0] && <a className="guide-source" href={productTiktoks[0]} target="_blank" rel="noopener noreferrer"><T>Source: Abigail Hair Food on TikTok</T> ↗</a>}
          </div>
        </article> : selectedPackage ? <article className="guide-detail-layout guide-package-detail">
          <PackageGuideArt pkg={selectedPackage} name={selectedPackageName}/>
          <div className="guide-detail-copy">
            <p className="product-category"><T>Package</T>{selectedPackageLabel && ` · ${selectedPackageLabel}`}</p>
            <h2 id="guide-modal-title"><T>{selectedPackageName}</T></h2>
            <h3><T>Included products</T></h3>
            {selectedPackageItems.length ? <ul className="detail-steps guide-package-items">{selectedPackageItems.map(({ entry, product: includedProduct }) => <li key={entry.code}><strong>{Math.max(1, Number(entry.quantity) || 1)} ×</strong> <button className="guide-package-product" type="button" onClick={() => viewMore(includedProduct)}><T>{includedProduct.name}</T><span><T>View more</T> ↗</span></button></li>)}</ul> : <p><T>No included products are currently listed.</T></p>}
            <aside className="guide-detail-note"><b><T>Important:</T></b> <T>{selectedPackageNote || 'Follow the directions on each product package and ask the shop if anything is unclear.'}</T> <T>This page does not replace the directions on your product packaging.</T></aside>
            <div className="guide-detail-actions"><Link className="text-link" to="/contact"><T>Ask the shop a question</T></Link></div>
          </div>
        </article> : (code || packageId) && !guideLoading ? <article className="guide-detail-layout">
          <div className="guide-detail-copy">
            <p className="product-category"><T>PRODUCT GUIDE</T></p>
            <h2><T>{packageId && !code ? 'We could not find that package.' : 'We could not find that product.'}</T></h2>
            <p><T>Check the product name or catalog code and try again.</T></p>
            <Link className="button button-dark" to="/shop"><T>Shop the products</T></Link>
          </div>
        </article> : null}
      </div>
    </dialog>
  </>;
}
