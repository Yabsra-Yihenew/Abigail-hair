import { T, useLanguage } from '../context/LanguageContext';

export default function AdminNavToggle({ collapsed, onToggle, controls }) {
  const { t } = useLanguage();
  const label = collapsed ? 'Expand menu' : 'Minimize menu';

  return <button
    className="admin-nav-toggle"
    type="button"
    aria-controls={controls}
    aria-expanded={!collapsed}
    aria-label={t(label)}
    title={t(label)}
    onClick={onToggle}
  >
    <span aria-hidden="true">{collapsed ? '»' : '«'}</span>
    <span className="admin-nav-toggle-label"><T>{label}</T></span>
  </button>;
}
