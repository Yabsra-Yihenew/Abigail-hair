import { useCallback, useEffect, useState } from 'react';
import { api, send } from '../lib/api';
import { T } from '../context/LanguageContext';
import AdminFilterBar from '../components/AdminFilterBar';
import AdminAccessMatrix from '../components/AdminAccessMatrix';
import { filterAdminRecords } from '../lib/adminFilters';

const emptyForm = () => ({ name: '', username: '', password: '', enabled: true });
const userFilterOptions = [['all', 'All accounts'], ['active', 'Active'], ['inactive', 'Inactive'], ['owner', 'Owner'], ['staff', 'Staff']];

export default function AdminTeam({ onAuthExpired }) {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userStatus, setUserStatus] = useState('all');
  const visibleUsers = filterAdminRecords(users, {
    query: userSearch,
    search: user => [user.name, user.username, user.role],
    predicate: user => userStatus === 'all'
      || (userStatus === 'active' && user.enabled !== false)
      || (userStatus === 'inactive' && user.enabled === false)
      || user.role === userStatus
  });
  const clearUserFilters = () => { setUserSearch(''); setUserStatus('all'); };

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await api('/staff/users');
      setUsers(result.items || []);
    } catch (err) {
      if (err.status === 401) onAuthExpired?.();
      setError(err.message);
    } finally { setLoading(false); }
  }, [onAuthExpired]);

  useEffect(() => { load(); }, [load]);
  const openNew = () => { setForm({ ...emptyForm(), isNew: true }); setError(''); setNotice(''); };
  const openEdit = user => { setForm({ ...user, password: '', isNew: false }); setError(''); setNotice(''); };
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));

  const save = async event => {
    event.preventDefault();
    if (!form) return;
    setSaving(true); setError(''); setNotice('');
    const payload = { name: form.name, username: form.username, enabled: form.enabled };
    if (form.password) payload.password = form.password;
    try {
      if (form.isNew) await send('/staff/users', 'POST', payload);
      else await send(`/staff/users/${encodeURIComponent(form.id)}`, 'PATCH', payload);
      setForm(null); setNotice(form.isNew ? 'Staff account created.' : 'Staff account updated.');
      await load();
    } catch (err) {
      if (err.status === 401) onAuthExpired?.();
      setError(err.message);
    } finally { setSaving(false); }
  };

  const toggle = async user => {
    setError(''); setNotice('');
    try {
      await send(`/staff/users/${encodeURIComponent(user.id)}`, 'PATCH', { enabled: user.enabled === false });
      setNotice(user.enabled === false ? 'Staff account activated.' : 'Staff account deactivated.');
      await load();
    } catch (err) {
      if (err.status === 401) onAuthExpired?.();
      setError(err.message);
    }
  };

  const remove = async user => {
    if (!window.confirm(`Remove the staff account for “${user.name || user.username}”? They will no longer be able to sign in.`)) return;
    setError(''); setNotice('');
    try {
      await send(`/staff/users/${encodeURIComponent(user.id)}`, 'DELETE', {});
      setNotice('Staff account removed.');
      await load();
    } catch (err) {
      if (err.status === 401) onAuthExpired?.();
      setError(err.message);
    }
  };

  return <section className="admin-content-section admin-team-section">
    <div className="admin-section-heading"><div><p className="admin-eyebrow"><T>OWNER CONTROLS</T></p><h2><T>Staff management</T></h2><p><T>Create individual staff logins, reset a staff password, or deactivate access when a team member leaves.</T></p></div><button className="admin-primary-button" type="button" onClick={openNew}><T>Add staff account</T></button></div>
    <div className="admin-owner-note"><span aria-hidden="true">♙</span><p><strong><T>Owner account protected</T></strong><br/><T>The owner account cannot be removed or changed to a staff role here. Its initial login is provisioned from server configuration; owners can update their own profile. Staff accounts can work in orders, payments, products, guides, and packages, but cannot manage team members or Telegram settings.</T></p></div>
    <AdminFilterBar
      search={userSearch}
      onSearchChange={setUserSearch}
      searchLabel="Search staff accounts"
      searchPlaceholder="Search by name, username, or role"
      filter={userStatus}
      onFilterChange={setUserStatus}
      filterLabel="Filter staff accounts"
      filterOptions={userFilterOptions}
      resultCount={visibleUsers.length}
      totalCount={users.length}
      onClear={clearUserFilters}
    />
    <AdminAccessMatrix/>
    <p className={`admin-inline-notice${error ? ' is-error' : notice ? ' is-success' : ''}`} role="status" aria-live="polite">{error || (notice && <T>{notice}</T>)}</p>
    {form && <form className="staff-card form-grid admin-form-card" onSubmit={save}>
      <h3><T>{form.isNew ? 'New staff account' : 'Edit staff account'}</T></h3>
      <label><T>Display name</T><input name="name" required maxLength="80" autoComplete="name" value={form.name || ''} onChange={event => update('name', event.target.value)}/></label>
      <label><T>Username</T><input name="username" required minLength="3" maxLength="100" autoComplete="username" value={form.username || ''} onChange={event => update('username', event.target.value)}/></label>
      <label className="wide"><T>{form.isNew ? 'Temporary password' : 'Reset password (optional)'}</T><input name="password" type="password" required={form.isNew} minLength="12" maxLength="1024" autoComplete="new-password" value={form.password || ''} onChange={event => update('password', event.target.value)}/><small><T>Use at least 12 characters. Share a temporary password privately and ask the staff member to change it after signing in.</T></small></label>
      {!form.isNew && <label className="check-label wide"><input type="checkbox" checked={form.enabled !== false} onChange={event => update('enabled', event.target.checked)}/><T>Account can sign in</T></label>}
      <div className="form-actions"><button className="admin-primary-button" type="submit" disabled={saving}><T>{saving ? 'Saving…' : 'Save account'}</T></button><button className="admin-secondary-button" type="button" onClick={() => setForm(null)}><T>Cancel</T></button></div>
    </form>}
    {loading ? <div className="loading-state"><T>Loading staff accounts…</T></div> : visibleUsers.length ? <div className="admin-team-list">
      {visibleUsers.map(user => <article className={`admin-team-card${user.enabled === false ? ' is-disabled' : ''}`} key={user.id}>
        <span className="admin-team-avatar" aria-hidden="true">{String(user.name || user.username || '?').split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span>
        <div className="admin-team-identity"><strong>{user.name || user.username}</strong><span>@{user.username}</span></div>
        <span className={`admin-role-pill role-${user.role}`}><T>{user.role === 'owner' ? 'Owner' : 'Staff'}</T></span>
        <span className={`admin-account-state${user.enabled === false ? ' is-off' : ''}`}><i aria-hidden="true" /><T>{user.enabled === false ? 'Inactive' : 'Active'}</T></span>
        {user.role === 'owner' ? <span className="admin-team-protected"><T>Protected</T></span> : <div className="admin-team-actions">
          <button className="admin-secondary-button" type="button" onClick={() => openEdit(user)}><T>Edit</T></button>
          <button className="admin-secondary-button" type="button" onClick={() => toggle(user)}><T>{user.enabled === false ? 'Activate' : 'Deactivate'}</T></button>
          <button className="admin-secondary-button is-danger" type="button" onClick={() => remove(user)}><T>Remove</T></button>
        </div>}
      </article>)}
    </div> : users.length ? <div className="admin-empty-state"><span className="admin-empty-icon">⌕</span><h3><T>No staff accounts match your filters.</T></h3><p><T>Clear the filters to see every staff account.</T></p><button className="admin-secondary-button" type="button" onClick={clearUserFilters}><T>Clear filters</T></button></div> : <div className="admin-empty-state"><span className="admin-empty-icon">♙</span><h3><T>No staff accounts yet</T></h3><p><T>Add a named staff login for people who help process orders. Do not share the owner password.</T></p><button className="admin-primary-button" type="button" onClick={openNew}><T>Add staff account</T></button></div>}
  </section>;
}
