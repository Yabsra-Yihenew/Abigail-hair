import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, send } from '../lib/api';
import { safeImage, safeWeb } from '../lib/utils';
import { useStore } from '../context/StoreContext';
import { T, useLanguage } from '../context/LanguageContext';
import AdminDashboard from './AdminDashboard';
import AdminOrders from './AdminOrders';
import AdminPayments from './AdminPayments';
import LocalAdminDemo from './LocalAdminDemo';
import AdminFilterBar from '../components/AdminFilterBar';
import AdminMobileNav from '../components/AdminMobileNav';
import AdminNavToggle from '../components/AdminNavToggle';
import { filterAdminRecords } from '../lib/adminFilters';

const AdminProfile = lazy(() => import('./AdminProfile'));
const AdminTeam = lazy(() => import('./AdminTeam'));
const AdminTelegram = lazy(() => import('./AdminTelegram'));
const AdminChannelPosts = lazy(() => import('./AdminChannelPosts'));

const field = (key, label, props = {}) => ({ key, label, ...props });
const productFields = [field('name', 'Product name', { required: true, maxLength: 120 }), field('code', 'Product code', { required: true, maxLength: 40 }), field('category', 'Category', { required: true, maxLength: 80 }), field('priceETB', 'Price (ETB)', { type: 'number', min: 0, step: '0.01' }), field('size', 'Size', { maxLength: 50 }), field('stock', 'Stock count', { type: 'number', min: 0, step: 1 }), field('minimumStock', 'Low stock alert', { type: 'number', min: 0, step: 1 }), field('stockUnit', 'Stock unit', { maxLength: 40 }), field('imageUrl', 'Image URL', { wide: true, maxLength: 500 }), field('shortDescription', 'Short description', { wide: true, textarea: true, maxLength: 500 }), field('description', 'Description', { wide: true, textarea: true, maxLength: 2000 })];
const materialFields = [field('name', 'Material name', { required: true, maxLength: 120 }), field('category', 'Category', { maxLength: 100 }), field('quantity', 'Stock count', { type: 'number', min: 0, step: 'any' }), field('minimumStock', 'Low stock alert', { type: 'number', min: 0, step: 'any' }), field('unit', 'Unit', { maxLength: 40 }), field('supplier', 'Supplier', { maxLength: 120 }), field('description', 'Description', { wide: true, textarea: true, maxLength: 1000 })];
const guideFields = [field('shortDescription', 'Short description', { wide: true, textarea: true, maxLength: 500 }), field('guideTitle', 'Guide title', { wide: true, maxLength: 120 }), field('instructions', 'Instructions', { wide: true, textarea: true, maxLength: 4000 }), field('guideNote', 'Important note', { wide: true, textarea: true, maxLength: 1000 }), field('youtubeUrl', 'YouTube link', { wide: true, maxLength: 500 }), field('imageUrl', 'Image URL', { wide: true, maxLength: 500 })];
const packageFields = [field('name', 'Package name (English)', { required: true, maxLength: 100 }), field('nameAm', 'Package name (Amharic)', { maxLength: 120 }), field('label', 'Short label (English, optional)', { maxLength: 60 }), field('labelAm', 'Short label (Amharic, optional)', { maxLength: 80 }), field('note', 'Package note (English, optional)', { wide: true, textarea: true, maxLength: 500 }), field('noteAm', 'Package note (Amharic, optional)', { wide: true, textarea: true, maxLength: 500 })];

function stockState(item) { const value = item.stock ?? item.quantity, min = item.minimumStock; if (value === null || value === undefined || value === '') return { label: 'Not counted', kind: 'unknown' }; if (Number(value) <= 0) return { label: 'Out of stock', kind: 'out' }; if (min !== null && min !== undefined && min !== '' && Number(value) <= Number(min)) return { label: 'Low', kind: 'low' }; return { label: 'In stock', kind: 'good' }; }
const price = value => Number(value) > 0 ? `ETB ${Number(value).toLocaleString('en-ET')}` : 'Not set';
const catalogPrice = item => Number(item.priceETB) > 0 ? price(item.priceETB) : (item.priceLabel || 'Not set');
const adminSectionNames = new Set(['dashboard', 'orders', 'payments', 'inventory', 'guides', 'packages', 'channel-posts', 'telegram', 'staff', 'profile']);
const ownerOnlySections = new Set(['channel-posts', 'telegram', 'staff']);
function initialAdminRequest() {
  return window.location.hash.slice(1) || new URLSearchParams(window.location.search).get('section') || 'dashboard';
}
function initialAdminSection() {
  const requested = initialAdminRequest();
  const alias = ({ products: 'inventory', stock: 'inventory', posts: 'channel-posts', bot: 'telegram', 'bot-settings': 'telegram', team: 'staff' })[requested] || requested;
  return adminSectionNames.has(alias) ? alias : 'dashboard';
}
function initialInventoryMode() {
  return initialAdminRequest() === 'stock' ? 'materials' : 'products';
}

