import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { useLanguage, T } from '../context/LanguageContext';
import { money, PHONE, PHONE_LINK, price } from '../lib/utils';

export default function Cart() {
  const { rows, cartOpen, setCartOpen, change, remove } = useStore(); const { t } = useLanguage();
  const panel = useRef(null), close = useRef(null), previous = useRef(null);
  useEffect(() => {
    if (!cartOpen) return;
    previous.current = document.activeElement; document.body.style.overflow = 'hidden'; close.current?.focus();
    const handle = event => {
      if (event.key === 'Escape') setCartOpen(false);
      if (event.key === 'Tab') {
        const focusable = [...panel.current.querySelectorAll('button:not([disabled]),a[href],input')].filter(el => el.offsetParent !== null);
        if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable.at(-1)?.focus(); }
        else if (!event.shiftKey && document.activeElement === focusable.at(-1)) { event.preventDefault(); focusable[0]?.focus(); }
      }
    };
    document.addEventListener('keydown', handle);
    return () => { document.body.style.overflow = ''; document.removeEventListener('keydown', handle); previous.current?.focus(); };
  }, [cartOpen, setCartOpen]);
  const allPriced = rows.length > 0 && rows.every(item => Number(item.product.priceETB) > 0);
  return <><aside ref={panel} role="dialog" aria-modal="true" aria-hidden={!cartOpen} aria-label={t('My shopping bag')} className={`cart-drawer${cartOpen ? ' open' : ''}`} id="cart-drawer" inert={!cartOpen ? '' : undefined}><div className="drawer-head"><div><p className="eyebrow"><T>YOUR BAG</T></p><h2><T>Things you chose</T></h2></div><button ref={close} className="icon-button" type="button" aria-label={t('Close bag')} onClick={() => setCartOpen(false)}>×</button></div><div className="cart-items" id="cart-items">{rows.map(item => <div className="cart-row" key={item.code}><div><h3><T>{item.product.name}</T></h3><small>{item.product.code} · <T>{price(item.product)}</T></small><br/><button className="remove-item" type="button" onClick={() => remove(item.code)}><T>Remove</T></button></div><div className="qty-controls"><button type="button" aria-label={`${t('Decrease')} ${t(item.product.name)} ${t('quantity')}`} onClick={() => change(item.code, -1)}>−</button><span>{item.qty}</span><button type="button" aria-label={`${t('Increase')} ${t(item.product.name)} ${t('quantity')}`} onClick={() => change(item.code, 1)}>+</button></div></div>)}</div>{!rows.length && <div className="cart-empty"><T>Your bag is empty.</T><br/><span><T>Add a product to get started.</T></span></div>}{rows.length > 0 && <p id="cart-total">{allPriced ? `${t('Product subtotal')}: ${money(rows.reduce((sum, item) => sum + item.qty * item.product.priceETB, 0))}` : <T>The shop will confirm your total and payment instructions before you pay.</T>}</p>}<div className="drawer-foot"><p><T>Review your bag, then request an order on the website. The shop will confirm availability, the final total, payment instructions, and delivery.</T></p>{rows.length > 0 && <Link className="button button-dark full-button" to="/order" onClick={() => setCartOpen(false)}><T>Buy now</T> <span>↗</span></Link>}<a className="drawer-contact" href={PHONE_LINK}><T>Or call 0993934070</T></a></div></aside><div className={`scrim${cartOpen ? ' visible' : ''}`} onClick={() => setCartOpen(false)} aria-hidden="true"/></>;
}

export function Toast() { const { notice } = useStore(); return <p id="bag-feedback" className={`bag-feedback${notice ? ' is-visible' : ''}`} role="status" aria-live="polite"><T>{notice}</T></p>; }
