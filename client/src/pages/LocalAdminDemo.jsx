import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { createAdminDemoData, readAdminDemoData, resetAdminDemoData, writeAdminDemoData } from '../lib/adminDemoStore';
import AdminPayments from './AdminPayments';
import AdminOrders from './AdminOrders';
import LocalAdminTeam from './LocalAdminTeam';
import { T, useLanguage } from '../context/LanguageContext';
import AdminFilterBar from '../components/AdminFilterBar';
import AdminMobileNav from '../components/AdminMobileNav';
import AdminWorkspaceActions from '../components/AdminWorkspaceActions';
import AdminNavToggle from '../components/AdminNavToggle';
import { filterAdminRecords } from '../lib/adminFilters';

const AdminTelegram = lazy(() => import('./AdminTelegram'));
const orderNext = { 'Paid · sample only': 'Preparing', Preparing: 'Ready', Ready: 'Completed' };
const navItems = [['dashboard', 'Dashboard', '▦'], ['products', 'Products', '◇'], ['sales', 'Orders', '▤'], ['stock', 'Stock', '△'], ['payments', 'Payments', '◉'], ['telegram', 'Telegram bot', '➤'], ['staff', 'Team', '♙'], ['profile', 'Profile', '◉']];
const mobileNavItems = [
  { id: 'dashboard', section: 'dashboard', label: 'Dashboard', icon: '⌂' },
  { id: 'products', section: 'products', label: 'Products', icon: '◇' },
  { id: 'sales', section: 'sales', label: 'Orders', icon: '▤' },
  { id: 'stock', section: 'stock', label: 'Stock', icon: '△' },
  { id: 'telegram', section: 'telegram', label: 'Bot', icon: '➤' },
  { id: 'payments', section: 'payments', label: 'Payments', icon: '◉' },
  { id: 'staff', section: 'staff', label: 'Team', icon: '♙' },
  { id: 'profile', section: 'profile', label: 'Profile', icon: '◉' }
];
const productFilterOptions = [['all', 'All products'], ['in-stock', 'In stock'], ['low', 'Low stock'], ['out', 'Out of stock'], ['unknown', 'Not counted'], ['shown', 'Shown'], ['hidden', 'Hidden']];
const materialFilterOptions = [['all', 'All materials'], ['in-stock', 'In stock'], ['low', 'Low stock'], ['out', 'Out of stock'], ['unknown', 'Not counted']];
const salesFilterOptions = [['all', 'All orders'], ['Payment submitted', 'Payment submitted'], ['Awaiting payment', 'Awaiting payment'], ['Preparing', 'Preparing'], ['Ready', 'Ready'], ['Completed', 'Completed'], ['Cancelled', 'Cancelled']];
const numberOrNull = value => value === '' || value === null || value === undefined ? null : Number(value);
const newId = type => `demo-${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function stockState(item, material = false) {
  const value = material ? item.quantity : item.stock;
  if (value === null || value === undefined || value === '') return { label: 'Not counted', kind: 'unknown' };
  if (Number(value) <= 0) return { label: 'Out of stock', kind: 'out' };
  if (item.minimumStock !== null && item.minimumStock !== undefined && item.minimumStock !== '' && Number(value) <= Number(item.minimumStock)) return { label: 'Low', kind: 'low' };
  return { label: 'In stock', kind: 'good' };
}

function priceLabel(product, t) {
  return Number(product.priceETB) > 0 ? `${t('ETB')} ${Number(product.priceETB).toLocaleString('en-ET')}` : product.priceLabel || t('Not set');
}

function methodLabel(method, t) {
  return method === 'telebirr' ? t('Telebirr') : method === 'bank' ? t('Bank transfer') : t('Not provided');
}

function demoOrderStatus(status) {
  return ({
    'Payment submitted': 'payment_submitted',
    'Awaiting payment': 'awaiting_payment',
    'Paid · sample only': 'paid',
    Preparing: 'processing',
    Ready: 'ready',
    Completed: 'completed',
    Cancelled: 'cancelled'
  })[status] || 'pending_review';
}

function demoOrderItems(value) {
  return String(value || '').split(/\s*[·,]\s*/u).filter(Boolean).map(description => {
    const match = description.match(/^(.*?)\s*[×x]\s*(\d+)\s*$/u);
    return { code: '', name: match?.[1]?.trim() || description.trim(), quantity: Number(match?.[2]) || 1 };
  });
}

export default function LocalAdminDemo({ onExit }) {
  const { t } = useLanguage();
  const [data, setData] = useState(readAdminDemoData);
  const [section, setSection] = useState('dashboard');
  const [form, setForm] = useState(null);
  const [notice, setNotice] = useState('');
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [productSearch, setProductSearch] = useState(''), [productStatus, setProductStatus] = useState('all');
  const [materialSearch, setMaterialSearch] = useState(''), [materialStatus, setMaterialStatus] = useState('all');
  const [salesSearch, setSalesSearch] = useState(''), [salesStatus, setSalesStatus] = useState('all');

  useEffect(() => { setStorageUnavailable(!writeAdminDemoData(data)); }, [data]);
  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const lowStockCount = useMemo(() => [
    ...data.products.map(item => stockState(item)),
    ...data.materials.map(item => stockState(item, true))
  ].filter(status => ['low', 'out'].includes(status.kind)).length, [data]);
  const outOfStockCount = data.products.filter(item => Number(item.stock) <= 0).length;
  const totalProductStock = data.products.reduce((total, item) => total + (Number(item.stock) || 0), 0);
  const pendingPayments = data.payments.filter(payment => payment.status === 'submitted').length;
  const paymentOrders = useMemo(() => data.orders.map(order => ({
    ...order,
    demoStatus: order.status,
    demoCustomer: order.customer,
    demoItems: order.items,
    customer: { name: order.customer, phone: '' },
    items: demoOrderItems(order.items),
    status: demoOrderStatus(order.status),
    payments: data.payments.filter(payment => payment.orderId === order.id).map(payment => ({
      ...payment,
      mimeType: 'image/svg+xml',
      originalName: payment.proofPath?.split('/').pop() || 'receipt.svg'
    }))
  })), [data]);

  const visibleProducts = filterAdminRecords(data.products, {
    query: productSearch,
    search: item => [item.name, item.code, item.category],
    predicate: item => {
      const state = stockState(item).kind;
      return productStatus === 'all' || (productStatus === 'shown' ? item.enabled !== false : productStatus === 'hidden' ? item.enabled === false : productStatus === 'in-stock' ? state === 'good' : state === productStatus);
    }
  });
  const visibleMaterials = filterAdminRecords(data.materials, {
    query: materialSearch,
    search: item => [item.name, item.category, item.supplier, item.unit],
    predicate: item => {
      const state = stockState(item, true).kind;
      return materialStatus === 'all' || (materialStatus === 'in-stock' ? state === 'good' : state === materialStatus);
    }
  });

  const openForm = (type, item = {}) => {
    const defaults = type === 'product'
      ? { name: '', code: '', category: '', priceETB: '', priceLabel: '', stock: '', minimumStock: '', stockUnit: 'units', enabled: true }
      : { name: '', category: '', quantity: '', minimumStock: '', unit: 'units', supplier: 'Supplier', demoExample: true };
    setForm({ type, item: { ...defaults, ...item } });
    setNotice('');
  };
  const updateForm = (key, value) => setForm(current => ({ ...current, item: { ...current.item, [key]: value } }));

  const saveItem = event => {
    event.preventDefault();
    if (!form) return;
    const type = form.type;
    const collection = type === 'product' ? 'products' : 'materials';
    const id = form.item.id || newId(type);
    const item = type === 'product'
      ? { ...form.item, id, priceETB: numberOrNull(form.item.priceETB), stock: numberOrNull(form.item.stock), minimumStock: numberOrNull(form.item.minimumStock), enabled: form.item.enabled !== false }
      : { ...form.item, id, quantity: numberOrNull(form.item.quantity), minimumStock: numberOrNull(form.item.minimumStock), demoExample: true };
    setData(current => ({ ...current, [collection]: current[collection].some(row => row.id === id) ? current[collection].map(row => row.id === id ? item : row) : [item, ...current[collection]] }));
    setForm(null);
    setNotice('Changes saved.');
  };

  const removeItem = (type, item) => {
    if (!window.confirm(`${t('Remove')} “${item.name}”?`)) return;
    const collection = type === 'product' ? 'products' : 'materials';
    setData(current => ({ ...current, [collection]: current[collection].filter(row => row.id !== item.id) }));
    setNotice('Item removed.');
  };

  const toggleProduct = item => setData(current => ({
    ...current,
    products: current.products.map(row => row.id === item.id ? { ...row, enabled: !row.enabled } : row)
  }));

  const advanceOrder = (order, nextStatus) => {
    const status = nextStatus
      ? ({ processing: 'Preparing', ready: 'Ready', completed: 'Completed', cancelled: 'Cancelled' })[nextStatus]
      : orderNext[order.status] || ({ paid: 'Preparing', processing: 'Ready', ready: 'Completed' })[order.status];
    if (!status) return;
    setData(current => ({ ...current, orders: current.orders.map(row => row.id === order.id ? { ...row, status } : row) }));
    setNotice('Order updated.');
  };

  const reviewPayment = (payment, status) => {
    const rejectionReason = status === 'rejected' ? window.prompt(t('Tell the customer what needs to be corrected:'))?.trim() || '' : '';
    if (status === 'rejected' && !rejectionReason) return;
    const orderStatus = status === 'approved' ? 'Paid · sample only' : 'Awaiting payment';
    setData(current => ({
      ...current,
      payments: current.payments.map(row => row.id === payment.id ? { ...row, status, rejectionReason } : row),
      orders: current.orders.map(row => row.id === payment.orderId ? { ...row, status: orderStatus } : row)
    }));
    setNotice(status === 'approved' ? 'Payment approved.' : 'Payment proof rejected.');
  };

  const reset = () => {
    if (!window.confirm(t('Reset workspace data?'))) return false;
    setData(resetAdminDemoData());
    setForm(null);
    setNotice('Workspace data restored.');
    return true;
  };

  const exit = () => onExit?.();

  const renderProductTable = () => <>
    <AdminFilterBar
      search={productSearch}
      onSearchChange={setProductSearch}
      searchLabel="Search products"
      searchPlaceholder="Search by product, code, or category"
      filter={productStatus}
      onFilterChange={setProductStatus}
      filterLabel="Filter products"
      filterOptions={productFilterOptions}
      resultCount={visibleProducts.length}
      totalCount={data.products.length}
      onClear={() => { setProductSearch(''); setProductStatus('all'); }}
    />
    <div className="table-scroll"><table className="inventory-table local-demo-table"><thead><tr>{['Product', 'Price', 'Stock level', 'Status', 'Actions'].map(label => <th scope="col" key={label}><T>{label}</T></th>)}</tr></thead><tbody>
      {visibleProducts.map(item => { const state = stockState(item); return <tr key={item.id}><td data-label={t('Product')}><div className="table-product"><span className="table-thumb" aria-hidden="true">{item.name.slice(0, 1)}</span><span><b>{item.name}</b><small>{item.code} · {item.category}</small></span></div></td><td data-label={t('Price')}>{priceLabel(item, t)}</td><td data-label={t('Stock level')}>{item.stock ?? <T>Not counted</T>} {item.stockUnit}</td><td data-label={t('Status')}><span className={`status-pill status-${state.kind}`}><T>{state.label}</T></span><small>{item.enabled ? t('Shown in catalog') : t('Hidden')}</small></td><td data-label={t('Actions')}><div className="table-actions local-demo-actions"><button className="small-button" type="button" onClick={() => openForm('product', item)}><T>Edit</T></button><button className="small-button" type="button" onClick={() => toggleProduct(item)}><T>{item.enabled ? 'Hide' : 'Show'}</T></button><button className="small-button danger" type="button" onClick={() => removeItem('product', item)}><T>Remove</T></button></div></td></tr>; })}
      {!visibleProducts.length && <tr><td colSpan="5"><T>{data.products.length ? 'No products match your filters.' : 'No products yet'}</T></td></tr>}
    </tbody></table></div>
  </>;

  const renderMaterialsTable = () => <>
    <AdminFilterBar
      search={materialSearch}
      onSearchChange={setMaterialSearch}
      searchLabel="Search materials"
      searchPlaceholder="Search by material, category, or supplier"
      filter={materialStatus}
      onFilterChange={setMaterialStatus}
      filterLabel="Filter materials"
      filterOptions={materialFilterOptions}
      resultCount={visibleMaterials.length}
      totalCount={data.materials.length}
      onClear={() => { setMaterialSearch(''); setMaterialStatus('all'); }}
    />
    <div className="table-scroll"><table className="inventory-table material-table local-demo-table"><thead><tr>{['Material', 'Category', 'Stock level', 'Supplier', 'Status', 'Actions'].map(label => <th scope="col" key={label}><T>{label}</T></th>)}</tr></thead><tbody>
      {visibleMaterials.map(item => { const state = stockState(item, true); return <tr key={item.id}><td data-label={t('Material')}><b>{item.name}</b></td><td data-label={t('Category')}>{item.category || '—'}</td><td data-label={t('Stock level')}>{item.quantity ?? <T>Not counted</T>} {item.unit}</td><td data-label={t('Supplier')}>{item.supplier || '—'}</td><td data-label={t('Status')}><span className={`status-pill status-${state.kind}`}><T>{state.label}</T></span></td><td data-label={t('Actions')}><div className="table-actions local-demo-actions"><button className="small-button" type="button" onClick={() => openForm('material', item)}><T>Edit</T></button><button className="small-button danger" type="button" onClick={() => removeItem('material', item)}><T>Remove</T></button></div></td></tr>; })}
      {!visibleMaterials.length && <tr><td colSpan="6"><T>{data.materials.length ? 'No materials match your filters.' : 'No materials yet'}</T></td></tr>}
    </tbody></table></div>
  </>;

  const saveDemoOrderPayment = (event, order) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const total = form.get('totalETB');
    setData(current => ({ ...current, orders: current.orders.map(row => row.id === order.id ? {
      ...row,
      totalETB: total === '' || total == null ? null : Number(total),
      paymentInstructions: String(form.get('paymentInstructions') || '')
    } : row) }));
    setNotice('Payment details saved.');
  };

  const renderOrders = () => <AdminOrders
    orders={paymentOrders}
    onSavePayment={saveDemoOrderPayment}
    onReviewPayment={reviewPayment}
    onAdvanceOrder={advanceOrder}
    onRefresh={() => setData(readAdminDemoData())}
    filterOptions={salesFilterOptions}
    filter={salesStatus}
    onFilterChange={setSalesStatus}
    search={salesSearch}
    onSearchChange={setSalesSearch}
    filterPredicate={(order, filter) => filter === 'all' || order.demoStatus === filter}
    searchPredicate={(order, query) => [order.id, order.demoCustomer, order.demoItems, order.paymentMethod, order.demoStatus].join(' ').toLocaleLowerCase().includes(query)}
    onClearFilters={() => { setSalesSearch(''); setSalesStatus('all'); }}
  />;

  const renderPayments = () => <AdminPayments
    orders={paymentOrders}
    pendingPaymentProofs={pendingPayments}
    onReviewPayment={reviewPayment}
    onAdvanceOrder={advanceOrder}
    onRefresh={() => setData(readAdminDemoData())}
  />;

  const renderDashboard = () => <>
    {outOfStockCount > 0 && <button className="local-demo-alert" type="button" onClick={() => setSection('stock')}><span className="local-demo-alert-icon" aria-hidden="true">△</span><span><strong>{outOfStockCount} <T>{outOfStockCount === 1 ? 'product out of stock' : 'products out of stock'}</T></strong><small><T>Tap to view stock details</T></small></span><span className="local-demo-alert-arrow" aria-hidden="true">→</span></button>}
    <div className="metric-grid local-demo-metrics">
      {[[t('Products'), data.products.length, '◇', ''], [t('Total stock'), totalProductStock, '↗', ''], [t('Stock alerts'), lowStockCount, '△', lowStockCount ? 'is-alert' : ''], [t('Payment proofs'), pendingPayments, '▣', '']].map(([label, count, icon, tone]) => <article className={`metric-card local-metric-card ${tone}`} key={label}><span className="local-metric-icon" aria-hidden="true">{icon}</span><strong>{count}</strong><span>{label}</span></article>)}
    </div>
    <div className="local-demo-dashboard-grid">
      <section className="local-demo-panel recent-sales-panel"><header><h2><T>Recent sales</T></h2><button className="local-demo-text-button" type="button" onClick={() => setSection('sales')}><T>View all</T> →</button></header>
        {data.orders.slice(0, 4).map(order => <button className="local-demo-sale-row" type="button" key={order.id} onClick={() => setSection('sales')}><span className="local-demo-product-icon" aria-hidden="true">{order.items.slice(0, 1)}</span><span className="local-demo-sale-copy"><strong>{order.items}</strong><small>{order.createdAt || order.id}</small></span><span className="local-demo-sale-total"><strong>{order.totalETB == null ? '—' : `${Number(order.totalETB).toLocaleString('en-ET')} ETB`}</strong><small>{methodLabel(order.paymentMethod, t)}</small></span></button>)}
      </section>
      <section className="local-demo-panel recent-payments-panel"><header><h2><T>Payment proofs</T></h2><button className="local-demo-text-button" type="button" onClick={() => setSection('payments')}><T>View all</T> →</button></header>
        {data.payments.slice(0, 3).map(payment => <button className="local-demo-payment-row" type="button" key={payment.id} onClick={() => setSection('payments')}><img src={payment.proofPath} alt=""/><span><strong>{methodLabel(payment.paymentMethod, t)}</strong><small>{payment.customer} · {payment.orderId}</small></span><span className="status-pill">{t(payment.status === 'submitted' ? 'Waiting for review' : payment.status === 'approved' ? 'Approved' : 'Rejected')}</span></button>)}
      </section>
    </div>
  </>;

  const renderProfile = () => <section className="admin-content-section local-demo-profile-section">
    <div className="admin-section-heading"><div><p className="admin-eyebrow"><T>ACCOUNT</T></p><h2><T>Profile</T></h2><p><T>Manage your workspace and storefront access.</T></p></div></div>
    <div className="admin-profile-summary"><span className="secure-admin-profile-avatar" aria-hidden="true">S</span><div><strong><T>Staff</T></strong><span><T>Staff workspace</T></span></div><span className="admin-role-pill"><T>Staff</T></span></div>
    <AdminWorkspaceActions onReset={reset} onExit={exit}/>
  </section>;

  const renderSection = () => {
    if (section === 'dashboard') return renderDashboard();
    if (section === 'products') return <section className="admin-content-section local-demo-products-page"><div className="admin-section-heading"><div><p className="admin-eyebrow"><T>PRODUCT INVENTORY</T></p><h2><T>Products</T></h2><p><T>Product names, prices, and counted stock.</T></p></div><button className="admin-primary-button" type="button" onClick={() => openForm('product')}><T>Add product</T></button></div>{renderProductTable()}</section>;
    if (section === 'stock') return <section className="admin-content-section local-demo-stock-page"><div className="admin-section-heading"><div><p className="admin-eyebrow"><T>STOCK MANAGEMENT</T></p><h2><T>Stock</T></h2><p><T>Product and material counts.</T></p></div><button className="admin-primary-button" type="button" onClick={() => openForm('material')}><T>Add material</T></button></div><section className="local-demo-panel local-stock-panel"><h3><T>Materials inventory</T></h3>{renderMaterialsTable()}</section><section className="local-demo-panel local-stock-panel"><h3><T>Products at a glance</T></h3>{renderProductTable()}</section></section>;
    if (section === 'sales') return renderOrders();
    if (section === 'payments') return renderPayments();
    if (section === 'staff') return <LocalAdminTeam users={data.staff || []} onChange={staff => setData(current => ({ ...current, staff }))} onNotice={setNotice}/>;
    if (section === 'profile') return renderProfile();
    if (section === 'telegram') return <Suspense fallback={<div className="loading-state"><T>Loading Telegram bot controls…</T></div>}><AdminTelegram demo demoSettings={data.telegramBot} onDemoSave={telegramBot => setData(current => ({ ...current, telegramBot }))} onResetDemo={reset} onNavigate={key => setSection(key)}/></Suspense>;
    return null;
  };

  const activeLabel = section === 'payments' ? 'SALES' : section === 'telegram' ? 'CUSTOMER BOT' : navItems.find(([key]) => key === section)?.[1] || 'Dashboard';
  const pageTitle = ({ dashboard: 'Welcome back!', sales: 'Order management', products: 'Products', stock: 'Stock', staff: 'Staff management', profile: 'Profile' })[section] || (section === 'payments' ? 'Payment verification' : section === 'telegram' ? 'Telegram bot management' : 'Welcome back!');
  const pageSubtitle = 'Staff workspace · Abigail Hair Food';
  return <main className={`local-admin-layout${navCollapsed ? ' is-nav-collapsed' : ''}`}>
    <aside className="local-demo-sidebar">
      <div className="admin-sidebar-top">
      <div className="local-demo-brand"><span className="local-demo-logo" aria-hidden="true">A</span><span><strong>Abigail Hair Food</strong><small><T>Staff portal</T></small></span></div>
      <AdminNavToggle collapsed={navCollapsed} onToggle={() => setNavCollapsed(current => !current)} controls="local-demo-navigation"/>
      </div>
      <div className="local-demo-profile"><span className="local-demo-avatar" aria-hidden="true">S</span><span><strong><T>Staff</T></strong><small><T>Staff workspace</T></small></span></div>
      <nav id="local-demo-navigation" className="local-demo-side-nav" aria-label={t('Admin sections')}>
        {navItems.map(([key, label, icon]) => <button key={key} type="button" className={section === key ? 'active' : ''} aria-current={section === key ? 'page' : undefined} aria-label={t(label)} title={t(label)} onClick={() => { setForm(null); setSection(key); }}><span className="local-demo-nav-icon" aria-hidden="true">{icon}</span><span className="local-demo-nav-label"><T>{label}</T></span>{key === 'payments' && pendingPayments > 0 && <span className="local-demo-nav-count">{pendingPayments}</span>}</button>)}
      </nav>
    </aside>
    <AdminMobileNav items={mobileNavItems.map(item => ({ ...item, badge: item.section === 'payments' ? pendingPayments : 0 }))} activeSection={section} onNavigate={item => { setForm(null); setSection(item.section); }}/>
    <section className="local-demo-main" aria-labelledby="local-demo-title">
      <div className="local-demo-notices">
        {storageUnavailable && <div className="notice global-notice error" role="alert"><T>Browser storage is unavailable, so changes may not be saved.</T></div>}
        {notice && <div className="notice global-notice success" role="status" aria-live="polite"><T>{notice}</T></div>}
      </div>
      <header className="local-demo-page-heading"><div><p className="eyebrow"><T>{activeLabel}</T></p><h1 id="local-demo-title"><T>{pageTitle}</T></h1><p><T>{pageSubtitle}</T></p></div><span className="local-demo-mode-pill"><T>Workspace</T></span></header>
      {form && <form className="staff-card form-grid local-demo-form" onSubmit={saveItem}>
        <h3><T>{form.item.id ? 'Edit' : 'Add'}</T> <T>{form.type === 'product' ? 'product' : 'material'}</T></h3>
        <label><T>{form.type === 'product' ? 'Product name' : 'Material name'}</T><input required maxLength="120" value={form.item.name} onChange={event => updateForm('name', event.target.value)}/></label>
        {form.type === 'product' && <label><T>Product code</T><input required maxLength="40" value={form.item.code} onChange={event => updateForm('code', event.target.value)}/></label>}
        <label><T>Category</T><input maxLength="80" value={form.item.category} onChange={event => updateForm('category', event.target.value)}/></label>
        {form.type === 'product' ? <>
          <label><T>Price (ETB)</T><input type="number" min="0" step="0.01" value={form.item.priceETB ?? ''} onChange={event => updateForm('priceETB', event.target.value)}/></label>
          <label><T>Price note (optional)</T><input maxLength="100" value={form.item.priceLabel || ''} onChange={event => updateForm('priceLabel', event.target.value)}/></label>
          <label><T>Stock count</T><input type="number" min="0" step="1" value={form.item.stock ?? ''} onChange={event => updateForm('stock', event.target.value)}/></label>
          <label><T>Low stock alert</T><input type="number" min="0" step="1" value={form.item.minimumStock ?? ''} onChange={event => updateForm('minimumStock', event.target.value)}/></label>
          <label><T>Stock unit</T><input maxLength="40" value={form.item.stockUnit || ''} onChange={event => updateForm('stockUnit', event.target.value)}/></label>
          <label className="check-label"><input type="checkbox" checked={form.item.enabled !== false} onChange={event => updateForm('enabled', event.target.checked)}/><T>Shown in catalog</T></label>
        </> : <>
          <label><T>Stock count</T><input type="number" min="0" step="any" value={form.item.quantity ?? ''} onChange={event => updateForm('quantity', event.target.value)}/></label>
          <label><T>Low stock alert</T><input type="number" min="0" step="any" value={form.item.minimumStock ?? ''} onChange={event => updateForm('minimumStock', event.target.value)}/></label>
          <label><T>Unit</T><input maxLength="40" value={form.item.unit || ''} onChange={event => updateForm('unit', event.target.value)}/></label>
          <label><T>Supplier</T><input maxLength="120" value={form.item.supplier || ''} onChange={event => updateForm('supplier', event.target.value)}/></label>
        </>}
        <div className="form-actions"><button className="button button-dark" type="submit"><T>Save changes</T></button><button className="quiet-button" type="button" onClick={() => setForm(null)}><T>Cancel</T></button></div>
      </form>}
      <div className="local-demo-content">{renderSection()}</div>
    </section>
  </main>;
}
