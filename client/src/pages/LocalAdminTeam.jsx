import { useState } from 'react';
import AdminFilterBar from '../components/AdminFilterBar';
import { T } from '../context/LanguageContext';
import { filterAdminRecords } from '../lib/adminFilters';

const filterOptions = [['all', 'All accounts'], ['active', 'Active'], ['inactive', 'Inactive'], ['owner', 'Owner'], ['staff', 'Staff']];
const emptyForm = () => ({ name: '', username: '', enabled: true, isNew: true });
const newId = () => `demo-staff-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export default function LocalAdminTeam({ users = [], onChange, onNotice }) {
  const [form, setForm] = useState(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const visibleUsers = filterAdminRecords(users, {
    query: search,
    search: user => [user.name, user.username, user.role],
    predicate: user => status === 'all'
      || (status === 'active' && user.enabled !== false)
      || (status === 'inactive' && user.enabled === false)
      || user.role === status
  });
  const commit = nextUsers => onChange?.(nextUsers);
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const openNew = () => { setForm(emptyForm()); };
  const openEdit = user => setForm({ ...user, isNew: false });
  const save = event => {
    event.preventDefault();
    if (!form) return;
    const item = { name: form.name.trim(), username: form.username.trim(), role: form.role || 'staff', enabled: form.enabled !== false };
    const nextUsers = form.isNew
      ? [...users, { ...item, id: newId() }]
      : users.map(user => user.id === form.id ? { ...user, ...item } : user);
    commit(nextUsers);
    setForm(null);
    onNotice?.(form.isNew ? 'Staff account created.' : 'Staff account updated.');
  };
  const toggle = user => {
    if (user.role === 'owner') return;
    commit(users.map(item => item.id === user.id ? { ...item, enabled: item.enabled === false } : item));
    onNotice?.(user.enabled === false ? 'Staff account activated.' : 'Staff account deactivated.');
  };
  const remove = user => {
    if (user.role === 'owner' || !window.confirm(`Remove the staff account for “${user.name || user.username}”?`)) return;
    commit(users.filter(item => item.id !== user.id));
    onNotice?.('Staff account removed.');
  };
  const clearFilters = () => { setSearch(''); setStatus('all'); };

  return <section className="admin-content-section local-demo-team-section">
    <div className="admin-section-heading"><div><p className="admin-eyebrow"><T>TEAM ACCOUNTS</T></p><h2><T>Staff management</T></h2><p><T>Create and manage staff accounts for the workspace.</T></p></div><button className="admin-primary-button" type="button" onClick={openNew}><T>Add staff account</T></button></div>
    <AdminFilterBar search={search} onSearchChange={setSearch} searchLabel="Search staff accounts" searchPlaceholder="Search by name, username, or role" filter={status} onFilterChange={setStatus} filterLabel="Filter staff accounts" filterOptions={filterOptions} resultCount={visibleUsers.length} totalCount={users.length} onClear={clearFilters}/>
    {form && <form className="staff-card form-grid admin-form-card" onSubmit={save}>
      <h3><T>{form.isNew ? 'New staff account' : 'Edit staff account'}</T></h3>
      <label><T>Display name</T><input required maxLength="80" autoComplete="name" value={form.name || ''} onChange={event => update('name', event.target.value)}/></label>
      <label><T>Username</T><input required minLength="3" maxLength="100" autoComplete="username" value={form.username || ''} onChange={event => update('username', event.target.value)}/></label>
      {!form.isNew && <label className="check-label wide"><input type="checkbox" checked={form.enabled !== false} onChange={event => update('enabled', event.target.checked)}/><T>Account can sign in</T></label>}
      <div className="form-actions"><button className="admin-primary-button" type="submit"><T>Save account</T></button><button className="admin-secondary-button" type="button" onClick={() => setForm(null)}><T>Cancel</T></button></div>
    </form>}
    {visibleUsers.length ? <div className="admin-team-list">{visibleUsers.map(user => <article className={`admin-team-card${user.enabled === false ? ' is-disabled' : ''}`} key={user.id}>
      <span className="admin-team-avatar" aria-hidden="true">{String(user.name || user.username || '?').split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span>
      <div className="admin-team-identity"><strong>{user.name || user.username}</strong><span>@{user.username}</span></div>
      <span className={`admin-role-pill role-${user.role}`}><T>{user.role === 'owner' ? 'Owner' : 'Staff'}</T></span>
      <span className={`admin-account-state${user.enabled === false ? ' is-off' : ''}`}><i aria-hidden="true"/><T>{user.enabled === false ? 'Inactive' : 'Active'}</T></span>
      {user.role === 'owner' ? <span className="admin-team-protected"><T>Protected</T></span> : <div className="admin-team-actions"><button className="admin-secondary-button" type="button" onClick={() => openEdit(user)}><T>Edit</T></button><button className="admin-secondary-button" type="button" onClick={() => toggle(user)}><T>{user.enabled === false ? 'Activate' : 'Deactivate'}</T></button><button className="admin-secondary-button is-danger" type="button" onClick={() => remove(user)}><T>Remove</T></button></div>}
    </article>)}</div> : users.length ? <div className="admin-empty-state"><span className="admin-empty-icon">⌕</span><h3><T>No staff accounts match your filters.</T></h3><p><T>Clear the filters to see every staff account.</T></p><button className="admin-secondary-button" type="button" onClick={clearFilters}><T>Clear filters</T></button></div> : <div className="admin-empty-state"><span className="admin-empty-icon">♙</span><h3><T>No staff accounts yet</T></h3><p><T>Add a named staff account for the workspace.</T></p><button className="admin-primary-button" type="button" onClick={openNew}><T>Add staff account</T></button></div>}
  </section>;
}
