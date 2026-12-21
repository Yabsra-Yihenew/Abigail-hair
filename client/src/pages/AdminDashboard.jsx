import { useMemo } from 'react';
import { apiUrl } from '../lib/api';
import { safeImage } from '../lib/utils';
import { T, useLanguage } from '../context/LanguageContext';
import { buildAdminDashboard } from '../lib/adminDashboard';

const fulfilledStatuses = {
  pending_review: 'Needs review',
  awaiting_payment: 'Awaiting payment',
  payment_submitted: 'Payment submitted',
  paid: 'Paid',
  processing: 'Processing',
  ready: 'Ready',
  completed: 'Completed',
  cancelled: 'Cancelled'
};
const money = value => `ETB ${Number(value || 0).toLocaleString('en-ET', { maximumFractionDigits: 2 })}`;
const compactMoney = value => `${Number(value || 0) >= 1000 ? `${(Number(value) / 1000).toLocaleString('en-ET', { maximumFractionDigits: 1 })}k` : Math.round(Number(value || 0))}`;
const shortId = order => String(order.id || '').slice(0, 8).toUpperCase();
const displayMethod = method => method === 'telebirr' ? 'Telebirr' : method === 'bank' ? 'Bank transfer' : 'Not provided (older receipt)';
const greeting = hour => hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

function relativeDate(value) {
  const date = value ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime())) return '—';
  return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(-Math.round((Date.now() - date.getTime()) / 60000), 'minute');
}

function ProofThumbnail({ payment }) {
  const { t } = useLanguage();
  const url = apiUrl(payment.proofUrl);
  if (!payment.mimeType?.startsWith('image/')) {
    return <a className="admin-proof-file" href={url} target="_blank" rel="noopener noreferrer"><span aria-hidden="true">PDF</span><T>Open PDF receipt</T> ↗</a>;
  }
  return <a className="admin-proof-thumbnail" href={url} target="_blank" rel="noopener noreferrer" aria-label={t('Open full-size image')}>
    <img src={url} crossOrigin="use-credentials" alt="Customer payment receipt" loading="lazy"/>
    <span><T>Open receipt</T> ↗</span>
  </a>;
}

