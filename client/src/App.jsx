import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Header, Footer, Float } from './components/Layout';
import Cart, { Toast } from './components/Cart';
import Home from './pages/Home';
import Shop from './pages/Shop';
import Guide from './pages/Guide';
import Contact from './pages/Contact';
import FAQPage from './pages/FAQPage';
import Order from './pages/Order';
import Admin from './pages/Admin';
import { T } from './context/LanguageContext';

function Legacy({ to }) { const location = useLocation(); return <Navigate to={{ pathname: to, search: location.search, hash: location.hash }} replace/>; }
function NotFound() { return <main className="section-wrap"><div className="empty-state"><h1><T>We could not find that page.</T></h1><a className="button button-dark" href="/"><T>Go to shop</T></a></div></main>; }

export default function App() {
  const location = useLocation(); const admin = location.pathname === '/admin' || location.pathname === '/admin/' || location.pathname === '/admin.html'; const demoAdmin = admin && new URLSearchParams(location.search).get('demo') === '1'; const home = location.pathname === '/' || location.pathname === '/index.html';
  useEffect(() => {
    document.body.className = admin ? `staff-page${demoAdmin ? ' staff-demo-page' : ''}` : `modern-store${home ? ' home-page' : ''}`;
    const titles = { '/': 'Abigail Hair Food — Simple, thoughtful care', '/shop': 'Shop — Abigail Hair Food', '/guide': 'How to Use & FAQs — Abigail Hair Food', '/faq': 'FAQs — Abigail Hair Food', '/contact': 'Contact — Abigail Hair Food', '/order': 'Review your bag — Abigail Hair Food', '/admin': 'Staff workspace — Abigail Hair Food' };
    document.title = demoAdmin ? 'Sample staff dashboard — Abigail Hair Food' : location.pathname.startsWith('/order/') ? titles['/order'] : titles[location.pathname] || titles['/'];
    if (location.hash && !location.hash.startsWith('#token=')) requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
    else window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname, location.search, location.hash, admin, demoAdmin, home]);
  return <>{!demoAdmin && <Header admin={admin}/>}<Routes><Route path="/" element={<Home/>}/><Route path="/shop" element={<Shop/>}/><Route path="/guide" element={<Guide/>}/><Route path="/faq" element={<FAQPage/>}/><Route path="/contact" element={<Contact/>}/><Route path="/order" element={<Order/>}/><Route path="/order/:orderId" element={<Order/>}/><Route path="/admin" element={<Admin/>}/><Route path="/index.html" element={<Legacy to="/"/>}/><Route path="/shop.html" element={<Legacy to="/shop"/>}/><Route path="/guide.html" element={<Legacy to="/guide"/>}/><Route path="/faq.html" element={<FAQPage/>}/><Route path="/contact.html" element={<Legacy to="/contact"/>}/><Route path="/order.html" element={<Legacy to="/order"/>}/><Route path="/admin.html" element={<Legacy to="/admin"/>}/><Route path="*" element={<NotFound/>}/></Routes>{!demoAdmin && <Footer home={home} admin={admin}/>}{!admin && <><Cart/><Toast/><Float/></>}</>;
}
