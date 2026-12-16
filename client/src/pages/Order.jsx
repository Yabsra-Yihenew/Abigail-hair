import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { T, useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { api, send } from '../lib/api';
import { money } from '../lib/utils';

const statusLabels = {
  pending_review: 'Waiting for the shop to confirm your order',
  awaiting_payment: 'Waiting for your payment',
  payment_submitted: 'Payment proof submitted for review',
  paid: 'Payment confirmed',
  processing: 'Order is being prepared',
  ready: 'Order is ready',
  completed: 'Order completed',
  cancelled: 'Order cancelled'
};

export default function Order() {
  const { rows, count, change, remove, clearCart } = useStore();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { orderId } = useParams();
  const location = useLocation();
  const token = new URLSearchParams(location.hash.slice(1)).get('token') || '';
  const [order, setOrder] = useState(null);
  const [orderLoading, setOrderLoading] = useState(Boolean(orderId));
  const [orderError, setOrderError] = useState('');
  const [createError, setCreateError] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [notice, setNotice] = useState('');
  const [creating, setCreating] = useState(false);
  const [uploading, setUploading] = useState(false);

  const refreshOrder = useCallback(async ({ silent = false } = {}) => {
    if (!orderId || !token) {
      if (!silent) { setOrderError('This order link is incomplete. Open the confirmation link you received.'); setOrderLoading(false); }
      return;
    }
    if (!silent) setOrderLoading(true);
    try {
      const data = await api(`/orders/${encodeURIComponent(orderId)}`, { headers: { 'X-Order-Token': token } });
      setOrder(data.order); setOrderError('');
    } catch (err) { setOrderError(err.message || 'We could not load this order.'); }
    finally { if (!silent) setOrderLoading(false); }
  }, [orderId, token]);

  useEffect(() => {
    if (!orderId) return;
    refreshOrder();
    const timer = window.setInterval(() => refreshOrder({ silent: true }), 20000);
    return () => window.clearInterval(timer);
  }, [orderId, refreshOrder]);

  const createOrder = async event => {
    event.preventDefault(); setCreateError(''); setNotice(''); setCreating(true);
    const form = new FormData(event.currentTarget);
    try {
      const result = await send('/orders', 'POST', {
        customer: { name: String(form.get('customerName') || '').trim(), phone: String(form.get('customerPhone') || '').trim() },
        items: rows.map(item => ({ code: item.code, quantity: item.qty }))
      });
      clearCart();
      navigate(`/order/${encodeURIComponent(result.order.id)}#token=${encodeURIComponent(result.accessToken)}`, { replace: true });
    } catch (err) { setCreateError(err.message || 'Your order could not be created. Please try again.'); }
    finally { setCreating(false); }
  };

  const uploadProof = async event => {
    event.preventDefault(); setUploadError(''); setNotice(''); setUploading(true);
    const form = event.currentTarget;
    const file = form.elements.proof.files?.[0];
    if (!file) { setUploadError(t('Choose a receipt or screenshot first.')); setUploading(false); return; }
    if (file.size > 5 * 1024 * 1024) { setUploadError(t('The file must be 5 MB or smaller.')); setUploading(false); return; }
    const body = new FormData();
    body.append('amountETB', form.elements.amountETB.value);
    body.append('paymentMethod', form.elements.paymentMethod.value);
    body.append('proof', file);
    try {
      const result = await api(`/orders/${encodeURIComponent(orderId)}/payments`, { method: 'POST', body, headers: { 'X-Order-Token': token } });
      setOrder(result.order); setNotice(t('Payment proof uploaded. The shop will review it shortly.')); form.reset();
    } catch (err) { setUploadError(err.message || t('The payment proof could not be uploaded.')); }
    finally { setUploading(false); }
  };

  if (!orderId) return <main className="checkout-page"><div className="checkout-heading"><p className="eyebrow"><T>YOUR ORDER</T></p><h1><T>Review your bag</T><br/><em><T>before you send.</T></em></h1><p><T>Send an order request to the shop. They will confirm the total and payment instructions before you pay.</T></p></div><div className="checkout-layout"><section className="checkout-form-card"><p className="eyebrow"><T>YOUR DETAILS</T></p><h2><T>Who should we contact?</T></h2><form id="checkout-form" onSubmit={createOrder}><label htmlFor="customer-name"><T>Your name</T></label><input id="customer-name" name="customerName" autoComplete="name" maxLength="100" placeholder={t('Type your name')} required/><label htmlFor="customer-phone"><T>Your phone number</T></label><input id="customer-phone" name="customerPhone" type="tel" autoComplete="tel" maxLength="30" placeholder={t('Enter your phone number')} required/><label className="simple-consent"><input type="checkbox" required/><span><T>I agree to share my name and phone number with the shop to handle this order.</T></span></label>{createError && <p className="form-note error" role="alert">{createError}</p>}<button id="place-order" type="submit" className="button button-dark full-button" disabled={!rows.length || creating}><T>{creating ? 'Sending order…' : 'Send order request'}</T></button><p className="form-note" role="status"><T>No payment is taken now. The shop will confirm your total and payment details.</T></p></form></section><aside className="order-summary checkout-summary"><p className="eyebrow"><T>ITEMS YOU CHOSE</T></p><h2><T>Your bag</T></h2><div id="checkout-items" className="checkout-item-list">{rows.map(item => <article className="checkout-line" key={item.code}><div className="checkout-line-copy"><span className="checkout-code">{item.code}</span><h3><T>{item.product.name}</T></h3><p><T>{item.product.description}</T></p><span className="price-confirm"><T>Price confirmed by shop</T></span><button className="remove-item" type="button" onClick={() => remove(item.code)}><T>Remove from bag</T></button></div><div className="qty-controls" aria-label={`${t('Quantity for')} ${t(item.product.name)}`}><button type="button" aria-label={`${t('Decrease')} ${t(item.product.name)} ${t('quantity')}`} onClick={() => change(item.code, -1)}>−</button><span aria-live="polite">{item.qty}</span><button type="button" aria-label={`${t('Increase')} ${t(item.product.name)} ${t('quantity')}`} onClick={() => change(item.code, 1)}>+</button></div></article>)}</div>{!rows.length && <div id="checkout-empty"><p><T>Your bag is empty. Go back to the shop and add a product.</T></p><Link to="/shop" className="button button-dark"><T>Go to shop</T></Link></div>}{rows.length > 0 && <div id="checkout-total" className="checkout-total"><span><T>Items in your bag</T></span>: {count} · <span><T>Total confirmed by the shop</T></span></div>}<p className="summary-note"><T>Today's prices, stock and delivery are confirmed directly by the shop.</T></p><Link to="/shop" className="text-link"><T>← Add another product</T></Link></aside></div></main>;

  if (orderLoading && !order) return <main className="checkout-page"><div className="loading-state"><T>Loading your order…</T></div></main>;
  if (orderError || !order) return <main className="checkout-page"><div className="empty-state"><h1><T>Order link unavailable</T></h1><p>{orderError}</p><Link className="button button-dark" to="/shop"><T>Go to shop</T></Link></div></main>;

  const latestPayment = order.payments?.at(-1);
  return <main className="checkout-page"><div className="checkout-heading"><p className="eyebrow"><T>ORDER REFERENCE</T> · {order.id.slice(0, 8).toUpperCase()}</p><h1><T>Your order</T><br/><em><T>status & payment.</T></em></h1><div className={`order-status status-${order.status}`} aria-live="polite"><T>{statusLabels[order.status] || order.status}</T></div><p><T>This private link is how you return to check your order. Keep it safe and don't share it publicly.</T></p></div><div className="checkout-layout order-status-layout"><section className="checkout-form-card"><p className="eyebrow"><T>ORDER UPDATES</T></p><h2><T>{statusLabels[order.status] || order.status}</T></h2><p><T>We refresh this page automatically while it is open.</T> <button type="button" className="text-link" onClick={() => refreshOrder()}><T>Refresh now</T></button></p>{order.status === 'pending_review' && <p className="form-note"><T>The shop will review your items and confirm a total. Payment instructions will appear here once the order is ready for payment.</T></p>}{order.status === 'awaiting_payment' && <><div className="payment-due"><span><T>Amount to pay</T></span><strong>{money(order.totalETB)}</strong></div><h3><T>Payment instructions</T></h3><div className="payment-instructions">{order.paymentInstructions}</div><form className="payment-proof-form" onSubmit={uploadProof}><label htmlFor="payment-amount"><T>Amount paid (optional)</T></label><input id="payment-amount" name="amountETB" type="number" min="0.01" max="100000000" step="0.01" placeholder={t('Enter the amount on your receipt')}/><label htmlFor="payment-method"><T>How did you pay?</T></label><select id="payment-method" name="paymentMethod" required defaultValue=""><option value="" disabled><T>Select a payment method</T></option><option value="bank"><T>Bank transfer</T></option><option value="telebirr"><T>Telebirr</T></option></select><label htmlFor="payment-proof"><T>Upload payment receipt or screenshot</T></label><input id="payment-proof" name="proof" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required/><small><T>JPG, PNG, WebP, or PDF. Maximum size: 5 MB.</T></small>{uploadError && <p className="form-note error" role="alert">{uploadError}</p>}<button className="button button-dark full-button" type="submit" disabled={uploading}><T>{uploading ? 'Uploading…' : 'Upload payment proof'}</T></button></form></>}{order.status === 'payment_submitted' && <p className="form-note"><T>Your payment proof is with the shop for review. You can leave this page and return with this private link.</T></p>}{order.status === 'paid' && <p className="form-note"><T>Your payment has been confirmed. The shop will contact you about preparation and delivery.</T></p>}{['processing', 'ready', 'completed', 'cancelled'].includes(order.status) && <p className="form-note"><T>The shop will contact you if any more information is needed.</T></p>}{notice && <p className="form-note success" role="status">{notice}</p>}{orderError && <p className="form-note error" role="alert">{orderError}</p>}{latestPayment?.status === 'rejected' && <div className="payment-rejection" role="alert"><b><T>Payment proof needs an update</T></b><p>{latestPayment.rejectionReason}</p><p><T>Upload a corrected receipt using the form above.</T></p></div>}{latestPayment?.status === 'submitted' && <p className="form-note"><T>Payment uploaded on</T> {new Date(latestPayment.createdAt).toLocaleString()}</p>}</section><aside className="order-summary checkout-summary"><p className="eyebrow"><T>ORDER SUMMARY</T></p><h2><T>Your items</T></h2><div className="checkout-item-list">{order.items.map(item => <article className="checkout-line" key={item.code}><div className="checkout-line-copy"><span className="checkout-code">{item.code}</span><h3><T>{item.name}</T></h3><span><T>Quantity</T>: {item.quantity}</span></div></article>)}</div>{order.totalETB != null && <div className="checkout-total"><span><T>Confirmed total</T></span>: {money(order.totalETB)}</div>}<p className="summary-note"><T>Contact the shop if you have questions about this order.</T></p><a className="text-link" href="tel:+251993934070"><T>Call 0993934070</T></a></aside></div></main>;
}