export default function AdminDashboard({ orders, inventory, materials, pendingPaymentProofs, totalOrders, staffName, telegramConfigured, canManageBot, onNavigate, onReviewPayment }) {
  const { t } = useLanguage();
  const stats = useMemo(() => buildAdminDashboard({ orders, inventory, materials, totalOrders }), [orders, inventory, materials, totalOrders]);
  const pending = useMemo(() => orders.flatMap(order => (order.payments || [])
    .filter(payment => payment.status === 'submitted')
    .map(payment => ({ order, payment })))
    .sort((a, b) => new Date(b.payment.createdAt || 0) - new Date(a.payment.createdAt || 0))
    .slice(0, 3), [orders]);
  const recentOrders = orders.slice(0, 6);
  const peak = Math.max(...stats.days.map(day => day.amount), 1);
  const greetingText = greeting(new Date().getHours());

  return <section className="admin-dashboard admin-content-section">
    <div className="admin-welcome-row">
      <div>
        <p className="admin-eyebrow"><T>ABIGAIL HAIR FOOD · STAFF OVERVIEW</T></p>
        <h2><T>{greetingText}</T>, {staffName || t('Staff')} 👋</h2>
        <p className="admin-welcome-copy"><T>Your shop received</T> <strong>{stats.ordersToday}</strong> <T>orders today, with</T> <strong>{pendingPaymentProofs}</strong> <T>payment proofs waiting for review.</T></p>
      </div>
      <button className="admin-primary-button" type="button" onClick={() => onNavigate('payments')}><T>Verify payments</T><span aria-hidden="true">→</span></button>
    </div>

    <div className="admin-stats-grid">
      <article className="admin-stat-card">
        <span className="admin-stat-icon" aria-hidden="true">↗</span>
        <span className="admin-stat-label"><T>Revenue · last 7 days</T></span>
        <strong>{money(stats.revenue7d)}</strong>
        <small>{stats.verifiedOrders7d} <T>verified orders</T></small>
      </article>
      <article className="admin-stat-card">
        <span className="admin-stat-icon" aria-hidden="true">▤</span>
        <span className="admin-stat-label"><T>Orders today</T></span>
        <strong>{stats.ordersToday}</strong>
        <small>{stats.totalOrders} <T>orders in total</T></small>
      </article>
      <article className={`admin-stat-card${pendingPaymentProofs ? ' is-alert' : ''}`}>
        <span className="admin-stat-icon" aria-hidden="true">!</span>
        <span className="admin-stat-label"><T>Awaiting verification</T></span>
        <strong>{pendingPaymentProofs}</strong>
        <small><T>Needs your attention</T></small>
      </article>
      <article className="admin-stat-card">
        <span className="admin-stat-icon" aria-hidden="true">◎</span>
        <span className="admin-stat-label"><T>Avg. order value · 7 days</T></span>
        <strong>{money(stats.averageOrderValue7d)}</strong>
        <small>{stats.productsCount} <T>products</T> · {stats.lowStockCount} <T>low stock</T></small>
      </article>
    </div>

    <div className="admin-dashboard-grid">
      <article className="admin-panel admin-revenue-panel">
        <header className="admin-panel-heading">
          <div><h3><T>Revenue</T></h3><p><T>Verified payments · last 7 days</T></p></div>
          <strong>{money(stats.revenue7d)}</strong>
        </header>
        <div className="admin-chart" role="img" aria-label={t('Verified payment revenue over the last seven days')}>
          <div className="admin-chart-axis" aria-hidden="true"><span>ETB {compactMoney(peak)}</span><span>{compactMoney(peak / 2)}</span><span>0</span></div>
          <div className="admin-chart-columns">
            {stats.days.map(day => {
              const height = day.amount > 0 ? Math.max(8, (day.amount / peak) * 100) : 2;
              return <div className="admin-chart-column" key={day.key} title={`${day.label}: ${money(day.amount)}`}>
                <div className="admin-chart-track"><span className="admin-chart-bar" style={{ height: `${height}%` }}/></div>
                <span className="admin-chart-label"><T>{day.label}</T></span>
                <small>{day.amount ? money(day.amount).replace('ETB ', '') : '—'}</small>
              </div>;
            })}
          </div>
        </div>
      </article>

      <article className="admin-panel admin-top-products-panel">
        <header className="admin-panel-heading">
          <div><h3><T>Top products</T></h3><p><T>By units in verified orders</T></p></div>
          <button className="admin-text-button" type="button" onClick={() => onNavigate('inventory')}><T>View products</T> →</button>
        </header>
        {stats.topProducts.length ? <ol className="admin-top-products">
          {stats.topProducts.map((item, index) => {
            const image = safeImage(item.product?.imageUrl);
            return <li key={item.code || item.name}>
              <span className="admin-product-rank">{index + 1}</span>
              <span className="admin-product-thumb">{image ? <img src={image} alt="" loading="lazy"/> : <span aria-hidden="true">{item.name.slice(0, 1)}</span>}</span>
              <span className="admin-product-copy"><strong>{item.name}</strong><small>{item.code || t('Verified orders')}</small></span>
              <strong className="admin-product-quantity">{item.quantity} <small><T>units</T></small></strong>
            </li>;
          })}
        </ol> : <div className="admin-empty-inline"><T>Top products will appear after a payment is verified.</T></div>}
      </article>
    </div>

    <div className="admin-dashboard-grid admin-dashboard-grid-bottom">
      <article className="admin-panel admin-payment-preview-panel">
        <header className="admin-panel-heading">
          <div><h3><T>Payment screenshots</T></h3><p><T>Waiting for your verification</T> · {pendingPaymentProofs}</p></div>
          <button className="admin-text-button" type="button" onClick={() => onNavigate('payments')}><T>Open queue</T> →</button>
        </header>
        {pending.length ? <div className="admin-payment-preview-list">
          {pending.map(({ order, payment }) => <article className="admin-payment-preview" key={payment.id}>
            <ProofThumbnail payment={payment}/>
            <div className="admin-payment-preview-details">
              <strong>{order.customer.name}</strong>
              <span>#{shortId(order)} · <T>{displayMethod(payment.paymentMethod)}</T> · {relativeDate(payment.createdAt)}</span>
              <b>{money(payment.amountETB ?? order.totalETB)}</b>
              <div className="admin-inline-actions">
                <button className="admin-small-button is-primary" type="button" onClick={() => onReviewPayment(payment, 'approved')}><T>Approve</T></button>
                <button className="admin-small-button is-danger" type="button" onClick={() => onReviewPayment(payment, 'rejected')}><T>Reject</T></button>
              </div>
            </div>
          </article>)}
        </div> : <div className="admin-empty-inline"><span className="admin-empty-check" aria-hidden="true">✓</span><div><strong><T>All caught up</T></strong><p><T>New private payment proofs will appear here for staff review.</T></p></div></div>}
      </article>

      <article className="admin-panel admin-recent-orders-panel">
        <header className="admin-panel-heading">
          <div><h3><T>Recent orders</T></h3><p><T>Latest customer orders</T></p></div>
          <button className="admin-text-button" type="button" onClick={() => onNavigate('orders')}><T>All orders</T> →</button>
        </header>
        {recentOrders.length ? <div className="admin-recent-order-list">
          {recentOrders.map(order => <button className="admin-recent-order" type="button" key={order.id} onClick={() => onNavigate('orders', order.id)}>
            <span className="admin-customer-avatar" aria-hidden="true">{String(order.customer?.name || '?').split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span>
            <span className="admin-recent-order-copy"><strong>{order.customer?.name || t('Customer')}</strong><small>#{shortId(order)} · {relativeDate(order.createdAt)}</small></span>
            <span className="admin-recent-order-end"><strong>{money(order.totalETB)}</strong><small className={`admin-status admin-status-${order.status}`}><T>{fulfilledStatuses[order.status] || order.status}</T></small></span>
          </button>)}
        </div> : <div className="admin-empty-inline"><T>No customer orders yet. New orders will show up here.</T></div>}
      </article>
    </div>

    {canManageBot && <article className={`admin-bot-status-card${telegramConfigured ? ' is-configured' : ' is-missing'}`}>
      <span className="admin-bot-status-mark" aria-hidden="true">➤</span>
      <div className="admin-bot-status-copy"><p className="admin-eyebrow"><T>TELEGRAM · CUSTOMER BOT & PAYMENT ALERTS</T></p><strong><T>{telegramConfigured ? 'Bot settings ready · manage the customer bot' : 'Telegram setup needed'}</T></strong><small><T>{telegramConfigured ? 'Open the centralized panel to customize customer replies, checkout details, and commands.' : 'Payment proofs still appear in this dashboard. Add the Telegram settings on the API server to receive alerts.'}</T></small></div>
      <button className="admin-secondary-button" type="button" onClick={() => onNavigate('telegram')}><T>Manage bot</T><span aria-hidden="true">→</span></button>
    </article>}
  </section>;
}
