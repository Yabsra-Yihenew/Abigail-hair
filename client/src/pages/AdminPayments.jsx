import { useEffect, useMemo, useState } from 'react';
import { apiUrl } from '../lib/api';
import { T, useLanguage } from '../context/LanguageContext';
import AdminFilterBar from '../components/AdminFilterBar';
import { filterAdminRecords } from '../lib/adminFilters';

const money = (value, language = 'en') => value == null || value === '' ? '—' : `ETB ${Number(value).toLocaleString(language === 'am' ? 'am-ET' : 'en-ET', { maximumFractionDigits: 2 })}`;
const shortId = order => {
  const id = String(order.id || '').toUpperCase();
  return id.length <= 12 ? id : id.slice(0, 8);
};
const methodName = method => method === 'telebirr' ? 'Telebirr' : method === 'bank' ? 'Bank transfer' : 'Not provided (older receipt)';
const paymentStatus = status => status === 'submitted' ? 'Waiting for review' : status === 'approved' ? 'Approved' : 'Rejected';
const orderStatus = order => ({
  pending_review: 'Needs review',
  awaiting_payment: 'Awaiting payment',
  payment_submitted: 'Payment submitted',
  paid: 'Paid',
  processing: 'Paid · Preparing',
  ready: 'Ready for delivery',
  completed: 'Completed',
  cancelled: 'Cancelled'
})[order.status] || order.status || '—';

