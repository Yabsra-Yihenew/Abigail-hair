import { useMemo, useState } from 'react';
import { apiUrl } from '../lib/api';
import { T, useLanguage } from '../context/LanguageContext';

const orderStatuses = {
  pending_review: 'Needs review',
  awaiting_payment: 'Awaiting payment',
  payment_submitted: 'Payment submitted',
  paid: 'Paid',
  processing: 'Processing',
  ready: 'Ready',
  completed: 'Completed',
  cancelled: 'Cancelled'
};
const money = value => value == null || value === '' ? '—' : `ETB ${Number(value).toLocaleString('en-ET', { maximumFractionDigits: 2 })}`;
const shortId = order => {
  const id = String(order.id || '').toUpperCase();
  return id.length <= 12 ? id : id.slice(0, 8);
};
const methodName = method => method === 'telebirr' ? 'Telebirr' : method === 'bank' ? 'Bank transfer' : 'Not provided (older receipt)';
const isAwaiting = order => ['pending_review', 'awaiting_payment', 'payment_submitted'].includes(order.status);
const isActive = order => ['paid', 'processing', 'ready'].includes(order.status);

function ProofLink({ payment }) {
  const url = payment.proofUrl ? apiUrl(payment.proofUrl) : payment.proofPath || '';
  return payment.mimeType?.startsWith('image/')
    ? <a className="admin-order-proof-link" href={url} target="_blank" rel="noopener noreferrer"><img src={url} crossOrigin="use-credentials" alt="Customer payment receipt" loading="lazy"/><span><T>Open full-size image</T> ↗</span></a>
    : <a className="admin-order-proof-pdf" href={url} target="_blank" rel="noopener noreferrer"><span aria-hidden="true">PDF</span><T>Open PDF receipt</T> ↗</a>;
}

function OrderDetails({ order, onSavePayment, onReviewPayment, onAdvanceOrder }) {
  const { t } = useLanguage();
  return <div className="admin-order-detail">
    <div className="admin-order-item-list">
      <h4><T>Order items</T></h4>
      <ul>{(order.items || []).map(item => <li key={`${item.code}-${item.name}`}><span><b>{item.quantity} ×</b> {item.name}</span><small>{item.code}</small></li>)}</ul>
    </div>
    {order.adminNote && <p className="staff-order-note"><b><T>Staff note:</T></b> {order.adminNote}</p>}
    {['pending_review', 'awaiting_payment'].includes(order.status) && <form className="admin-order-payment-settings" key={`${order.id}-${order.updatedAt}`} onSubmit={event => onSavePayment(event, order)}>
      <h4><T>Confirm total & payment instructions</T></h4>
      <div className="admin-order-payment-fields">
        <label><T>Total amount (ETB)</T><input name="totalETB" type="number" min="0.01" max="100000000" step="0.01" required defaultValue={order.totalETB ?? ''}/></label>
        <label><T>Payment instructions</T><textarea name="paymentInstructions" rows="4" maxLength="4000" required defaultValue={order.paymentInstructions || ''} placeholder={t('Add the account or mobile-money details and reference to use.')}/></label>
      </div>
      <button className="admin-secondary-button is-primary" type="submit"><T>Save and send payment details</T></button>
    </form>}
    {order.totalETB != null && <p className="admin-order-total"><T>Confirmed total:</T> <strong>{money(order.totalETB)}</strong></p>}
    {order.paymentInstructions && <div className="admin-order-instructions"><b><T>Payment instructions sent</T></b><p>{order.paymentInstructions}</p></div>}
    {order.payments?.length > 0 && <div className="admin-order-payment-history">
      <h4><T>Payment proofs</T></h4>
      {order.payments.map(payment => <article className="admin-order-payment-record" key={payment.id}>
        <ProofLink payment={payment}/>
        <div className="admin-order-payment-record-info">
          <div className="admin-order-payment-meta"><span className={`admin-status admin-payment-status-${payment.status}`}><T>{payment.status === 'submitted' ? 'Waiting for review' : payment.status === 'approved' ? 'Approved' : 'Rejected'}</T></span><span className={`payment-method-chip method-${payment.paymentMethod || 'unknown'}`}><T>{methodName(payment.paymentMethod)}</T></span></div>
          <span>{Number.isFinite(new Date(payment.createdAt).getTime()) ? new Date(payment.createdAt).toLocaleString() : payment.createdAt}</span>
          {payment.amountETB != null && <span><T>Customer reported:</T> {money(payment.amountETB)}</span>}
          <small>{payment.originalName} · {(Number(payment.size || 0) / 1024).toFixed(0)} KB</small>
          {payment.rejectionReason && <p className="admin-rejection-note">{payment.rejectionReason}</p>}
          {payment.status === 'submitted' && <div className="admin-inline-actions"><button className="admin-small-button is-primary" type="button" onClick={() => onReviewPayment(payment, 'approved')}><T>Approve payment</T></button><button className="admin-small-button is-danger" type="button" onClick={() => onReviewPayment(payment, 'rejected')}><T>Reject proof</T></button></div>}
        </div>
      </article>)}
    </div>}
    {order.status === 'paid' && <div className="admin-order-fulfillment-actions"><button className="admin-secondary-button is-primary" type="button" onClick={() => onAdvanceOrder(order, 'processing')}><T>Mark processing</T></button></div>}
    {order.status === 'processing' && <div className="admin-order-fulfillment-actions"><button className="admin-secondary-button is-primary" type="button" onClick={() => onAdvanceOrder(order, 'ready')}><T>Mark ready</T></button></div>}
    {order.status === 'ready' && <div className="admin-order-fulfillment-actions"><button className="admin-secondary-button is-primary" type="button" onClick={() => onAdvanceOrder(order, 'completed')}><T>Mark completed</T></button></div>}
    {!['payment_submitted', 'paid', 'processing', 'ready', 'completed', 'cancelled'].includes(order.status) && <div className="admin-order-fulfillment-actions"><button className="admin-secondary-button is-danger" type="button" onClick={() => onAdvanceOrder(order, 'cancelled')}><T>Cancel order</T></button></div>}
  </div>;
}

