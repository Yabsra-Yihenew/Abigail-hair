import { useMemo, useState } from 'react';
import { apiUrl } from '../lib/api';
import { T, useLanguage } from '../context/LanguageContext';

const money = value => value == null || value === '' ? '—' : `ETB ${Number(value).toLocaleString('en-ET', { maximumFractionDigits: 2 })}`;
const shortId = order => String(order.id || '').slice(0, 8).toUpperCase();
const methodName = method => method === 'telebirr' ? 'Telebirr' : method === 'bank' ? 'Bank transfer' : 'Not provided (older receipt)';
const statusName = status => status === 'submitted' ? 'Waiting for review' : status === 'approved' ? 'Approved' : 'Rejected';

function Proof({ payment, customerName }) {
  const url = apiUrl(payment.proofUrl);
  if (!payment.mimeType?.startsWith('image/')) {
    return <a className="admin-payment-proof admin-payment-proof-pdf" href={url} target="_blank" rel="noopener noreferrer">
      <span aria-hidden="true">PDF</span><strong><T>Open PDF receipt</T> ↗</strong>
      <small>{payment.originalName}</small>
    </a>;
  }
  return <a className="admin-payment-proof" href={url} target="_blank" rel="noopener noreferrer">
    <img src={url} crossOrigin="use-credentials" alt={`${customerName} payment receipt`} loading="lazy"/>
    <strong><T>Open full-size image</T> ↗</strong>
  </a>;
}

export default function AdminPayments({ orders, pendingPaymentProofs, onReviewPayment, onRefresh }) {
  const { t } = useLanguage();
  const [filter, setFilter] = useState('submitted');
  const [search, setSearch] = useState('');
  const allPayments = useMemo(() => orders.flatMap(order => (order.payments || []).map(payment => ({ order, payment })))
    .sort((a, b) => new Date(b.payment.createdAt || 0) - new Date(a.payment.createdAt || 0)), [orders]);
  const counts = useMemo(() => Object.fromEntries(['submitted', 'approved', 'rejected'].map(status => [status, allPayments.filter(entry => entry.payment.status === status).length])), [allPayments]);
  const query = search.trim().toLocaleLowerCase();
  const visible = allPayments.filter(({ order, payment }) => (filter === 'all' || payment.status === filter)
    && (!query || [order.id, order.customer?.name, order.customer?.phone, payment.paymentMethod, methodName(payment.paymentMethod), payment.originalName]
      .some(value => String(value || '').toLocaleLowerCase().includes(query))));
  const filters = [
    ['submitted', 'Needs review', pendingPaymentProofs],
    ['approved', 'Approved', counts.approved],
    ['rejected', 'Rejected', counts.rejected],
    ['all', 'All receipts', allPayments.length]
  ];

  return <section className="admin-content-section admin-payments-page">
    <div className="admin-section-heading">
      <div><p className="admin-eyebrow"><T>PAYMENT REVIEW</T></p><h2><T>Payment screenshots</T></h2><p><T>Review the private receipt, confirm the channel, then approve or request a clearer proof.</T></p></div>
      <button className="admin-secondary-button" type="button" onClick={onRefresh}><span aria-hidden="true">⟳</span> <T>Refresh payments</T></button>
    </div>
    <div className="admin-toolbar">
      <div className="admin-filter-tabs" role="tablist" aria-label={t('Filter payment receipts')}>
        {filters.map(([key, label, count]) => <button key={key} type="button" role="tab" aria-selected={filter === key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>
          <T>{label}</T><span>{count}</span>
        </button>)}
      </div>
      <label className="admin-search-field"><span aria-hidden="true">⌕</span><span className="sr-only"><T>Search payments</T></span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder={t('Search by customer, order, or payment method')}/></label>
    </div>
    {filter === 'submitted' && pendingPaymentProofs > 0 && <div className="admin-attention-banner"><span aria-hidden="true">!</span><div><strong>{pendingPaymentProofs} <T>payment proofs waiting for verification</T></strong><small><T>Open each receipt and check the amount and payment channel before approval.</T></small></div></div>}
    {!visible.length ? <div className="admin-empty-state"><span className="admin-empty-icon" aria-hidden="true">{filter === 'submitted' ? '✓' : '⌕'}</span><h3><T>{query ? 'No receipts match your search.' : filter === 'submitted' ? 'No payments waiting for review.' : 'No payment receipts in this list yet.'}</T></h3><p><T>Customer receipts stay private and are visible only to signed-in staff.</T></p></div> : <div className="admin-payment-review-list">
      {visible.map(({ order, payment }) => <article className="admin-payment-card" key={payment.id}>
        <div className="admin-payment-proof-column"><Proof payment={payment} customerName={order.customer?.name || t('Customer')}/></div>
        <div className="admin-payment-details">
          <div className="admin-payment-card-topline"><span className="admin-order-reference">#{shortId(order)} · {new Date(payment.createdAt).toLocaleString()}</span><span className={`admin-status admin-payment-status-${payment.status}`}><T>{statusName(payment.status)}</T></span></div>
          <h3>{order.customer?.name || t('Customer')}</h3>
          {order.customer?.phone && <a className="admin-customer-phone" href={`tel:${order.customer.phone.replace(/[^+0-9]/g, '')}`}>{order.customer.phone}</a>}
          <div className="admin-payment-facts">
            <div><span><T>Payment method</T></span><strong className={`payment-method-chip method-${payment.paymentMethod || 'unknown'}`}><T>{methodName(payment.paymentMethod)}</T></strong></div>
            <div><span><T>Order total</T></span><strong>{money(order.totalETB)}</strong></div>
            {payment.amountETB != null && <div><span><T>Customer reported</T></span><strong>{money(payment.amountETB)}</strong></div>}
          </div>
          <div className="admin-payment-items"><span><T>Items</T></span><p>{(order.items || []).map(item => `${item.quantity} × ${item.name}`).join(' · ') || '—'}</p></div>
          <small className="admin-proof-filename">{payment.originalName} · {(Number(payment.size || 0) / 1024).toFixed(0)} KB</small>
          {payment.rejectionReason && <p className="admin-rejection-note"><strong><T>Reason sent to customer:</T></strong> {payment.rejectionReason}</p>}
          {payment.status === 'submitted' && <div className="admin-payment-actions">
            <button className="admin-primary-button" type="button" onClick={() => onReviewPayment(payment, 'approved')}><T>Approve payment</T><span aria-hidden="true">✓</span></button>
            <button className="admin-secondary-button is-danger" type="button" onClick={() => onReviewPayment(payment, 'rejected')}><T>Reject proof</T></button>
          </div>}
        </div>
      </article>)}
    </div>}
  </section>;
}
