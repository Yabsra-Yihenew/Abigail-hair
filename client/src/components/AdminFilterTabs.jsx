import { T, useLanguage } from '../context/LanguageContext';

export default function AdminFilterTabs({ options = [], value, onChange, label }) {
  const { t } = useLanguage();

  return <div className="admin-filter-tabs" role="tablist" aria-label={t(label)}>
    {options.map(([optionValue, optionLabel, count]) => <button
      key={optionValue}
      type="button"
      role="tab"
      aria-selected={value === optionValue}
      className={value === optionValue ? 'active' : ''}
      onClick={() => onChange(optionValue)}
    >
      <T>{optionLabel}</T>{count !== undefined && <span>{count}</span>}
    </button>)}
  </div>;
}
