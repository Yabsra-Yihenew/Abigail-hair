import { T, useLanguage } from '../context/LanguageContext';

export default function AdminMobileNav({ items, activeSection, activeMode, onNavigate, label = 'Staff management sections' }) {
  const { t } = useLanguage();

  return <nav className="admin-mobile-nav" aria-label={t(label)}>
    {items.map(item => {
      const active = item.section === activeSection && (!item.mode || item.mode === activeMode);
      return <button key={item.id} type="button" className={active ? 'active' : ''} aria-current={active ? 'page' : undefined} onClick={() => onNavigate(item)}>
        <span className="admin-mobile-nav-icon" aria-hidden="true">{item.icon}</span>
        <span className="admin-mobile-nav-label"><T>{item.label}</T></span>
        {item.badge > 0 && <span className="admin-mobile-nav-badge" aria-label={`${item.badge} ${t('to review')}`}>{item.badge}</span>}
      </button>;
    })}
  </nav>;
}
