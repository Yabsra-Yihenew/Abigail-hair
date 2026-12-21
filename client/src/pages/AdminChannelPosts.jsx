import { useCallback, useEffect, useState } from 'react';
import { api, send } from '../lib/api';
import { safeImage } from '../lib/utils';
import { T } from '../context/LanguageContext';
import AdminFilterBar from '../components/AdminFilterBar';
import { filterAdminRecords } from '../lib/adminFilters';

const newDraft = () => ({ title: '', body: '', imageUrl: '', isNew: true });
const postFilterOptions = [['all', 'All drafts'], ['with-image', 'With image'], ['without-image', 'Without image']];

export default function AdminChannelPosts({ onAuthExpired }) {
  const [posts, setPosts] = useState([]);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [postSearch, setPostSearch] = useState('');
  const [postFilter, setPostFilter] = useState('all');
  const visiblePosts = filterAdminRecords(posts, {
    query: postSearch,
    search: post => [post.title, post.body, post.createdBy],
    predicate: post => postFilter === 'all'
      || (postFilter === 'with-image' && Boolean(post.imageUrl))
      || (postFilter === 'without-image' && !post.imageUrl)
  });
  const clearPostFilters = () => { setPostSearch(''); setPostFilter('all'); };

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setPosts((await api('/staff/channel-posts')).items || []); }
    catch (err) {
      if (err.status === 401) onAuthExpired?.();
      setError(err.message);
    } finally { setLoading(false); }
  }, [onAuthExpired]);
  useEffect(() => { load(); }, [load]);

  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const save = async event => {
    event.preventDefault();
    if (!form) return;
    setSaving(true); setError(''); setNotice('');
    const payload = { title: form.title, body: form.body, imageUrl: form.imageUrl };
    try {
      if (form.isNew) await send('/staff/channel-posts', 'POST', payload);
      else await send(`/staff/channel-posts/${encodeURIComponent(form.id)}`, 'PATCH', payload);
      setForm(null); setNotice(form.isNew ? 'Draft created.' : 'Draft saved.');
      await load();
    } catch (err) {
      if (err.status === 401) onAuthExpired?.();
      setError(err.message);
    } finally { setSaving(false); }
  };

  const remove = async post => {
    if (!window.confirm(`Delete the draft “${post.title}”?`)) return;
    setError(''); setNotice('');
    try {
      await send(`/staff/channel-posts/${encodeURIComponent(post.id)}`, 'DELETE', {});
      setNotice('Draft deleted.');
      await load();
    } catch (err) {
      if (err.status === 401) onAuthExpired?.();
      setError(err.message);
    }
  };

  const copy = async post => {
    try {
      await navigator.clipboard.writeText(`${post.title}\n\n${post.body}`);
      setNotice('Post text copied. Paste it into Telegram yourself when ready.'); setError('');
    } catch { setError('Clipboard access was not available in this browser.'); }
  };

  return <section className="admin-content-section admin-posts-section">
    <div className="admin-section-heading"><div><p className="admin-eyebrow"><T>MARKETING · TELEGRAM CHANNEL PREPARATION</T></p><h2><T>Channel post drafts</T></h2><p><T>Prepare product updates and announcements, then copy the text into your Telegram channel yourself.</T></p></div><div className="admin-section-heading-actions"><button className="admin-secondary-button" type="button" onClick={load} disabled={loading}><T>Refresh</T></button><button className="admin-primary-button" type="button" onClick={() => { setForm(newDraft()); setError(''); setNotice(''); }}><T>New post draft</T></button></div></div>
    <div className="admin-draft-warning"><span aria-hidden="true">✎</span><p><strong><T>Drafts only — nothing is sent or published.</T></strong><br/><T>These drafts are stored in the shop database. The configured bot sends payment alerts and customer replies; no channel credentials or publish action are connected.</T></p></div>
    <p className={`admin-inline-notice${error ? ' is-error' : notice ? ' is-success' : ''}`} role="status" aria-live="polite">{error || (notice && <T>{notice}</T>)}</p>
    {form && <form className="staff-card form-grid admin-form-card" onSubmit={save}>
      <h3><T>{form.isNew ? 'New post draft' : 'Edit post draft'}</T></h3>
      <label className="wide"><T>Post title</T><input name="title" required maxLength="100" value={form.title} onChange={event => update('title', event.target.value)}/></label>
      <label className="wide"><T>Post text</T><textarea name="body" required maxLength="3000" rows="8" value={form.body} onChange={event => update('body', event.target.value)}/><small>{form.body.length}/3000</small></label>
      <label className="wide"><T>Image URL (optional)</T><input name="imageUrl" type="text" maxLength="500" placeholder="https://… or assets/image.jpg" value={form.imageUrl || ''} onChange={event => update('imageUrl', event.target.value)}/><small><T>Use an HTTPS image link or a local assets/ path. This does not upload or publish the image.</T></small></label>
      <div className="form-actions"><button className="admin-primary-button" type="submit" disabled={saving}><T>{saving ? 'Saving…' : 'Save draft'}</T></button><button className="admin-secondary-button" type="button" onClick={() => setForm(null)}><T>Cancel</T></button></div>
    </form>}
    <AdminFilterBar
      search={postSearch}
      onSearchChange={setPostSearch}
      searchLabel="Search post drafts"
      searchPlaceholder="Search by title, text, or author"
      filter={postFilter}
      onFilterChange={setPostFilter}
      filterLabel="Filter post drafts"
      filterOptions={postFilterOptions}
      resultCount={visiblePosts.length}
      totalCount={posts.length}
      onClear={clearPostFilters}
    />
    {loading ? <div className="loading-state"><T>Loading post drafts…</T></div> : visiblePosts.length ? <div className="admin-post-list">{visiblePosts.map(post => {
      const image = safeImage(post.imageUrl);
      return <article className="admin-post-card" key={post.id}>
        {image && <img className="admin-post-image" src={image} alt="" loading="lazy"/>}
        <div className="admin-post-copy"><div className="admin-post-meta"><span className="admin-role-pill"><T>Draft</T></span><small>{post.createdBy ? `${post.createdBy} · ` : ''}{new Date(post.updatedAt || post.createdAt).toLocaleDateString()}</small></div><h3>{post.title}</h3><p>{post.body}</p></div>
        <div className="admin-post-actions"><button className="admin-secondary-button" type="button" onClick={() => copy(post)}><T>Copy text</T></button><button className="admin-secondary-button" type="button" onClick={() => { setForm({ ...post, isNew: false }); setError(''); setNotice(''); }}><T>Edit</T></button><button className="admin-secondary-button is-danger" type="button" onClick={() => remove(post)}><T>Delete</T></button></div>
      </article>;
    })}</div> : posts.length ? <div className="admin-empty-state"><span className="admin-empty-icon">⌕</span><h3><T>No drafts match your filters.</T></h3><p><T>Clear the filters to see every post draft.</T></p><button className="admin-secondary-button" type="button" onClick={clearPostFilters}><T>Clear filters</T></button></div> : <div className="admin-empty-state"><span className="admin-empty-icon">✎</span><h3><T>No drafts yet</T></h3><p><T>Create a draft, save it privately, and copy the text into Telegram when it is ready to publish.</T></p><button className="admin-primary-button" type="button" onClick={() => setForm(newDraft())}><T>Create first draft</T></button></div>}
  </section>;
}
