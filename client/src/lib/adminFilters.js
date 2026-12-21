export function adminSearchText(values) {
  const list = Array.isArray(values) ? values : [values];
  return list
    .flat(Infinity)
    .filter(value => value !== null && value !== undefined && value !== '')
    .join(' ')
    .toLocaleLowerCase();
}

export function filterAdminRecords(items, { query = '', search = () => '', predicate = () => true } = {}) {
  const normalizedQuery = String(query || '').trim().toLocaleLowerCase();
  return items.filter(item => {
    if (!predicate(item)) return false;
    if (!normalizedQuery) return true;
    return adminSearchText(search(item)).includes(normalizedQuery);
  });
}