export default function AdminOrders({ orders, onSavePayment, onReviewPayment, onAdvanceOrder, onRefresh, selectedOrderId, filterOptions: suppliedFilterOptions, filter: controlledFilter, onFilterChange, search: controlledSearch, onSearchChange, filterPredicate, searchPredicate, onClearFilters }) {
  const { t } = useLanguage();
  const [internalFilter, setInternalFilter] = useState('all');
  const [internalSearch, setInternalSearch] = useState('');
  const filter = controlledFilter ?? internalFilter;
  const search = controlledSearch ?? internalSearch;
  const updateFilter = onFilterChange || setInternalFilter;
  const updateSearch = onSearchChange || setInternalSearch;
  const [expandedOrderId, setExpandedOrderId] = useState(selectedOrderId || '');
  const counts = useMemo(() => ({
    all: orders.length,
    attention: orders.filter(isAwaiting).length,
    active: orders.filter(isActive).length,
    completed: orders.filter(order => order.status === 'completed').length
  }), [orders]);
  const filters = suppliedFilterOptions || [['all', 'All orders', counts.all], ['attention', 'Needs attention', counts.attention], ['active', 'In progress', counts.active], ['completed', 'Completed', counts.completed]];
  const query = search.trim().toLocaleLowerCase();
  const visible = orders.filter(order => {
    const matchesFilter = filterPredicate
      ? filterPredicate(order, filter)
      : filter === 'all' || (filter === 'attention' && isAwaiting(order)) || (filter === 'active' && isActive(order)) || (filter === 'completed' && order.status === 'completed');
    const haystack = [order.id, order.customer?.name, order.customer?.phone, ...(order.items || []).flatMap(item => [item.name, item.code])].join(' ').toLocaleLowerCase();
    const matchesSearch = searchPredicate ? searchPredicate(order, query) : !query || haystack.includes(query);
    return matchesFilter && matchesSearch;
  });

  return <section className="admin-content-section admin-orders-page">
    <div className="admin-section-heading">
      <div><p className="admin-eyebrow"><T>ORDER MANAGEMENT</T></p><h2><T>Orders</T></h2><p><T>Find an order, confirm payment instructions, review its receipts, and update fulfillment.</T></p></div>
      <button className="admin-secondary-button" type="button" onClick={onRefresh}><span aria-hidden="true">⟳</span> <T>Refresh orders</T></button>
    </div>
    <div className="admin-toolbar">
      <div className="admin-filter-tabs" role="tablist" aria-label={t('Filter customer orders')}>
        {filters.map(([key, label, count]) => <button key={key} type="button" role="tab" aria-selected={filter === key} className={filter === key ? 'active' : ''} onClick={() => updateFilter(key)}><T>{label}</T>{count !== undefined && <span>{count}</span>}</button>)}
      </div>
      <label className="admin-search-field"><span aria-hidden="true">⌕</span><span className="sr-only"><T>Search orders</T></span><input type="search" value={search} onChange={event => updateSearch(event.target.value)} placeholder={t('Search by order, customer, or product')}/></label>
      {onClearFilters && (search || filter !== 'all') && <button className="admin-filter-clear" type="button" onClick={onClearFilters}><T>Clear filters</T></button>}
    </div>
    {!visible.length ? <div className="admin-empty-state"><span className="admin-empty-icon" aria-hidden="true">⌕</span><h3><T>{query ? 'No orders match your search.' : 'No customer orders yet'}</T></h3><p><T>New customer orders will appear here when they are placed.</T></p></div> : <div className="admin-orders-table-wrap">
      <table className="admin-orders-table">
        <thead><tr><th scope="col"><T>Order</T></th><th scope="col"><T>Customer</T></th><th scope="col"><T>Items</T></th><th scope="col"><T>Total</T></th><th scope="col"><T>Status</T></th><th scope="col"><T>Details</T></th></tr></thead>
        <tbody>{visible.map(order => {
          const expanded = expandedOrderId === order.id;
          const quantity = (order.items || []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
          return <FragmentOrder key={order.id} order={order} expanded={expanded} quantity={quantity} onToggle={() => setExpandedOrderId(expanded ? '' : order.id)} handlers={{ onSavePayment, onReviewPayment, onAdvanceOrder }}/>
        })}</tbody>
      </table>
    </div>}
  </section>;
}

function FragmentOrder({ order, expanded, quantity, onToggle, handlers }) {
  const { t } = useLanguage();
  const label = orderStatuses[order.status] || order.status;
  const date = order.createdAt ? new Date(order.createdAt) : null;
  return <>
    <tr className={`admin-order-row${expanded ? ' is-expanded' : ''}`}>
      <td data-label={t('Order')}><strong>#{shortId(order)}</strong><small>{date && Number.isFinite(date.getTime()) ? date.toLocaleString() : order.createdAt || '—'}</small></td>
      <td data-label={t('Customer')}><strong>{order.customer?.name || '—'}</strong><a href={`tel:${String(order.customer?.phone || '').replace(/[^+0-9]/g, '')}`}>{order.customer?.phone || '—'}</a></td>
      <td data-label={t('Items')}><span>{quantity} <T>items</T></span><small>{(order.items || []).map(item => item.name).slice(0, 2).join(', ') || '—'}{order.items?.length > 2 ? '…' : ''}</small></td>
      <td data-label={t('Total')}><strong>{money(order.totalETB)}</strong></td>
      <td data-label={t('Status')}><span className={`admin-status admin-status-${order.status}`}><T>{label}</T></span></td>
      <td data-label={t('Details')}><button className="admin-small-button" type="button" aria-expanded={expanded} onClick={onToggle}><T>{expanded ? 'Close' : 'View details'}</T></button></td>
    </tr>
    {expanded && <tr className="admin-order-detail-row"><td colSpan="6"><OrderDetails order={order} {...handlers}/></td></tr>}
  </>;
}
