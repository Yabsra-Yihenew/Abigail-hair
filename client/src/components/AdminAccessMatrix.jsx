import { T } from '../context/LanguageContext';

export default function AdminAccessMatrix() {
  return <section className="admin-access-matrix" aria-labelledby="admin-access-title">
    <div><p className="admin-eyebrow"><T>ACCESS SUMMARY</T></p><h3 id="admin-access-title"><T>What staff can see and do</T></h3></div>
    <div className="admin-access-matrix-grid">
      <article><strong><T>Staff</T></strong><p><T>Dashboard, orders, payments, inventory, guides, packages, and their own profile.</T></p></article>
      <article><strong><T>Owner only</T></strong><p><T>Staff account management, Telegram settings, and channel post drafts.</T></p></article>
    </div>
  </section>;
}