function Field({ config, value, onChange }) { const { t } = useLanguage(); const input = config.textarea ? <textarea name={config.key} value={value ?? ''} onChange={event => onChange(config.key, event.target.value)} {...(config.required ? { required: true } : {})} maxLength={config.maxLength} rows="4"/> : <input name={config.key} type={config.type || 'text'} value={value ?? ''} onChange={event => onChange(config.key, event.target.value)} {...(config.required ? { required: true } : {})} maxLength={config.maxLength} min={config.min} step={config.step}/>; return <label className={config.wide ? 'wide' : ''}>{t(config.label)}{input}</label>; }

export default function Admin() {
  const { t, language, setLanguage } = useLanguage(); const { refresh: refreshStore } = useStore(); const navigate = useNavigate();
  const [config, setConfig] = useState(null), [me, setMe] = useState(null), [section, setSection] = useState(initialAdminSection), [mode, setMode] = useState(initialInventoryMode);
  const [inventory, setInventory] = useState([]), [materials, setMaterials] = useState([]), [guides, setGuides] = useState([]), [packages, setPackages] = useState([]), [orders, setOrders] = useState([]), [pendingPaymentProofs, setPendingPaymentProofs] = useState(0), [totalOrders, setTotalOrders] = useState(0), [selectedOrderId, setSelectedOrderId] = useState('');
  const [loading, setLoading] = useState(true), [notice, setNotice] = useState(''), [error, setError] = useState(''), [form, setForm] = useState(null), [saving, setSaving] = useState(false), [loginError, setLoginError] = useState('');
  const [login, setLogin] = useState({ username: '', password: '' });
  const expireAuth = useCallback(() => setMe(null), []);
  const [demoMode, setDemoMode] = useState(() => new URLSearchParams(window.location.search).get('demo') === '1');
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [inventorySearch, setInventorySearch] = useState(''), [inventoryStatus, setInventoryStatus] = useState('all');
  const [guideSearch, setGuideSearch] = useState(''), [guideStatus, setGuideStatus] = useState('all');
  const [packageSearch, setPackageSearch] = useState(''), [packageStatus, setPackageStatus] = useState('all');

  const openDemo = () => {
    const params = new URLSearchParams(window.location.search);
    params.set('demo', '1');
    navigate(`${window.location.pathname}?${params.toString()}${window.location.hash}`, { replace: true });
    setDemoMode(true);
  };
  const exitDemo = () => {
    const params = new URLSearchParams(window.location.search);
    params.delete('demo');
    const query = params.toString();
    navigate(`${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`, { replace: true });
    setDemoMode(false);
  };

  useEffect(() => {
    let active = true;
    if (demoMode) { setLoading(false); return () => { active = false; }; }
    (async () => {
      try {
        const data = await api('/config'); if (active) setConfig(data);
        try { const session = await api('/auth/me'); if (active) setMe(session.user); }
        catch (err) { if (active && err.status !== 401) setLoginError(err.message); }
      } catch (err) { if (active) setLoginError(err.message); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [demoMode]);
  const refreshOrders = useCallback(async () => {
    const data = await api('/orders');
    setOrders(data.items || []);
    setPendingPaymentProofs(data.counts?.pendingPaymentProofs || 0);
    setTotalOrders(data.counts?.totalOrders ?? (data.items || []).length);
  }, []);
  const load = async (key = section) => {
    setSection(key); setLoading(true); setError('');
    try {
      if (['dashboard', 'inventory'].includes(key)) {
        const [products, supplies] = await Promise.all([api('/inventory'), api('/materials')]);
        setInventory(products.items || []); setMaterials(supplies.items || []);
      }
      if (['guides', 'packages'].includes(key)) setInventory((await api('/inventory')).items || []);
      if (key === 'guides') setGuides((await api('/guides')).items || []);
      if (key === 'packages') setPackages((await api('/staff/packages')).items || []);
      if (['dashboard', 'orders', 'payments'].includes(key)) await refreshOrders();
    } catch (err) { if (err.status === 401) setMe(null); else setError(err.message); }
    finally { setLoading(false); }
  };
  const selectSection = (key, orderId = '', hashKey = key) => {
    setForm(null);
    setSelectedOrderId(orderId);
    const params = new URLSearchParams(window.location.search);
    params.delete('section');
    const query = params.toString();
    navigate(`${window.location.pathname}${query ? `?${query}` : ''}#${hashKey}`, { replace: true });
    load(key);
  };
  useEffect(() => {
    if (!me) return;
    const nextSection = me.role !== 'owner' && ownerOnlySections.has(section) ? 'dashboard' : section;
    if (nextSection !== section) {
      setSection(nextSection);
      navigate(`${window.location.pathname}${window.location.search}#${nextSection}`, { replace: true });
    }
    load(nextSection);
  }, [me?.id, me?.role]);
  useEffect(() => {
    if (!me) return;
    const poll = () => refreshOrders().catch(err => { if (err.status === 401) setMe(null); });
    poll(); const timer = window.setInterval(poll, 20000);
    return () => window.clearInterval(timer);
  }, [me, refreshOrders]);
  const signIn = async event => {
    event.preventDefault(); setLoginError(''); setLoading(true);
    try { const data = await send('/auth/login', 'POST', login); setMe(data.user); setLogin(current => ({ ...current, password: '' })); }
    catch (err) { setLoginError(err.message); }
    finally { setLoading(false); }
  };
  const signOut = async () => { try { await send('/auth/logout', 'POST', {}); } catch {} setMe(null); setForm(null); setNotice(''); setLogin({ username: '', password: '' }); };
  const open = (type, item = {}) => { const defaults = type === 'product' ? { enabled: true, stockUnit: 'units' } : type === 'package' ? { enabled: true, items: [{ code: '', quantity: 1 }] } : type === 'guide' ? { itemId: item.id || '' } : {}; setForm({ type, item: { ...defaults, ...item } }); setError(''); };
  const update = (key, value) => setForm(current => ({ ...current, item: { ...current.item, [key]: value } }));
  const itemUpdate = (index, key, value) => setForm(current => ({ ...current, item: { ...current.item, items: current.item.items.map((item, position) => position === index ? { ...item, [key]: value } : item) } }));
  const save = async event => {
    event.preventDefault(); if (!form) return; setSaving(true); setError('');
    try {
      const { type, item } = form; let path, method, data;
      if (type === 'product') { path = '/inventory'; method = 'PATCH'; data = { items: [{ ...item, priceETB: item.priceETB === '' ? null : item.priceETB, stock: item.stock === '' ? null : item.stock, minimumStock: item.minimumStock === '' ? null : item.minimumStock, shortDescription: item.shortDescription || '' }] }; }
      if (type === 'material') { path = item.id ? `/materials/${encodeURIComponent(item.id)}` : '/materials'; method = item.id ? 'PUT' : 'POST'; data = { ...item, quantity: item.quantity === '' ? null : item.quantity, minimumStock: item.minimumStock === '' ? null : item.minimumStock }; }
      if (type === 'guide') { const id = item.itemId || item.id; if (!id) throw new Error('Choose a product first.'); path = `/guides/${encodeURIComponent(id)}`; method = 'PATCH'; data = item; }
      if (type === 'package') { path = item.id ? `/packages/${encodeURIComponent(item.id)}` : '/packages'; method = item.id ? 'PUT' : 'POST'; data = { ...item, items: item.items.filter(entry => entry.code).map(entry => ({ code: entry.code, quantity: Number(entry.quantity) })) }; }
      await send(path, method, data); setForm(null); setNotice('Changes saved.'); await load(section); await refreshStore();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };
  const remove = async (type, item) => {
    if (!window.confirm(`Remove “${item.name}”? This cannot be undone.`)) return;
    try { await send(`/${type}/${encodeURIComponent(item.id)}`, 'DELETE', {}); setNotice('Item removed.'); await load(section); await refreshStore(); } catch (err) { setError(err.message); }
  };
  const saveOrderPayment = async (event, order) => {
    event.preventDefault(); setError(''); setNotice('');
    const form = new FormData(event.currentTarget);
    try {
      await send(`/orders/${encodeURIComponent(order.id)}`, 'PATCH', { totalETB: form.get('totalETB'), paymentInstructions: String(form.get('paymentInstructions') || '') });
      setNotice('Payment details saved. The customer can now upload proof using their order link.'); await refreshOrders();
    } catch (err) { setError(err.message); }
  };
  const reviewPayment = async (payment, status) => {
    let rejectionReason = '';
    if (status === 'rejected') {
      rejectionReason = window.prompt(t('Tell the customer what needs to be corrected:'))?.trim() || '';
      if (!rejectionReason) return;
    }
    setError(''); setNotice('');
    try {
      await send(`/payments/${encodeURIComponent(payment.id)}`, 'PATCH', { status, rejectionReason });
      setNotice(status === 'approved' ? 'Payment approved. The order is marked paid.' : 'Payment proof rejected. The customer can upload a corrected proof.'); await refreshOrders();
    } catch (err) { setError(err.message); }
  };
  const advanceOrder = async (order, status) => {
    setError(''); setNotice('');
    try { await send(`/orders/${encodeURIComponent(order.id)}`, 'PATCH', { status }); setNotice('Order status updated.'); await refreshOrders(); }
    catch (err) { setError(err.message); }
  };
  const monitored = [...inventory, ...materials], needs = monitored.filter(item => ['out', 'low'].includes(stockState(item).kind)), unknown = monitored.filter(item => stockState(item).kind === 'unknown');
  const inventoryFilterOptions = [['all', 'All stock levels'], ['in-stock', 'In stock'], ['low', 'Low stock'], ['out', 'Out of stock'], ['unknown', 'Not counted']];
  const guideFilterOptions = [['all', 'All products'], ['ready', 'Guide added'], ['missing', 'Guide needed'], ['video', 'With video'], ['no-video', 'Without video']];
  const packageFilterOptions = [['all', 'All packages'], ['shown', 'Shown on site'], ['hidden', 'Hidden']];
  const visibleInventory = filterAdminRecords(inventory, {
    query: inventorySearch,
    search: item => [item.name, item.code, item.category, item.priceLabel],
    predicate: item => inventoryStatus === 'all' || (inventoryStatus === 'in-stock' ? stockState(item).kind === 'good' : stockState(item).kind === inventoryStatus)
  });
  const visibleMaterials = filterAdminRecords(materials, {
    query: inventorySearch,
    search: item => [item.name, item.category, item.supplier, item.unit],
    predicate: item => inventoryStatus === 'all' || (inventoryStatus === 'in-stock' ? stockState(item).kind === 'good' : stockState(item).kind === inventoryStatus)
  });
  const visibleGuides = filterAdminRecords(inventory, {
    query: guideSearch,
    search: product => {
      const item = guides.find(entry => entry.id === product.id) || product;
      return [product.name, product.code, product.category, item.shortDescription, item.guideTitle, item.instructions];
    },
    predicate: product => {
      const item = guides.find(entry => entry.id === product.id) || product;
      const hasGuide = Boolean(item.instructions || item.guideSteps?.length);
      const hasVideo = Boolean(item.youtubeUrl);
      return guideStatus === 'all' || (guideStatus === 'ready' && hasGuide) || (guideStatus === 'missing' && !hasGuide) || (guideStatus === 'video' && hasVideo) || (guideStatus === 'no-video' && !hasVideo);
    }
  });
  const visiblePackages = filterAdminRecords(packages, {
    query: packageSearch,
    search: pkg => [pkg.name, pkg.nameAm, pkg.note, pkg.noteAm, ...(pkg.items || []).flatMap(item => [item.code, inventory.find(product => product.code === item.code)?.name])],
    predicate: pkg => packageStatus === 'all' || (packageStatus === 'shown' ? pkg.enabled !== false : pkg.enabled === false)
  });
  const clearInventoryFilters = () => { setInventorySearch(''); setInventoryStatus('all'); };
  const clearGuideFilters = () => { setGuideSearch(''); setGuideStatus('all'); };
  const clearPackageFilters = () => { setPackageSearch(''); setPackageStatus('all'); };
  const sectionTitles = { dashboard: 'Welcome back!', orders: 'Order management', payments: 'Payment verification', inventory: 'Products', guides: 'How-to information', packages: 'Package management', 'channel-posts': 'Channel post drafts', telegram: 'Telegram bot management', staff: 'Staff management', profile: 'Profile' };
  const sectionEyebrows = { dashboard: 'Dashboard', orders: 'Orders', payments: 'SALES', inventory: mode === 'products' ? 'Products' : 'Stock', guides: 'HOW-TO INFORMATION', packages: 'PACKAGES', 'channel-posts': 'MARKETING', telegram: 'CUSTOMER BOT', staff: 'Team', profile: 'Profile' };
  const title = section === 'inventory' && mode === 'materials' ? 'Stock' : sectionTitles[section] || sectionTitles.dashboard;
  const eyebrow = sectionEyebrows[section] || sectionEyebrows.dashboard;
  const formFields = form?.type === 'product' ? productFields : form?.type === 'material' ? materialFields : form?.type === 'guide' ? guideFields : packageFields;
  const navGroups = [
    { title: 'Overview', items: [['dashboard', 'Dashboard', '⌂']] },
    { title: 'Catalogue', items: [['inventory', 'Products', '▧'], ['stock', 'Stock', '△'], ['packages', 'Packages', '▣'], ['guides', 'Guides', '✳']] },
    { title: 'Sales', items: [['orders', 'Orders', '▤'], ['payments', 'Payments', '◉']] },
    ...(me?.role === 'owner' ? [
      { title: 'Marketing', items: [['channel-posts', 'Channel posts', '✎']] },
      { title: 'System', items: [['telegram', 'Telegram bot', '➤'], ['staff', 'Team', '♙'], ['profile', 'Profile', '◉']] }
    ] : [{ title: 'Account', items: [['profile', 'Profile', '◉']] }])
  ];
  const navItemActive = key => key === 'inventory'
    ? section === 'inventory' && mode === 'products'
    : key === 'stock'
      ? section === 'inventory' && mode === 'materials'
      : section === key;
  const selectNavItem = key => {
    if (key === 'inventory') setMode('products');
    if (key === 'stock') setMode('materials');
    selectSection(key === 'stock' ? 'inventory' : key, '', key);
  };

  const mobileNavItems = [
    { id: 'dashboard', section: 'dashboard', label: 'Dashboard', icon: '⌂' },
    { id: 'products', section: 'inventory', mode: 'products', label: 'Products', icon: '◇' },
    { id: 'orders', section: 'orders', label: 'Orders', icon: '▤' },
    { id: 'stock', section: 'inventory', mode: 'materials', label: 'Stock', icon: '△' },
    ...(me?.role === 'owner' ? [{ id: 'telegram', section: 'telegram', label: 'Bot', icon: '➤' }] : []),
    { id: 'payments', section: 'payments', label: 'Payments', icon: '◉', badge: pendingPaymentProofs },
    { id: 'packages', section: 'packages', label: 'Packages', icon: '▣' },
    { id: 'guides', section: 'guides', label: 'Guides', icon: '✳' },
    ...(me?.role === 'owner' ? [
      { id: 'posts', section: 'channel-posts', label: 'Posts', icon: '✎' },
      { id: 'staff', section: 'staff', label: 'Team', icon: '♙' }
    ] : []),
    { id: 'profile', section: 'profile', label: 'Profile', icon: '◉' }
  ];

  if (demoMode) return <LocalAdminDemo onExit={exitDemo}/>;

  return <main className={`staff-wrap${me ? ' staff-admin-shell' : ''}`}>
    {!me ? <section className="staff-login" id="login-section" aria-labelledby="login-title">
      <p className="eyebrow"><T>ABIGAIL HAIR FOOD · SECURE STAFF</T></p>
      <h1 id="login-title"><T>Staff</T><br/><em><T>sign-in</T></em></h1>
      <p className="staff-intro"><T>Only authorized staff accounts can enter. This area stays locked until secure sign-in is configured.</T></p>
      <form id="login-form" className="staff-card" onSubmit={signIn}>
        <h2><T>Staff sign in</T></h2>
        <label htmlFor="staff-username"><T>Username</T></label>
        <input id="staff-username" name="username" autoComplete="username" required maxLength="100" value={login.username} onChange={event => setLogin({ ...login, username: event.target.value })}/>
        <label htmlFor="staff-password"><T>Password</T></label>
        <input id="staff-password" name="password" type="password" autoComplete="current-password" required maxLength="1024" value={login.password} onChange={event => setLogin({ ...login, password: event.target.value })}/>
        <button className="button button-dark" type="submit" disabled={loading || !config?.ready}><T>Sign in</T></button>
        <p className="notice" role="status" aria-live="polite">{loginError || (loading ? t('Checking secure staff access…') : config?.ready ? t('Secure staff access is ready.') : t('Secure staff access is not configured yet.'))}</p>
      </form>
      <div className="demo-login-details">
        <h2><T>Staff workspace</T></h2>
        <button className="button button-dark" type="button" onClick={openDemo}><T>Open workspace</T></button>
      </div>
    </section> : <section className={`workspace secure-admin-workspace${navCollapsed ? ' is-nav-collapsed' : ''}`} id="workspace">
      <aside className="secure-admin-sidebar">
        <div className="admin-sidebar-top">
        <a className="secure-admin-brand" href="/" aria-label={t('Abigail Hair Food staff workspace')}>
          <span className="secure-admin-brand-mark">A</span>
          <span><strong>Abigail Hair Food</strong><small><T>Staff portal</T></small></span>
        </a>
        <AdminNavToggle collapsed={navCollapsed} onToggle={() => setNavCollapsed(current => !current)} controls="secure-admin-navigation"/>
        </div>
        <div className="secure-admin-profile">
          <span className="secure-admin-profile-avatar" aria-hidden="true">{String(me.name || me.username || 'A').split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span>
          <span><strong>{me.name || me.username}</strong><small><T>{me.role === 'owner' ? 'Shop owner' : 'Authorized staff'}</T></small></span>
        </div>
        <nav id="secure-admin-navigation" className="secure-admin-nav" aria-label={t('Admin sections')}>
          {navGroups.map(group => <div className="secure-admin-nav-group" key={group.title}>
            <span className="secure-admin-nav-heading"><T>{group.title}</T></span>
            {group.items.map(([key, label, icon]) => <button key={key} type="button" className={navItemActive(key) ? 'active' : ''} aria-current={navItemActive(key) ? 'page' : undefined} aria-label={t(label)} title={t(label)} onClick={() => selectNavItem(key)}>
              <span className="secure-admin-nav-icon" aria-hidden="true">{icon}</span><span className="secure-admin-nav-label"><T>{label}</T></span>
              {key === 'payments' && pendingPaymentProofs > 0 && <span className="secure-admin-nav-count" aria-label={`${pendingPaymentProofs} payments to review`}>{pendingPaymentProofs}</span>}
            </button>)}
          </div>)}
        </nav>
      </aside>
      <AdminMobileNav items={mobileNavItems} activeSection={section} activeMode={mode} onNavigate={item => { if (item.mode) setMode(item.mode); selectSection(item.section, '', item.id); }}/>
      <div className="secure-admin-main" id={section}>
        <header className="workspace-heading secure-admin-heading">
          <div><p className="admin-eyebrow"><T>{eyebrow}</T></p><h1 id="page-title"><T>{title}</T></h1><p className="secure-admin-subtitle"><T>Staff workspace · Abigail Hair Food</T></p></div>
          <div className="secure-admin-heading-actions">
            <div className="secure-admin-language" role="group" aria-label="Language / ቋንቋ"><button type="button" aria-pressed={language === 'en'} className={language === 'en' ? 'selected' : ''} onClick={() => setLanguage('en')}>EN</button><button type="button" aria-pressed={language === 'am'} className={language === 'am' ? 'selected' : ''} onClick={() => setLanguage('am')}>አማ</button></div>
            <span className="secure-admin-session"><i aria-hidden="true"/>{me.name || me.username}</span>
            <button className="admin-secondary-button" type="button" onClick={() => load(section)}><span aria-hidden="true">⟳</span><T>Refresh</T></button>
          </div>
        </header>
        {config?.database === 'memory' && ['dashboard', 'profile'].includes(section) && <div className="notice global-notice" role="note"><T>Temporary storage: changes will be lost when the API restarts.</T></div>}
        {me.role === 'owner' && section === 'telegram' && !config?.telegramNotificationsConfigured && <div className="notice global-notice" role="note"><T>Telegram alerts are not configured. Set TELEGRAM_BOT_TOKEN and TELEGRAM_ADMIN_CHAT_ID on the server for Telegram notifications.</T></div>}
        {(error || notice) && <div className={`notice global-notice${error ? ' error' : ' success'}`} role="status" aria-live="polite">{error || <T>{notice}</T>}</div>}
    {form && <form className="staff-card form-grid" id={`${form.type}-form`} onSubmit={save}><h3><T>{form.item.id ? 'Edit' : 'Add'}</T> <T>{form.type === 'guide' ? 'guide' : form.type}</T></h3>{form.type === 'guide' && <label className="wide"><T>Choose a product</T><select name="itemId" required value={form.item.itemId || form.item.id || ''} onChange={event => { const selected = inventory.find(item => item.id === event.target.value); setForm({ type: 'guide', item: { ...selected, itemId: event.target.value } }); }}><option value=""><T>Choose a product</T></option>{inventory.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}{formFields.map(config => <Field key={config.key} config={config} value={form.item[config.key]} onChange={update}/>)}{form.type === 'package' && <div className="wide"><b><T>Included products</T></b><div className="package-item-list">{form.item.items.map((entry, index) => <div className="package-item-row" key={index}><label><T>Included product</T><select value={entry.code} onChange={event => itemUpdate(index, 'code', event.target.value)}><option value=""><T>Choose a product</T></option>{inventory.map(item => <option key={item.id} value={item.code}>{item.name}</option>)}</select></label><label><T>Quantity</T><input type="number" min="1" max="20" step="1" value={entry.quantity} onChange={event => itemUpdate(index, 'quantity', event.target.value)}/></label><button className="small-button danger" type="button" onClick={() => setForm(current => ({ ...current, item: { ...current.item, items: current.item.items.length > 1 ? current.item.items.filter((_, position) => position !== index) : [{ code: '', quantity: 1 }] } }))}><T>Remove item</T></button></div>)}</div><button className="small-button" type="button" onClick={() => setForm(current => ({ ...current, item: { ...current.item, items: [...current.item.items, { code: '', quantity: 1 }] } }))}><T>Add product</T></button></div>}{['product', 'package'].includes(form.type) && <label className="check-label wide"><input type="checkbox" checked={form.item.enabled !== false} onChange={event => update('enabled', event.target.checked)}/><T>Active in catalog</T></label>}<div className="form-actions"><button className="button button-dark" type="submit" disabled={saving}><T>{saving ? 'Saving…' : 'Save changes'}</T></button><button className="quiet-button" type="button" onClick={() => setForm(null)}><T>Cancel</T></button></div></form>}
    {loading ? <div className="loading-state"><T>Loading…</T></div> : section === 'dashboard' ? <AdminDashboard orders={orders} inventory={inventory} materials={materials} pendingPaymentProofs={pendingPaymentProofs} totalOrders={totalOrders} staffName={me?.name || me?.username} telegramConfigured={Boolean(config?.telegramNotificationsConfigured)} canManageBot={me?.role === 'owner'} onNavigate={selectSection} onReviewPayment={reviewPayment}/> : section === 'payments' ? <AdminPayments orders={orders} pendingPaymentProofs={pendingPaymentProofs} onReviewPayment={reviewPayment} onAdvanceOrder={advanceOrder} onRefresh={() => load(section)}/> : section === 'orders' ? <AdminOrders orders={orders} selectedOrderId={selectedOrderId} onSavePayment={saveOrderPayment} onReviewPayment={reviewPayment} onAdvanceOrder={advanceOrder} onRefresh={() => load(section)}/> : section === 'inventory' ? <><div className="metric-grid">{[['Products', inventory.length], ['Materials', materials.length], ['Need attention', needs.length], ['Not counted', unknown.length]].map(([label, number]) => <article className="metric-card" key={label}><span><T>{label}</T></span><strong>{number}</strong></article>)}</div><div className="stock-tip"><b><T>Next step:</T></b> {needs.length ? `${t('Check these first')}: ${needs.map(item => item.name).join(', ')}.` : unknown.length ? `${t('Enter a real count for')}: ${unknown.map(item => item.name).join(', ')}.` : <T>No low or empty items. Keep checking the physical count when new stock arrives.</T>}</div><div className="admin-section-heading"><div><p className="admin-eyebrow"><T>{mode === 'products' ? 'PRODUCT INVENTORY' : 'STOCK MANAGEMENT'}</T></p><h2><T>{mode === 'products' ? 'Products' : 'Stock'}</T></h2><p><T>{mode === 'products' ? 'Product names, prices, and counted stock.' : 'Packaging, ingredients, and supplies.'}</T></p></div><button className="admin-primary-button" type="button" onClick={() => open(mode === 'products' ? 'product' : 'material')}><T>{mode === 'products' ? 'Add product' : 'Add material'}</T></button></div><div className="admin-filter-tabs admin-inventory-picker" role="group" aria-label={t('Choose inventory list')}><button className={mode === 'products' ? 'active' : ''} type="button" onClick={() => setMode('products')}><T>Products</T></button><button className={mode === 'materials' ? 'active' : ''} type="button" onClick={() => setMode('materials')}><T>Materials</T></button></div><AdminFilterBar search={inventorySearch} onSearchChange={setInventorySearch} searchLabel="Search inventory" searchPlaceholder="Search products, materials, or suppliers" filter={inventoryStatus} onFilterChange={setInventoryStatus} filterLabel="Filter stock level" filterOptions={inventoryFilterOptions} resultCount={(mode === 'products' ? visibleInventory : visibleMaterials).length} totalCount={mode === 'products' ? inventory.length : materials.length} onClear={clearInventoryFilters}/><div className="table-scroll"><table className={`inventory-table${mode === 'materials' ? ' material-table' : ''}`}><thead><tr>{(mode === 'products' ? ['Product', 'Category', 'Price', 'Stock level', 'Status', 'Actions'] : ['Material', 'Category', 'Stock level', 'Supplier', 'Status', 'Actions']).map(label => <th scope="col" key={label}><T>{label}</T></th>)}</tr></thead><tbody>{(mode === 'products' ? visibleInventory : visibleMaterials).map(item => { const state = stockState(item), value = item.stock ?? item.quantity, image = safeImage(item.imageUrl); return <tr key={item.id}><td data-label={mode === 'products' ? t('Product') : t('Material')}>{mode === 'products' ? <div className="table-product"><span className="table-thumb">{image ? <img src={image} alt="" loading="lazy"/> : <span aria-hidden="true">A</span>}</span><span><b>{item.name}</b><small>{item.code}</small></span></div> : <><b>{item.name}</b></>}</td><td data-label={t('Category')}>{item.category || '—'}</td>{mode === 'products' && <td data-label={t('Price')}><T>{catalogPrice(item)}</T></td>}<td data-label={t('Stock level')}>{value === null || value === undefined ? <T>Not counted</T> : `${value} ${item.stockUnit || item.unit || ''}`}</td>{mode === 'materials' && <td data-label={t('Supplier')}>{item.supplier || '—'}</td>}<td data-label={t('Status')}><span className={`status-pill status-${state.kind}`}><T>{state.label}</T></span></td><td data-label={t('Actions')}><div className="table-actions"><button className="small-button" type="button" onClick={() => open(mode === 'products' ? 'product' : 'material', item)}><T>Edit</T></button><button className="small-button danger" type="button" onClick={() => remove(mode === 'products' ? 'inventory' : 'materials', item)}><T>Remove</T></button></div></td></tr>; })}</tbody></table></div></> : section === 'guides' ? <><div className="admin-section-heading"><div><p className="admin-eyebrow"><T>HOW-TO INFORMATION</T></p><h2><T>How-to information</T></h2><p><T>Choose a product and add a short description, steps, a photo, or an official video link.</T></p></div><button className="admin-primary-button" type="button" disabled={!inventory.length} onClick={() => open('guide')}><T>Add new how-to</T></button></div><AdminFilterBar search={guideSearch} onSearchChange={setGuideSearch} searchLabel="Search how-to guides" searchPlaceholder="Search by product, category, or guide text" filter={guideStatus} onFilterChange={setGuideStatus} filterLabel="Filter guides" filterOptions={guideFilterOptions} resultCount={visibleGuides.length} totalCount={inventory.length} onClear={clearGuideFilters}/><div className="guide-list">{visibleGuides.map(product => { const item = guides.find(entry => entry.id === product.id) || product; return <article className="staff-guide-card" key={product.id}><div className="staff-guide-head"><div><p className="product-category">{product.category} · {product.code}</p><h3>{product.name}</h3></div><button className="small-button" type="button" onClick={() => open('guide', { ...product, itemId: product.id })}><T>Edit guide</T></button></div><p>{item.shortDescription || item.description || <T>No short description yet.</T>}</p><div className="staff-guide-steps"><b>{item.guideTitle || <T>How to use</T>}</b><p>{item.instructions || <T>No use directions have been added yet.</T>}</p></div>{item.youtubeUrl ? <a className="video-link" href={safeWeb(item.youtubeUrl)} target="_blank" rel="noopener noreferrer"><T>Open YouTube video</T> ↗</a> : <span className="video-unavailable"><T>No direct YouTube link yet</T></span>}</article>; })}</div></> : section === 'packages' ? <><div className="admin-section-heading"><div><p className="admin-eyebrow"><T>PACKAGE MANAGEMENT</T></p><h2><T>Package manager</T></h2><p><T>Create packages, choose included products and quantities, and decide whether each package appears in the storefront.</T></p></div><button className="admin-primary-button" type="button" onClick={() => open('package')}><T>Add package</T></button></div><AdminFilterBar search={packageSearch} onSearchChange={setPackageSearch} searchLabel="Search packages" searchPlaceholder="Search by package or included product" filter={packageStatus} onFilterChange={setPackageStatus} filterLabel="Filter packages" filterOptions={packageFilterOptions} resultCount={visiblePackages.length} totalCount={packages.length} onClear={clearPackageFilters}/><div className="item-list">{visiblePackages.map(pkg => <article className="item-card package-admin-card" key={pkg.id}><div><h3>{pkg.name}</h3><p>{pkg.note || <T>No package note.</T>}</p><ul className="bundle-items">{pkg.items.map(item => <li key={item.code}>{item.quantity} × {inventory.find(product => product.code === item.code)?.name || item.code}</li>)}</ul><span className={`status-pill ${pkg.enabled ? 'is-on' : 'is-off'}`}><T>{pkg.enabled ? 'Shown on site' : 'Hidden'}</T></span></div><div className="item-actions"><button className="small-button" type="button" onClick={() => open('package', pkg)}><T>Edit</T></button><button className="small-button danger" type="button" onClick={() => remove('packages', pkg)}><T>Remove</T></button></div></article>)}</div></> : section === 'channel-posts' ? <Suspense fallback={<div className="loading-state"><T>Loading…</T></div>}><AdminChannelPosts onAuthExpired={expireAuth}/></Suspense> : section === 'telegram' ? <Suspense fallback={<div className="loading-state"><T>Loading…</T></div>}><AdminTelegram onAuthExpired={expireAuth} onNavigate={selectSection}/></Suspense> : section === 'staff' ? <Suspense fallback={<div className="loading-state"><T>Loading…</T></div>}><AdminTeam onAuthExpired={expireAuth}/></Suspense> : section === 'profile' ? <Suspense fallback={<div className="loading-state"><T>Loading…</T></div>}><AdminProfile user={me} onUpdated={setMe} onAuthExpired={expireAuth} onExit={signOut}/></Suspense> : null}
      </div>
    </section>}
  </main>;
}
