import { T, useLanguage } from '../context/LanguageContext';
import AdminFilterTabs from './AdminFilterTabs';

export default function AdminFilterBar({
  search = '',
  onSearchChange = () => {},
  searchLabel = 'Search records',
  searchPlaceholder = 'Search',
  filter = 'all',
  onFilterChange = () => {},
  filterLabel = 'Filter by status',
  filterOptions = [],
  resultCount,
  totalCount,
  onClear
}) {
  const { t } = useLanguage();
  const hasFilters = Boolean(search.trim()) || (filterOptions.length > 0 && filter !== 'all');

  return <div className="admin-toolbar admin-filter-bar">
    {filterOptions.length > 0 && <AdminFilterTabs options={filterOptions} value={filter} onChange={onFilterChange} label={filterLabel}/>}
    <label className="admin-search-field">
      <span aria-hidden="true">⌕</span>
      <span className="admin-search-label"><T>{searchLabel}</T></span>
      <input type="search" value={search} onChange={event => onSearchChange(event.target.value)} placeholder={t(searchPlaceholder)} aria-label={t(searchLabel)}/>
    </label>
    {resultCount !== undefined && <span className="admin-filter-result-count" aria-live="polite">{resultCount}{totalCount !== undefined ? ` / ${totalCount}` : ''}</span>}
    {hasFilters && onClear && <button className="admin-filter-clear" type="button" onClick={onClear}><T>Clear filters</T></button>}
  </div>;
}
