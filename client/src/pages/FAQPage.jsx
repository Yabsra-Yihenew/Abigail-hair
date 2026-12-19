import { Navigate, useLocation } from 'react-router-dom';

// FAQs now live at the bottom of the combined How to Use page.
export default function FAQPage() {
  const location = useLocation();
  return <Navigate to={{ pathname: '/guide', search: location.search, hash: location.hash || '#guide-faq-title' }} replace/>;
}
