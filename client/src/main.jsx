import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { LanguageProvider } from './context/LanguageContext';
import { StoreProvider } from './context/StoreContext';
import './styles/fonts.css';
import './styles/base.css';
import './styles/refresh.css';
import './styles/language.css';
import './styles/guide.css';
import './styles/order.css';
import './styles/staff.css';
import './styles/orders.css';
import './styles/store.css';
import './styles/app.css';
import './styles/storefront-updates.css';

ReactDOM.createRoot(document.getElementById('root')).render(<React.StrictMode><BrowserRouter><LanguageProvider><StoreProvider><App/></StoreProvider></LanguageProvider></BrowserRouter></React.StrictMode>);
