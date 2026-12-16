import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { resolvePackages, resolveProducts } from '../data/catalog-fallback';
import { cartRows, readCart } from '../lib/utils';

const StoreContext = createContext(null);
export function StoreProvider({ children }) {
  const [products, setProducts] = useState([]);
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [packagesLoading, setPackagesLoading] = useState(true);
  const [error, setError] = useState('');
  const [packagesError, setPackagesError] = useState('');
  const [cart, setCart] = useState(readCart);
  const [cartOpen, setCartOpen] = useState(false);
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true); setPackagesLoading(true); setError(''); setPackagesError('');
    const catalogLoad = api('/catalog')
      .then(catalog => { setProducts(resolveProducts(catalog.items)); setError(''); })
      .catch(() => { setProducts(resolveProducts([])); setError(''); })
      .finally(() => setLoading(false));
    const packageLoad = api('/packages')
      .then(sets => { setPackages(resolvePackages(sets.items)); setPackagesError(''); })
      .catch(() => { setPackages(resolvePackages([])); setPackagesError(''); })
      .finally(() => setPackagesLoading(false));
    await Promise.all([catalogLoad, packageLoad]);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { try { localStorage.setItem('ahf_cart', JSON.stringify(cart)); } catch {} window.dispatchEvent(new Event('ahf:cart-changed')); }, [cart]);
  useEffect(() => { const sync = event => { if (event.key === 'ahf_cart' || event.type === 'pageshow') setCart(readCart()); }; window.addEventListener('storage', sync); window.addEventListener('pageshow', sync); return () => { window.removeEventListener('storage', sync); window.removeEventListener('pageshow', sync); }; }, []);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 4200); return () => clearTimeout(timer); }, [notice]);

  const add = useCallback(code => setCart(current => {
    const existing = current.find(item => item.code === code);
    return existing ? current.map(item => item.code === code ? { ...item, qty: Math.min(20, item.qty + 1) } : item) : [...current, { code, qty: 1 }];
  }), []);
  const change = useCallback((code, delta) => setCart(current => current.map(item => item.code === code ? { ...item, qty: Math.min(20, item.qty + delta) } : item).filter(item => item.qty > 0)), []);
  const remove = useCallback(code => setCart(current => current.filter(item => item.code !== code)), []);
  const addPackage = useCallback(pkg => setCart(current => {
    const next = current.map(item => ({ ...item }));
    for (const entry of pkg.items || []) {
      const item = next.find(x => x.code === entry.code), quantity = Math.max(1, Math.min(20, Number(entry.quantity) || 1));
      if (item) item.qty = Math.min(20, item.qty + quantity); else next.push({ code: entry.code, qty: quantity });
    }
    return next;
  }), []);
  const rows = useMemo(() => cartRows(cart, products), [cart, products]);
  const count = rows.reduce((sum, item) => sum + item.qty, 0);
  return <StoreContext.Provider value={{ products, packages, loading, packagesLoading, error, packagesError, refresh, cart, rows, count, cartOpen, setCartOpen, notice, setNotice, add, change, remove, addPackage, clearCart: () => setCart([]) }}>{children}</StoreContext.Provider>;
}

export function useStore() { return useContext(StoreContext); }
