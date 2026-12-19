import { useState } from 'react';
import { Link } from 'react-router-dom';
import { T, useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { HomeProduct, PackageGrid } from '../components/Products';
import { FAQ, Question } from '../components/FAQ';
import { Icon } from '../components/Icons';
import { BRAND_TIKTOK } from '../lib/utils';
import { FAQ_ITEMS } from '../data/faq';
import { HOME_HERO_IMAGE, PRODUCT_IMAGE_PATHS } from '../data/product-images';

const faq = FAQ_ITEMS.slice(0, 6);
const stories = [
  { id: '7672848254161308936', category: 'CUSTOMER HAIR JOURNEY', title: 'A story shared by the brand', copy: 'The brand’s caption says it is sharing children’s and customers’ before-and-after hair journeys. This is the brand’s post—not a direct customer quote.', link: 'See the post on TikTok', story: true },
  { id: '7705461968827714834', category: 'PRODUCT VIDEO', title: 'Powder Mask + Treatment Oil', copy: 'A product video posted by the Abigail Hair Food TikTok account.', link: 'Open the post on TikTok' }
];

function TikTok({ story }) {
  const [playing, setPlaying] = useState(false); const { t } = useLanguage();
  return <article className={`tiktok-card${story.story ? ' tiktok-story' : ''}`}><div className="tiktok-frame">{playing ? <iframe src={`https://www.tiktok.com/player/v1/${story.id}?description=0&music_info=0`} title={story.title} allow="fullscreen; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin"/> : <button className="tiktok-play" type="button" aria-label={t('Play TikTok video')} onClick={() => setPlaying(true)}><span className="play-symbol" aria-hidden="true">▶</span><span><T>Play TikTok video</T></span></button>}</div><div className="tiktok-card-copy"><p className="product-category"><T>{story.category}</T></p><h3><T>{story.title}</T></h3><p><T>{story.copy}</T></p><a href={`${BRAND_TIKTOK}/video/${story.id}`} target="_blank" rel="noopener noreferrer"><T>{story.link}</T> ↗</a><small><T>Posted by Abigail Hair Food · @mihertzenebe116</T></small></div></article>;
}

export default function Home() {
  const { products, loading, error, refresh } = useStore(); const { t } = useLanguage();
  const homeProducts = products.slice(0, 4);
  return <main>
    <section className="store-hero" aria-labelledby="hero-title">
      <div className="store-hero-copy">
        <p className="eyebrow">ABIGAIL HAIR FOOD</p>
        <h1 id="hero-title"><T>Your hair care.</T><br/><T>Made simple.</T></h1>
        <p><T>Explore our oils, masks and moisture care. Find what you need, with product guides to help you choose.</T></p>
        <div className="hero-actions"><Link className="button button-dark hero-collection-button" to="/shop"><Icon name="arrow"/><T>Shop now</T></Link><Link className="button button-light" to="/guide"><T>How to use</T></Link></div>
        <div className="hero-shortcuts"><Link to="/shop?category=Treatments"><T>Oils &amp; masks</T></Link><Link to="/shop?category=Moisturize"><T>Moisture care</T></Link><Link to="/contact"><T>Ask the shop</T></Link></div>
      </div>
      <div className="store-hero-image"><img src={HOME_HERO_IMAGE} alt={t('Abigail Hair Food hair-care collection')} fetchpriority="high"/><div className="hero-image-label"><span>ABIGAIL HAIR FOOD</span><b><T>Our products</T></b><Link to="/shop"><T>View all products</T> →</Link></div></div>
    </section>
    <div className="store-service-strip" aria-label={t('Shopping help')}><Link to="/shop"><Icon name="shop"/><span><b><T>Shop now</T></b><small><T>Oils, masks &amp; moisture care</T></small></span></Link><Link to="/guide"><Icon name="book"/><span><b><T>Product guides</T></b><small><T>Read before you use</T></small></span></Link><Link to="/contact"><Icon name="chat"/><span><b><T>Here to help</T></b><small><T>Ask about products &amp; prices</T></small></span></Link></div>
    <section className="category-section section-wrap" aria-labelledby="category-title">
      <div className="category-intro"><h2 id="category-title"><T>Shop by category</T></h2><p><T>A simple way to find your next hair-care essential.</T></p><Link className="text-link" to="/shop"><T>View all products</T> →</Link></div>
      <Link className="category-card" to="/shop?code=AHF-OIL"><div className="category-image"><img src={PRODUCT_IMAGE_PATHS['AHF-OIL']} alt={t('Treatment Oil')} loading="lazy"/></div><div><h3><T>Treatment Oil</T></h3><span><T>Shop now</T> →</span></div></Link>
      <Link className="category-card" to="/shop?code=AHF-MASK"><div className="category-image"><img src={PRODUCT_IMAGE_PATHS['AHF-MASK']} alt={t('Herbal Powder Mask')} loading="lazy"/></div><div><h3><T>Powder Mask</T></h3><span><T>Shop now</T> →</span></div></Link>
      <Link className="category-card" to="/shop?category=Moisturize"><div className="category-image"><img src={PRODUCT_IMAGE_PATHS['AHF-CREAM']} alt={t('Moisturizer Cream')} loading="lazy"/></div><div><h3><T>Moisture care</T></h3><span><T>Shop now</T> →</span></div></Link>
    </section>
    <section className="home-products section-wrap" id="our-products" aria-labelledby="home-products-title">
      <div className="section-heading"><div><h2 id="home-products-title"><T>Our products</T></h2><p><T>Explore the Abigail Hair Food collection.</T></p></div><Link className="text-link" to="/shop"><T>View all products</T> →</Link></div>
      <div className="home-product-grid" id="home-products-grid" aria-live="polite">{loading ? <p className="loading-state"><T>Loading products…</T></p> : error ? <p className="home-products-error"><T>The products could not be loaded. Please call 0993934070 for help.</T> <button className="text-link" type="button" onClick={refresh}><T>Try again</T></button></p> : homeProducts.map(product => <HomeProduct key={product.id} product={product}/>)}</div>
      <div className="home-section-more"><Link className="button button-light" to="/shop"><T>Show more</T> →</Link></div>
    </section>
    <section className="bundle-section section-wrap home-bundles" id="home-packages" aria-labelledby="home-bundle-heading">
      <div className="section-heading"><div><p className="eyebrow"><T>HAIR-CARE SETS</T></p><h2 id="home-bundle-heading"><T>Shop packages</T></h2><p><T>Choose a set and ask the shop for today’s price.</T></p></div><Link className="text-link" to="/shop#packages"><T>View all packages</T> →</Link></div>
      <PackageGrid limit={4}/>
      <div className="home-section-more home-package-more"><Link className="button button-light" to="/shop#packages"><T>Show more</T> →</Link></div>
    </section>
    <section className="tiktok-stories section-wrap" aria-labelledby="tiktok-title"><div className="section-heading"><div><p className="eyebrow"><T>FROM ABIGAIL HAIR FOOD ON TIKTOK</T></p><h2 id="tiktok-title"><T>Stories &amp; product videos</T></h2><p><T>Watch posts from the brand’s public TikTok account.</T></p></div><a className="text-link" href={BRAND_TIKTOK} target="_blank" rel="noopener noreferrer"><T>Visit TikTok</T> ↗</a></div><div className="tiktok-grid">{stories.map(story => <TikTok key={story.id} story={story}/>)}</div></section>
    <FAQ items={faq} id="home-faq-title" title="Frequently asked questions" defaultOpenFirst><Question id="home-question"/><div className="home-faq-more"><Link className="button button-light" to="/guide#guide-faq-title"><T>See all FAQs</T> →</Link></div></FAQ>
    <section className="simple-help section-wrap" aria-labelledby="help-title"><div><p className="eyebrow"><T>LET'S FIND YOUR CARE</T></p><h2 id="help-title"><T>Not sure where to start?</T></h2><p><T>Read a product guide or ask us about the right product and today’s price.</T></p></div><div className="simple-help-actions"><Link className="button button-dark" to="/guide"><T>Read product guides</T></Link><Link className="button button-light" to="/contact"><T>Contact us</T></Link></div></section>
  </main>;
}