function initials(name) {
  return String(name || 'Customer').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

function ageLabel(value, t) {
  const time = new Date(value || 0).getTime();
  if (!Number.isFinite(time) || !value) return value ? String(value) : '—';
  const minutes = Math.max(0, Math.floor((Date.now() - time) / 60000));
  if (minutes < 1) return t('Just now');
  if (minutes < 60) return `${minutes} ${t('minutes ago')}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${t('hours ago')}`;
  return `${Math.floor(hours / 24)} ${t('days ago')}`;
}

function dateLabel(value, language = 'en') {
  const date = new Date(value || 0);
  if (!value) return '—';
  return Number.isFinite(date.getTime())
    ? date.toLocaleString(language === 'am' ? 'am-ET' : 'en-ET', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : String(value);
}

const proofUrl = payment => payment.proofUrl ? apiUrl(payment.proofUrl) : payment.proofPath || '';
const paymentFilterOptions = [['all', 'All payments'], ['submitted', 'Waiting for review'], ['approved', 'Approved'], ['rejected', 'Rejected']];

function ReceiptThumbnail({ payment, customerName, compact = false }) {
  const url = proofUrl(payment);
  const image = payment.mimeType?.startsWith('image/');
  return image
    ? <span className={`admin-payment-receipt-thumb${compact ? ' is-compact' : ''}`} aria-label={`${customerName} payment receipt`}>
        <img src={url} crossOrigin="use-credentials" alt="" loading="lazy"/>
      </span>
    : <span className={`admin-payment-receipt-file${compact ? ' is-compact' : ''}`} aria-label={payment.originalName || 'PDF receipt'}>
        <b aria-hidden="true">PDF</b>{!compact && <small>{payment.originalName}</small>}
      </span>;
}

function PaymentProofDetail({ payment, customerName }) {
  const { t } = useLanguage();
  const url = proofUrl(payment);
  if (!payment.mimeType?.startsWith('image/')) return <a className="admin-payment-drawer-pdf" href={url} target="_blank" rel="noopener noreferrer"><span aria-hidden="true">PDF</span><span><T>Open PDF receipt</T> ↗</span><small>{payment.originalName}</small></a>;
  return <a className="admin-payment-drawer-image" href={url} target="_blank" rel="noopener noreferrer"><img src={url} crossOrigin="use-credentials" alt={`${customerName} payment receipt`}/><span>{t('Open full-size image')} ↗</span></a>;
}

function PaymentOrderDrawer({ entry, onClose, onReviewPayment, onAdvanceOrder }) {
  const { t, language } = useLanguage();
  const [busy, setBusy] = useState(false);
  const { order, payment } = entry;
  const customer = order.customer || {};
  const customerName = customer.name || t('Customer');
  const itemCount = (order.items || []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const fulfillment = order.status === 'paid'
    ? { status: 'processing', label: 'Start preparing' }
    : order.status === 'processing'
      ? { status: 'ready', label: 'Mark ready for delivery' }
      : order.status === 'ready'
        ? { status: 'completed', label: 'Mark delivered' }
        : null;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = event => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [onClose]);

  const runAction = async action => {
    setBusy(true);
    try { await action(); }
    finally { setBusy(false); }
  };

  return <div className="admin-payment-drawer-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="admin-payment-drawer" role="dialog" aria-modal="true" aria-labelledby="admin-payment-drawer-title" tabIndex="-1">
      <header className="admin-payment-drawer-header">
        <div><p><T>ORDER</T></p><h2 id="admin-payment-drawer-title">#{shortId(order)}</h2></div>
        <span className={`admin-payment-order-status status-${order.status}`}><i aria-hidden="true"/>{t(orderStatus(order))}</span>
        <button className="admin-payment-drawer-close" type="button" onClick={onClose} aria-label={t('Close order details')}>×</button>
      </header>
      <div className="admin-payment-drawer-scroll">
        <section className="admin-payment-customer-card">
          <span className="admin-payment-customer-avatar" aria-hidden="true">{initials(customerName)}</span>
          <div><strong>{customerName}</strong><small>{customer.phone || t('Phone not provided')}</small></div>
        </section>
        <div className="admin-payment-info-grid">
          <article><small><T>PHONE</T></small>{customer.phone ? <a href={`tel:${String(customer.phone).replace(/[^+0-9]/g, '')}`}>{customer.phone}</a> : <span><T>Not provided</T></span>}</article>
          <article><small><T>DELIVER TO</T></small><span><T>Not recorded</T></span></article>
          <article><small><T>PAYMENT</T></small><strong><T>{methodName(payment.paymentMethod)}</T></strong></article>
          <article><small><T>PLACED</T></small><strong>{dateLabel(order.createdAt, language)}</strong></article>
        </div>

        <section className="admin-payment-drawer-section">
          <div className="admin-payment-drawer-section-heading"><h3><T>ITEMS</T></h3><span>{itemCount} <T>{itemCount === 1 ? 'item' : 'items'}</T></span></div>
          <ul className="admin-payment-drawer-items">
            {(order.items || []).map(item => {
              const quantity = Math.max(1, Number(item.quantity) || 1);
              return <li key={`${item.code}-${item.name}`}>
                <span className="admin-payment-item-icon" aria-hidden="true">A</span>
                <span className="admin-payment-item-name"><strong>{item.name}</strong><small>{item.code ? `${item.code} · ` : ''}{quantity} ×</small></span>
              </li>;
            })}
          </ul>
        </section>

        <section className="admin-payment-total-card">
          <div className="admin-payment-total-row"><span><T>Order total</T></span><strong>{money(order.totalETB, language)}</strong></div>
        </section>

        <section className="admin-payment-drawer-section admin-payment-proof-section">
          <div className="admin-payment-drawer-section-heading"><h3><T>PAYMENT PROOF</T></h3><span className={`admin-status admin-payment-status-${payment.status}`}><T>{paymentStatus(payment.status)}</T></span></div>
          {payment.amountETB != null && <p className="admin-payment-reported-amount"><span><T>Customer reported</T></span><strong>{money(payment.amountETB, language)}</strong></p>}
          <PaymentProofDetail payment={payment} customerName={customerName}/>
          <small className="admin-payment-proof-meta">{[payment.originalName, Number(payment.size) > 0 ? `${(Number(payment.size) / 1024).toFixed(0)} KB` : '', dateLabel(payment.createdAt, language)].filter(Boolean).join(' · ')}</small>
          {payment.rejectionReason && <p className="admin-rejection-note">{payment.rejectionReason}</p>}
        </section>
      </div>

      <footer className="admin-payment-drawer-actions">
        {payment.status === 'submitted' && <>
          <button className="admin-secondary-button is-danger" type="button" disabled={busy} onClick={() => runAction(() => onReviewPayment(payment, 'rejected'))}><T>Reject proof</T></button>
          <button className="admin-primary-button" type="button" disabled={busy} onClick={() => runAction(() => onReviewPayment(payment, 'approved'))}><T>Approve payment</T><span aria-hidden="true">✓</span></button>
        </>}
        {fulfillment && <button className="admin-payment-delivery-button" type="button" disabled={busy} onClick={() => runAction(() => onAdvanceOrder(order, fulfillment.status))}><span aria-hidden="true">⇢</span><T>{fulfillment.label}</T></button>}
        {!fulfillment && payment.status !== 'submitted' && <span className="admin-payment-drawer-done"><i aria-hidden="true"/> <T>{paymentStatus(payment.status)}</T></span>}
      </footer>
    </aside>
  </div>;
}

export default function AdminPayments({ orders, pendingPaymentProofs, onReviewPayment, onAdvanceOrder, onRefresh }) {
  const { t, language } = useLanguage();
  const [selectedPaymentId, setSelectedPaymentId] = useState('');
  const [busyPaymentId, setBusyPaymentId] = useState('');
  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('all');
  const allPayments = useMemo(() => orders.flatMap(order => (order.payments || []).map(payment => ({ order, payment })))
    .sort((a, b) => new Date(b.payment.createdAt || 0) - new Date(a.payment.createdAt || 0)), [orders]);
  const visiblePayments = filterAdminRecords(allPayments, {
    query: paymentSearch,
    search: ({ order, payment }) => [
      order.id, order.customer?.name, order.customer?.phone,
      payment.reference, payment.transactionReference, payment.referenceNumber,
      payment.paymentMethod, ...(order.items || []).flatMap(item => [item.name, item.code])
    ],
    predicate: ({ payment }) => paymentStatus === 'all' || payment.status === paymentStatus
  });
  const pending = visiblePayments.filter(entry => entry.payment.status === 'submitted');
  const verified = visiblePayments.filter(entry => entry.payment.status === 'approved');
  const rejected = visiblePayments.filter(entry => entry.payment.status === 'rejected');
  const selectedEntry = allPayments.find(entry => entry.payment.id === selectedPaymentId);
  const count = pendingPaymentProofs ?? allPayments.filter(entry => entry.payment.status === 'submitted').length;
  const clearPaymentFilters = () => { setPaymentSearch(''); setPaymentStatus('all'); };
  const handleReviewPayment = async (payment, status) => {
    setBusyPaymentId(payment.id);
    try { await onReviewPayment(payment, status); }
    finally { setBusyPaymentId(''); }
  };

  return <>
    <section className="admin-content-section admin-payments-page">
      <div className="admin-section-heading"><div><p className="admin-eyebrow"><T>PAYMENT VERIFICATION</T></p><h2><T>Payments</T></h2><p><T>Review customer receipts, verify payment details, and update order fulfillment.</T></p></div><button className="admin-secondary-button" type="button" onClick={onRefresh}><span aria-hidden="true">⟳</span> <T>Refresh payments</T></button></div>
      <div className="admin-payment-how-banner"><span aria-hidden="true">▣</span><div><strong><T>How payment verification works</T></strong><p><T>Customers who pay by bank transfer or Telebirr upload a receipt. Check the expected amount and payment method against the order before approving. Rejecting a proof lets the customer submit a corrected one.</T></p></div></div>
      <AdminFilterBar
        search={paymentSearch}
        onSearchChange={setPaymentSearch}
        searchLabel="Search payments"
        searchPlaceholder="Search by order, customer, or reference"
        filter={paymentStatus}
        onFilterChange={setPaymentStatus}
        filterLabel="Filter payment status"
        filterOptions={paymentFilterOptions}
        resultCount={visiblePayments.length}
        totalCount={allPayments.length}
        onClear={clearPaymentFilters}
      />

      <section className="admin-payment-queue-section" aria-labelledby="pending-payments-title">
        <div className="admin-payment-section-title"><h2 id="pending-payments-title"><T>Waiting for verification</T><span>{count}</span></h2><button className="admin-payment-refresh" type="button" onClick={onRefresh} aria-label={t('Refresh payments')}>⟳</button></div>
        {!pending.length ? <div className="admin-payment-empty"><span aria-hidden="true">✓</span><div><strong><T>{paymentSearch || paymentStatus !== 'all' ? 'No payments match your filters.' : 'No payments waiting for verification.'}</T></strong><small><T>{paymentSearch || paymentStatus !== 'all' ? 'Clear the filters to see all payment receipts.' : 'New payment receipts will appear here.'}</T></small></div></div> : <div className="admin-payment-pending-grid">
          {pending.map(({ order, payment }) => {
            const customerName = order.customer?.name || t('Customer');
            const expected = money(order.totalETB, language);
            const productSummary = (order.items || []).map(item => `${item.name} × ${item.quantity}`).join(' · ') || '—';
            const reference = payment.reference || payment.transactionReference || payment.referenceNumber;
            return <article className="admin-pending-payment-card" key={payment.id}>
              <button className="admin-pending-payment-open" type="button" onClick={() => setSelectedPaymentId(payment.id)} aria-label={`${t('View order details')} ${shortId(order)}`}>
                <span className="admin-pending-receipt"><ReceiptThumbnail payment={payment} customerName={customerName}/></span>
                <span className="admin-pending-payment-copy">
                  <span className="admin-pending-customer"><span className="admin-payment-customer-avatar" aria-hidden="true">{initials(customerName)}</span><span><strong>{customerName}</strong><small>#{shortId(order)} · {ageLabel(payment.createdAt, t)}</small></span></span>
                  <span className="admin-pending-expected"><small><T>EXPECTED AMOUNT</T></small><strong>{expected}</strong></span>
                  <span className="admin-pending-chips"><span className={`payment-method-chip method-${payment.paymentMethod || 'unknown'}`}><T>{methodName(payment.paymentMethod)}</T></span>{reference && <span className="admin-payment-reference"><T>Ref</T> {reference}</span>}{payment.amountETB != null && <span className="admin-payment-reference"><T>Receipt</T> {money(payment.amountETB, language)}</span>}</span>
                  <span className="admin-pending-products">{productSummary}</span>
                  <span className="admin-pending-view-link"><T>View order details</T> →</span>
                </span>
              </button>
              <div className="admin-pending-actions"><button className="admin-secondary-button is-danger" type="button" disabled={busyPaymentId === payment.id} onClick={() => handleReviewPayment(payment, 'rejected')}><T>Reject</T></button><button className="admin-primary-button" type="button" disabled={busyPaymentId === payment.id} onClick={() => handleReviewPayment(payment, 'approved')}><T>Approve</T><span aria-hidden="true">✓</span></button></div>
            </article>;
          })}
        </div>}
      </section>

      <section className="admin-payment-recent-section" aria-labelledby="verified-payments-title">
        <div className="admin-payment-section-title"><h2 id="verified-payments-title"><T>Recently verified</T></h2><span className="admin-payment-recent-count">{verified.length}</span></div>
        <div className="admin-verified-table-wrap">
          <table className="admin-verified-table">
            <thead><tr><th scope="col"><T>Order</T></th><th scope="col"><T>Customer</T></th><th scope="col"><T>Amount</T></th><th scope="col"><T>Method</T></th><th scope="col"><T>Result</T></th><th scope="col"><T>Screenshot</T></th></tr></thead>
            <tbody>{verified.length ? verified.slice(0, 12).map(({ order, payment }) => {
              const customerName = order.customer?.name || t('Customer');
              return <tr key={payment.id}>
                <td data-label={t('Order')}><button className="admin-verified-order-link" type="button" onClick={() => setSelectedPaymentId(payment.id)}>#{shortId(order)}</button><small>{ageLabel(payment.createdAt, t)}</small></td>
                <td data-label={t('Customer')}><div className="admin-verified-customer"><span className="admin-payment-customer-avatar" aria-hidden="true">{initials(customerName)}</span><span><strong>{customerName}</strong><small>{order.customer?.phone || '—'}</small></span></div></td>
                <td data-label={t('Amount')}><strong>{money(payment.amountETB ?? order.totalETB, language)}</strong></td>
                <td data-label={t('Method')}><span className={`payment-method-chip method-${payment.paymentMethod || 'unknown'}`}><T>{methodName(payment.paymentMethod)}</T></span></td>
                <td data-label={t('Result')}><span className="admin-verified-result"><i aria-hidden="true"/> <T>Approved</T></span></td>
                <td data-label={t('Screenshot')}><button className="admin-verified-proof-button" type="button" onClick={() => setSelectedPaymentId(payment.id)} aria-label={`${t('Open payment details')} ${shortId(order)}`}><ReceiptThumbnail payment={payment} customerName={customerName} compact/></button></td>
              </tr>;
            }) : <tr><td className="admin-verified-empty" colSpan="6"><T>No verified payments yet.</T></td></tr>}</tbody>
          </table>
        </div>
      </section>

      {rejected.length > 0 && <details className="admin-payment-rejected-list"><summary><T>Rejected receipts</T><span>{rejected.length}</span></summary><div className="admin-payment-rejected-items">{rejected.map(({ order, payment }) => <button key={payment.id} type="button" onClick={() => setSelectedPaymentId(payment.id)}><span>#{shortId(order)} · {order.customer?.name || t('Customer')}</span><small>{payment.rejectionReason || t('Rejected')}</small></button>)}</div></details>}
    </section>
    {selectedEntry && <PaymentOrderDrawer entry={selectedEntry} onClose={() => setSelectedPaymentId('')} onReviewPayment={handleReviewPayment} onAdvanceOrder={onAdvanceOrder}/>}
  </>;
}
