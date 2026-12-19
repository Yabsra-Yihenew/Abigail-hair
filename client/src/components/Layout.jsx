import { Link, NavLink } from 'react-router-dom';
import { useLanguage, T } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { BRAND_TELEGRAM, BRAND_TIKTOK, BOT_TELEGRAM, PHONE, PHONE_LINK } from '../lib/utils';
import { LOGO_IMAGE } from '../data/product-images';
import { Icon } from './Icons';

export function Wordmark({ footer = false }) {
  const { t } = useLanguage();
  return <Link className={`wordmark${footer ? ' footer-mark' : ''}`} to="/"><img className="wordmark-logo" src={LOGO_IMAGE} alt={t('Abigail Hair Food')}/></Link>;
}

export function Header({ admin = false }) {
  const { language, setLanguage, t } = useLanguage();
  const { count, setCartOpen } = useStore();
  return <><div className="store-announcement"><span><T>Serving Addis Ababa · Adama · Hawassa</T></span><a href={PHONE_LINK}><T>Call 0993934070</T></a></div><header className={`site-header${admin ? ' simple' : ''}`}>
    <Wordmark />
    {admin ? <Link className="back-link" to="/"><T>← Storefront</T></Link> : <><nav aria-label={t('Main navigation')}><NavLink to="/" end><T>Home</T></NavLink><NavLink to="/shop"><T>Shop</T></NavLink><NavLink to="/guide"><T>How to use</T></NavLink><Link to="/guide#guide-faq-title"><T>FAQs</T></Link><NavLink to="/contact"><T>Contact</T></NavLink></nav><button className="cart-toggle shared-cart-toggle" type="button" aria-label={t('Open shopping bag')} onClick={() => setCartOpen(true)}><Icon name="bag"/><b><T>Bag</T></b><span className="shared-cart-count" aria-live="polite">{count}</span></button></>}
    <div className="ahf-language-toggle" role="group" aria-label="Language / ቋንቋ"><button type="button" data-ahf-lang="en" aria-pressed={language === 'en'} className={language === 'en' ? 'selected' : ''} onClick={() => setLanguage('en')}>English</button><button type="button" data-ahf-lang="am" aria-pressed={language === 'am'} className={language === 'am' ? 'selected' : ''} onClick={() => setLanguage('am')}>አማርኛ</button></div>
  </header></>;
}

export function Footer({ home = false, admin = false }) {
  const { t } = useLanguage();
  return <footer className="site-footer"><div className="footer-brand"><Wordmark footer/><p><T>{home ? 'Hair care, made simple.' : 'Thoughtful hair care, rooted in nature.'}</T></p>{!admin && <div className="footer-socials" role="group" aria-label={t('Official social links')}><a className="footer-social-link" href={BRAND_TIKTOK} target="_blank" rel="noopener noreferrer" aria-label={t('Official TikTok profile')} title="TikTok"><Icon name="tiktok"/><span>TikTok</span></a><a className="footer-social-link" href={BRAND_TELEGRAM} target="_blank" rel="noopener noreferrer" aria-label={t('Direct Telegram contact @Abigailhairfoods')} title="Telegram"><Icon name="telegram"/><span>Telegram</span></a></div>}</div><div className="footer-column"><b><T>Explore</T></b><Link to="/shop"><T>Shop products</T></Link><Link to="/guide"><T>How to use</T></Link><Link to="/guide#guide-faq-title"><T>FAQs</T></Link><Link to="/contact"><T>Contact us</T></Link>{!admin && <Link to="/admin"><T>Staff login</T></Link>}</div><div className="footer-column"><b><T>Contact</T></b><a href={PHONE_LINK}><T>Call 0993934070</T></a><a href={BRAND_TELEGRAM} target="_blank" rel="noopener noreferrer"><T>Telegram @Abigailhairfoods ↗</T></a></div><div className="footer-address"><b><T>Locations</T></b><p>አ.አ-22 ፀዲ ፕላዛ 1ኛ /ቦሌ ቡልቡላ<br/>አዳማ-ፓን አፍሪክ አካባቢ</p><small className="footer-service-areas"><T>Service areas: Addis Ababa · Adama · Hawassa</T></small></div><small className="copyright">© 2026 Abigail Hair Food · <T>Follow the directions on your product packaging.</T></small></footer>;
}

export function Float() { const { t } = useLanguage(); return <a className="telegram-float" href={BOT_TELEGRAM} target="_blank" rel="noopener noreferrer" aria-label={t('Ask on Telegram')} title={t('Ask on Telegram')}><Icon name="telegram"/><span className="telegram-tooltip"><T>Ask on Telegram</T></span></a>; }
