import { useEffect, useState } from 'react';
import { send } from '../lib/api';
import { T, useLanguage } from '../context/LanguageContext';
import AdminAccessMatrix from '../components/AdminAccessMatrix';
import AdminWorkspaceActions from '../components/AdminWorkspaceActions';

export default function AdminProfile({ user, onUpdated, onAuthExpired, onExit }) {
  const { t } = useLanguage();
  const [form, setForm] = useState({ name: '', username: '', currentPassword: '', newPassword: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setForm(current => ({ ...current, name: user?.name || '', username: user?.username || '' }));
  }, [user?.name, user?.username]);

  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const save = async event => {
    event.preventDefault();
    setSaving(true); setError(''); setNotice('');
    const payload = { name: form.name, username: form.username };
    if (form.currentPassword || form.newPassword) {
      payload.currentPassword = form.currentPassword;
      payload.newPassword = form.newPassword;
    }
    try {
      const result = await send('/auth/profile', 'PUT', payload);
      onUpdated(result.user);
      setForm(current => ({ ...current, name: result.user.name || '', username: result.user.username, currentPassword: '', newPassword: '' }));
      setNotice('Profile saved.');
    } catch (err) { if (err.status === 401) onAuthExpired?.(); setError(err.message); }
    finally { setSaving(false); }
  };

  return <section className="admin-content-section admin-profile-section">
    <div className="admin-section-heading"><div><p className="admin-eyebrow"><T>ACCOUNT SETTINGS</T></p><h2><T>Your profile</T></h2><p><T>Update the name and username shown in the secure staff workspace. Change your password here too.</T></p></div></div>
    <div className="admin-profile-summary">
      <span className="secure-admin-profile-avatar" aria-hidden="true">{String(user?.name || user?.username || 'A').split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span>
      <div><strong>{user?.name || user?.username}</strong><span>@{user?.username}</span></div>
      <span className="admin-role-pill"><T>{user?.role === 'owner' ? 'Owner' : 'Staff'}</T></span>
    </div>
    <AdminAccessMatrix/>
    <p className={`admin-inline-notice${error ? ' is-error' : notice ? ' is-success' : ''}`} role="status" aria-live="polite">{error || (notice && t(notice))}</p>
    <form className="staff-card form-grid admin-form-card" onSubmit={save}>
      <h3><T>Account details</T></h3>
      <label><T>Display name</T><input name="name" autoComplete="name" required maxLength="80" value={form.name} onChange={event => update('name', event.target.value)}/></label>
      <label><T>Username</T><input name="username" autoComplete="username" required maxLength="100" value={form.username} onChange={event => update('username', event.target.value)}/></label>
      <p className="muted wide"><T>Changing your username does not end the current session. Keep it available for your next sign-in.</T></p>
      <h3 className="wide"><T>Change password</T></h3>
      <label><T>Current password</T><input name="currentPassword" type="password" autoComplete="current-password" maxLength="1024" value={form.currentPassword} onChange={event => update('currentPassword', event.target.value)}/></label>
      <label><T>New password</T><input name="newPassword" type="password" autoComplete="new-password" minLength="12" maxLength="1024" value={form.newPassword} onChange={event => update('newPassword', event.target.value)}/></label>
      <p className="muted wide"><T>Leave both password fields blank to keep your current password. New passwords must be at least 12 characters.</T></p>
      <div className="form-actions"><button className="admin-primary-button" type="submit" disabled={saving}><T>{saving ? 'Saving…' : 'Save profile'}</T></button></div>
    </form>
    <AdminWorkspaceActions onExit={onExit}/>
  </section>;
}
