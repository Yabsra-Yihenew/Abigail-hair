import { useCallback, useEffect, useState } from 'react';
import { api, send } from '../lib/api';
import { T } from '../context/LanguageContext';

function checkedAt(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
}

export default function AdminTelegram({ onAuthExpired, onNavigate }) {
  const [status, setStatus] = useState(null);
  const [lastTest, setLastTest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setStatus(await api('/staff/telegram/status')); }
    catch (err) {
      if (err.status === 401) onAuthExpired?.();
      setError(err.message);
    } finally { setLoading(false); }
  }, [onAuthExpired]);
  useEffect(() => { load(); }, [load]);

  const testBot = async () => {
    setTesting(true); setError(''); setNotice(''); setLastTest(null);
    try {
      const result = await send('/staff/telegram/test', 'POST', {});
      setLastTest(result);
      setNotice(result.botUsername ? `Test message sent by @${result.botUsername}.` : 'Telegram test message sent successfully.');
    } catch (err) {
      if (err.status === 401) onAuthExpired?.();
      setError(err.message);
    } finally { setTesting(false); }
  };

  const configured = Boolean(status?.notificationsConfigured);
  return <section className="admin-content-section admin-telegram-section">
    <div className="admin-section-heading"><div><p className="admin-eyebrow"><T>INTEGRATIONS · PRIVATE SERVER CONFIGURATION</T></p><h2><T>Telegram bot</T></h2><p><T>Check the payment-alert bot and send a real test message to the configured admin chat. Secrets stay on the API server.</T></p></div><button className="admin-secondary-button" type="button" onClick={load} disabled={loading}><span aria-hidden="true">⟳</span><T>Refresh</T></button></div>
    <p className={`admin-inline-notice${error ? ' is-error' : notice ? ' is-success' : ''}`} role="status" aria-live="polite">{error || (notice && <T>{notice}</T>)}</p>
    {loading ? <div className="loading-state"><T>Checking Telegram configuration…</T></div> : <>
      <article className={`admin-bot-card${configured ? ' is-configured' : ' is-missing'}`}>
        <div className="admin-bot-card-icon" aria-hidden="true">➤</div>
        <div className="admin-bot-card-copy"><span className="admin-bot-kicker"><T>PAYMENT ALERTS</T></span><h3><T>{configured ? 'Server credentials are configured' : 'Bot setup is incomplete'}</T></h3><p><T>{configured ? 'Both the bot token and admin chat ID are present. Configuration does not prove the bot can reach Telegram; send a test below.' : 'Add the bot token and admin chat ID to the API server environment, then restart the API.'}</T></p></div>
        <span className={`admin-bot-status-pill${configured ? ' is-ready' : ''}`}><i aria-hidden="true"/>{configured ? <T>Configured</T> : <T>Needs setup</T>}</span>
      </article>
      <div className="admin-telegram-grid">
        <article className="admin-panel admin-telegram-config-panel">
          <header className="admin-panel-heading"><div><h3><T>Configuration checklist</T></h3><p><T>Values are checked without displaying the secrets.</T></p></div></header>
          <ul className="admin-config-checklist">
            <li><span className={status?.botTokenConfigured ? 'is-done' : ''} aria-hidden="true">{status?.botTokenConfigured ? '✓' : '○'}</span><div><strong><T>Telegram bot token</T></strong><small><T>{status?.botTokenConfigured ? 'Present on the API server; value hidden.' : 'Missing from the API server environment.'}</T></small></div><b><T>{status?.botTokenConfigured ? 'Set' : 'Missing'}</T></b></li>
            <li><span className={status?.adminChatConfigured ? 'is-done' : ''} aria-hidden="true">{status?.adminChatConfigured ? '✓' : '○'}</span><div><strong><T>Admin chat ID</T></strong><small><T>{status?.adminChatConfigured ? 'Present on the API server; value hidden.' : 'Missing from the API server environment.'}</T></small></div><b><T>{status?.adminChatConfigured ? 'Set' : 'Missing'}</T></b></li>
          </ul>
          <div className="admin-telegram-env-note"><strong><T>Server environment only</T></strong><code>TELEGRAM_BOT_TOKEN<br/>TELEGRAM_ADMIN_CHAT_ID</code><p><T>Set these on the API host’s secret/configuration panel. Never paste the bot token into this page, a VITE_ variable, or Git. Restart the API after updating them.</T></p></div>
        </article>
        <article className="admin-panel admin-telegram-test-panel">
          <header className="admin-panel-heading"><div><h3><T>Connection test</T></h3><p><T>This sends a short message to the admin chat.</T></p></div></header>
          {lastTest ? <div className="admin-telegram-last-test"><span aria-hidden="true">✓</span><div><strong><T>Last test delivered</T></strong><small>{lastTest.botUsername ? `@${lastTest.botUsername} · ` : ''}{checkedAt(lastTest.testedAt)}</small></div></div> : <div className="admin-telegram-test-placeholder"><span aria-hidden="true">◌</span><p><T>No successful connection test has been recorded in this page session.</T></p></div>}
          <button className="admin-primary-button" type="button" onClick={testBot} disabled={!configured || testing}>{testing ? <T>Sending test…</T> : <T>Send test message</T>}</button>
          {!configured && <small className="muted"><T>Complete both server settings before testing.</T></small>}
        </article>
      </div>
      <div className="admin-telegram-footer"><div><strong><T>Payment proof notifications</T></strong><p><T>When a customer submits a receipt, the API sends an alert with their order reference and selected method. Receipt images remain private in the staff dashboard.</T></p></div><button className="admin-secondary-button" type="button" onClick={() => onNavigate('payments')}><T>Open payment reviews</T> →</button></div>
      <div className="admin-telegram-footer is-secondary"><div><strong><T>Channel posts are drafts</T></strong><p><T>This bot integration currently sends payment alerts only. Draft channel posts are stored for staff to copy; nothing is published automatically.</T></p></div><button className="admin-secondary-button" type="button" onClick={() => onNavigate('channel-posts')}><T>Open post drafts</T> →</button></div>
    </>}
  </section>;
}
