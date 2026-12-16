import { Link } from 'react-router-dom';
import { FAQ, Question } from '../components/FAQ';
import { T } from '../context/LanguageContext';
import { FAQ_ITEMS } from '../data/faq';

export default function FAQPage() {
  return <main className="faq-page">
    <section className="faq-page-intro section-wrap">
      <p className="eyebrow"><T>ABIGAIL HAIR FOOD · CUSTOMER HELP</T></p>
      <h1><T>Product and order FAQs</T></h1>
      <p><T>Browse answers about ingredients, choosing products, package contents, use directions, prices and ordering.</T></p>
      <div className="faq-page-actions">
        <Link className="button button-dark" to="/shop"><T>Shop products</T></Link>
        <Link className="button button-light" to="/guide"><T>How to use</T></Link>
      </div>
    </section>
    <FAQ items={FAQ_ITEMS} id="faq-page-title" title="Frequently asked questions">
      <Question id="faq-page-question" label="Ask a product question" button="Ask on Telegram" status="Telegram will prepare a message. Choose @Abigailhairfoods and tap Send; it is not sent until you do."/>
    </FAQ>
  </main>;
}
