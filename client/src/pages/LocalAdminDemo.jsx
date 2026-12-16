import { useEffect, useMemo, useState } from 'react';
import { createAdminDemoData, readAdminDemoData, resetAdminDemoData, writeAdminDemoData } from '../lib/adminDemoStore';
import { T, useLanguage } from '../context/LanguageContext';

const orderNext = { 'Needs review': 'Awaiting payment', 'Awaiting payment': 'Paid · sample only', 'Paid · sample only': 'Preparing', Preparing: 'Ready', Ready: 'Completed' };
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

export default function LocalAdminDemo({ onExit }) {
  const { t } = useLanguage();
  const [data, setData] = useState(readAdminDemoData);
  const [section, setSection] = useState('products');
  const [form, setForm] = useState(null);
  const [notice, setNotice] = useState('');
  const [storageUnavailable, setStorageUnavailable] = useState(false);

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
  const openOrders = data.orders.filter(order => order.status !== 'Completed').length;

  const openForm = (type, item = {}) => {
    const defaults = type === 'product'
      ? { name: '', code: '', category: '', priceETB: '', priceLabel: '', stock: '', minimumStock: '', stockUnit: 'units', enabled: true }
      : { name: '', category: '', quantity: '', minimumStock: '', unit: 'units', supplier: 'Sample supplier', demoExample: true };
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
    setNotice('Demo changes saved in this browser.');
  };

  const removeItem = (type, item) => {
    if (!window.confirm(`${t('Remove')} “${item.name}”?`)) return;
    const collection = type === 'product' ? 'products' : 'materials';
    setData(current => ({ ...current, [collection]: current[collection].filter(row => row.id !== item.id) }));
    setNotice('Demo item removed.');
  };

  const toggleProduct = item => setData(current => ({
    ...current,
    products: current.products.map(row => row.id === item.id ? { ...row, enabled: !row.enabled } : row)
  }));

  const advanceOrder = order => {
    const status = orderNext[order.status];
    if (!status) return;
    setData(current => ({ ...current, orders: current.orders.map(row => row.id === order.id ? { ...row, status } : row) }));
    setNotice('Sample order updated in this browser.');
  };

  const reset = () => {
    if (!window.confirm(t('Reset the sample data saved in this browser?'))) return;
    setData(resetAdminDemoData());
    setForm(null);
    setNotice('Sample data restored.');
  };

  const exit = () => {
    const params = new URLSearchParams(window.location.search);
    params.delete('demo');
    const query = params.toString();
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    onExit?.();
  };

  const nav = [['products', 'Products'], ['materials', 'Materials'], ['orders', 'Orders & payments']];
  return <main className="staff-wrap local-demo-wrap">
    <section className="workspace local-demo-workspace" aria-labelledby="demo-title">
      <div className="notice demo-warning local-demo-warning" role="note">
        <strong><T>DEMO ONLY: edits stay in this browser and are not shared with the brand or other staff.</T></strong>
        <p><T>All names, stock counts, and orders here are fictional examples. This panel does not change the real shop.</T></p>
      </div>
      {storageUnavailable && <div className="notice global-notice error" role="alert"><T>Browser storage is unavailable, so demo changes may not be saved.</T></div>}
      <div className="workspace-heading local-demo-heading">
        <div><p className="eyebrow"><T>STAFF DEMO</T></p><h1 id="demo-title"><T>Sample staff dashboard</T></h1></div>
        <div className="session-controls local-demo-controls">
          <button className="quiet-button" type="button" onClick={reset}><T>Reset demo</T></button>
          <button className="quiet-button" type="button" onClick={exit}><T>Back to staff sign-in</T></button>
        </div>
      </div>
      <div className="metric-grid local-demo-metrics">
        {[[t('Products'), data.products.length], [t('Materials'), data.materials.length], [t('Low stock'), lowStockCount], [t('Open sample orders'), openOrders]].map(([label, count]) => <article className="metric-card" key={label}><span>{label}</span><strong>{count}</strong></article>)}
      </div>
      <nav className="staff-nav local-demo-nav" aria-label={t('Sample admin sections')}>
        {nav.map(([key, label]) => <button key={key} type="button" className={section === key ? 'active' : ''} aria-current={section === key ? 'page' : undefined} onClick={() => { setForm(null); setSection(key); }}><T>{label}</T></button>)}
      </nav>
      <div className={`notice global-notice${notice ? ' success' : ''}`} role="status" aria-live="polite">{notice && <T>{notice}</T>}</div>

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
          <label className="check-label"><input type="checkbox" checked={form.item.enabled !== false} onChange={event => updateForm('enabled', event.target.checked)}/><T>Shown in sample catalog</T></label>
        </> : <>
          <label><T>Stock count</T><input type="number" min="0" step="any" value={form.item.quantity ?? ''} onChange={event => updateForm('quantity', event.target.value)}/></label>
          <label><T>Low stock alert</T><input type="number" min="0" step="any" value={form.item.minimumStock ?? ''} onChange={event => updateForm('minimumStock', event.target.value)}/></label>
          <label><T>Unit</T><input maxLength="40" value={form.item.unit || ''} onChange={event => updateForm('unit', event.target.value)}/></label>
          <label><T>Supplier</T><input maxLength="120" value={form.item.supplier || ''} onChange={event => updateForm('supplier', event.target.value)}/></label>
        </>}
        <div className="form-actions"><button className="button button-dark" type="submit"><T>Save changes</T></button><button className="quiet-button" type="button" onClick={() => setForm(null)}><T>Cancel</T></button></div>
      </form>}

      {section === 'products' && <>
        <div className="section-intro split local-demo-section-heading"><div><h2><T>Sample product inventory</T></h2><p><T>Change these fictional records; edits are stored only in this browser.</T></p></div><button className="button button-dark" type="button" onClick={() => openForm('product')}><T>Add product</T></button></div>
        <div className="table-scroll"><table className="inventory-table local-demo-table"><thead><tr>{['Product', 'Price', 'Stock level', 'Status', 'Actions'].map(label => <th scope="col" key={label}><T>{label}</T></th>)}</tr></thead><tbody>
          {data.products.map(item => { const state = stockState(item); return <tr key={item.id}><td><div className="table-product"><span className="table-thumb" aria-hidden="true">{item.name.slice(0, 1)}</span><span><b>{item.name}</b><small>{item.code} · {item.category}</small></span></div></td><td>{priceLabel(item, t)}</td><td>{item.stock ?? <T>Not counted</T>} {item.stockUnit}</td><td><span className={`status-pill status-${state.kind}`}><T>{state.label}</T></span><small className={`sample-label${item.enabled ? '' : ' sample-label-muted'}`}>{item.enabled ? t('Shown in sample catalog') : t('Hidden')}</small></td><td><div className="table-actions local-demo-actions"><button className="small-button" type="button" onClick={() => openForm('product', item)}><T>Edit</T></button><button className="small-button" type="button" onClick={() => toggleProduct(item)}><T>{item.enabled ? 'Hide' : 'Show'}</T></button><button className="small-button danger" type="button" onClick={() => removeItem('product', item)}><T>Remove</T></button></div></td></tr>; })}
        </tbody></table></div>
      </>}

      {section === 'materials' && <>
        <div className="section-intro split local-demo-section-heading"><div><h2><T>Sample materials inventory</T></h2><p><T>These supplies are invented examples for the demo.</T></p></div><button className="button button-dark" type="button" onClick={() => openForm('material')}><T>Add material</T></button></div>
        <div className="table-scroll"><table className="inventory-table material-table local-demo-table"><thead><tr>{['Material', 'Category', 'Stock level', 'Supplier', 'Status', 'Actions'].map(label => <th scope="col" key={label}><T>{label}</T></th>)}</tr></thead><tbody>
          {data.materials.map(item => { const state = stockState(item, true); return <tr key={item.id}><td><b>{item.name}</b><small className="sample-label">{t('Example row')}</small></td><td>{item.category || '—'}</td><td>{item.quantity ?? <T>Not counted</T>} {item.unit}</td><td>{item.supplier || '—'}</td><td><span className={`status-pill status-${state.kind}`}><T>{state.label}</T></span></td><td><div className="table-actions local-demo-actions"><button className="small-button" type="button" onClick={() => openForm('material', item)}><T>Edit</T></button><button className="small-button danger" type="button" onClick={() => removeItem('material', item)}><T>Remove</T></button></div></td></tr>; })}
        </tbody></table></div>
      </>}

      {section === 'orders' && <>
        <div className="section-intro"><h2><T>Sample orders</T></h2><p><T>These fictional order cards do not send messages, collect payments, or update the shop.</T></p></div>
        <div className="staff-order-list local-demo-orders">{data.orders.map(order => <article className="staff-order-card" key={order.id}>
          <div className="staff-order-heading"><div><p className="eyebrow"><T>SAMPLE ORDER</T> · {order.id}</p><h3>{order.customer}</h3></div><span className="status-pill">{t(order.status)}</span></div>
          <p className="staff-order-note">{order.items}{order.totalETB != null && <> · <T>Sample total</T>: ETB {Number(order.totalETB).toLocaleString('en-ET')}</>}</p>
          <div className="order-advance-actions"><button className="small-button selected" type="button" disabled={!orderNext[order.status]} onClick={() => advanceOrder(order)}><T>{orderNext[order.status] ? 'Advance sample order' : 'Completed'}</T></button></div>
        </article>)}</div>
      </>}
    </section>
  </main>;
}
