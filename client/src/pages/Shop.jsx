import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { T, useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { PackageGrid, ShopProduct } from '../components/Products';
import { HOME_HERO_IMAGE } from '../data/product-images';
import { PHONE, PHONE_LINK } from '../lib/utils';

const queryFrom = params => params.get('code') || params.get('q') || '';
const categoryFrom = params => params.get('category') || 'All';

export default function Shop() {
  const { products, loading, error, refresh, setCartOpen } = useStore();
  const { t } = useLanguage();
  const [params, setParams] = useSearchParams();
  const query = queryFrom(params);
  const category = categoryFrom(params);
  const [sort, setSort] = useState('default');
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    if (params.get('bag') === '1') {
      setCartOpen(true);
      const next = new URLSearchParams(params);
      next.delete('bag');
      setParams(next, { replace: true });
    }
  }, [params, setParams, setCartOpen]);

  useEffect(() => {
    const shortcut = event => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        document.querySelector('#search')?.focus();
      }
    };
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, []);

  const categories = ['All', ...new Set(products.map(product => product.category).filter(Boolean))];
  const shown = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const filtered = products.filter(product =>
      (category === 'All' || product.category === category) &&
      (!normalized || `${product.name} ${product.code} ${product.category} ${product.description}`.toLowerCase().includes(normalized))
    );
    if (sort === 'name-asc') return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'name-desc') return [...filtered].sort((a, b) => b.name.localeCompare(a.name));
    return filtered;
  }, [products, query, category, sort]);

  const updateQuery = value => {
    const next = new URLSearchParams(params);
    next.delete('code');
    next.delete('q');
    if (value.trim()) next.set('code', value);
    setParams(next, { replace: true });
  };
  const updateCategory = value => {
    const next = new URLSearchParams(params);
    if (value === 'All') next.delete('category');
    else next.set('category', value);
    setParams(next, { replace: true });
  };
  const hasFilters = Boolean(query.trim()) || category !== 'All';
  const clearFilters = () => {
    const next = new URLSearchParams(params);
    next.delete('code');
    next.delete('q');
    next.delete('category');
    setSort('default');
    setParams(next, { replace: true });
  };
  const selectCategory = value => {
    updateCategory(value);
    setFiltersOpen(false);
  };

  return <main className="shop-page">
    <section className="shop-hero" style={{ backgroundImage: `url(${HOME_HERO_IMAGE})` }} aria-labelledby="shop-title">
      <div className="shop-hero-content section-wrap">
        <nav className="shop-breadcrumb" aria-label={t('Breadcrumb')}>
          <Link to="/"><T>Home</T></Link><span aria-hidden="true">/</span><span aria-current="page"><T>Shop</T></span>
        </nav>
        <p className="eyebrow"><T>ABIGAIL HAIR FOOD · OUR PRODUCTS</T></p>
        <h1 id="shop-title"><T>Shop</T></h1>
        <p className="shop-hero-description"><T>Browse oils, masks and moisture care. Add your favorites to your bag.</T></p>
      </div>
    </section>

    <div className="shop-price-note section-wrap">
      <p className="price-note"><T>Prices are shown as supplied; ask the shop to confirm today’s price, any unlisted currency, and availability before ordering.</T></p>
    </div>

    <section className="shop-catalog section-wrap shop-collection" id="collection" aria-label={t('Product search and category filters')}>
      <button className="shop-filter-toggle" type="button" aria-expanded={filtersOpen} aria-controls="shop-filters" onClick={() => setFiltersOpen(open => !open)}>
        <span><T>Filter Options</T></span><span aria-hidden="true">{filtersOpen ? '−' : '+'}</span>
      </button>
      <div className="shop-catalog-layout">
        <aside className={`shop-filter-sidebar${filtersOpen ? ' is-open' : ''}`} id="shop-filters">
          <div className="shop-filter-heading">
            <h2><T>Filter Options</T></h2>
            <button className="shop-filter-close" type="button" aria-label={t('Close filters')} onClick={() => setFiltersOpen(false)}>×</button>
          </div>
          <div className="shop-filter-group">
            <h3 id="shop-category-heading"><T>By Categories</T></h3>
            <div className="shop-category-list" role="group" aria-labelledby="shop-category-heading">
              {categories.map(value => {
                const count = value === 'All' ? products.length : products.filter(product => product.category === value).length;
                return <button key={value} type="button" className={`filter shop-category-option${category === value ? ' active' : ''}`} aria-pressed={category === value} onClick={() => selectCategory(value)}>
                  <span className="shop-category-label"><T>{value === 'All' ? 'All products' : value}</T></span><span className="shop-category-count">{String(count).padStart(2, '0')}</span>
                </button>;
              })}
            </div>
          </div>
          <button className="shop-clear-filters" type="button" onClick={clearFilters} disabled={!hasFilters}><T>Clear filters</T></button>
        </aside>

        <div className="shop-results">
          <div className="shop-toolbar">
            <form className="shop-search-form" role="search" onSubmit={event => { event.preventDefault(); document.querySelector('#search')?.blur(); }}>
              <label className="shop-search-label" htmlFor="search"><T>Search products</T></label>
              <div className="searchbox">
                <span aria-hidden="true">⌕</span>
                <input id="search" type="search" placeholder={t('Search by name or code')} aria-label={t('Search products by name or code')} aria-controls="product-grid" autoComplete="off" value={query} onChange={event => updateQuery(event.target.value)}/>
                {query && <button className="shop-search-clear" type="button" aria-label={t('Clear')} onClick={() => { updateQuery(''); document.querySelector('#search')?.focus(); }}>×</button>}
                <button className="search-submit" type="submit"><T>Search</T></button>
              </div>
            </form>
            <div className="shop-toolbar-meta">
              <p className="shop-result-count" aria-live="polite">{loading ? <T>Loading products…</T> : <><T>Showing</T> {shown.length} / {products.length} <T>results</T></>}</p>
              <label className="shop-sort"><span><T>Sort by</T></span><select value={sort} onChange={event => setSort(event.target.value)} aria-label={t('Sort by')}>
                <option value="default">{t('Default Sorting')}</option><option value="name-asc">{t('Name: A–Z')}</option><option value="name-desc">{t('Name: Z–A')}</option>
              </select></label>
            </div>
          </div>

          {hasFilters && <div className="shop-active-filters">
            <span className="shop-active-label"><T>Active Filter</T>:</span>
            {query.trim() && <button className="shop-filter-chip" type="button" onClick={() => updateQuery('')}><T>Search</T>: {query} <span aria-hidden="true">×</span></button>}
            {category !== 'All' && <button className="shop-filter-chip" type="button" onClick={() => updateCategory('All')}><T>{category}</T> <span aria-hidden="true">×</span></button>}
            <button className="shop-clear-all" type="button" onClick={clearFilters}><T>Clear all</T></button>
          </div>}

          <h2 id="products-heading" className="shop-visually-hidden"><T>Products</T></h2>
          <div className="product-grid" id="product-grid" aria-live="polite">
            {loading ? <p className="loading-state"><T>Loading products…</T></p> : error ? <p className="no-results"><T>The product collection could not be loaded right now. Please contact the shop directly.</T> <button className="text-link" type="button" onClick={refresh}><T>Try again</T></button></p> : shown.map(product => <ShopProduct key={product.id} product={product}/>)}
          </div>
          {!loading && !error && !shown.length && <p className="no-results" id="no-results"><T>No products match. Try another word.</T><br/><button className="text-link" type="button" onClick={clearFilters}><T>Clear filters</T></button></p>}
        </div>
      </div>
    </section>

    <section className="bundle-section section-wrap" id="packages" aria-labelledby="bundle-heading"><div className="section-heading"><div><p className="eyebrow"><T>HAIR-CARE SETS</T></p><h2 id="bundle-heading"><T>Shop packages</T></h2><p><T>Packages are shown without prices; ask the shop for today’s price.</T></p></div></div><PackageGrid/></section>
    <section className="shop-help"><b><T>Need help choosing?</T></b><span><T>Call us, or read the simple guide for each product.</T></span><div><a href={PHONE_LINK}><T>Call 0993934070</T></a><Link to="/guide"><T>See how to use</T> ↗</Link><Link to="/guide#guide-faq-title"><T>Product FAQs</T> ↗</Link></div></section>
  </main>;
}
