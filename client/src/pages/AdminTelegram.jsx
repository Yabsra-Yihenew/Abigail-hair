import { useCallback, useEffect, useState } from 'react';
import { api, send } from '../lib/api';
import { T } from '../context/LanguageContext';
import { CUSTOMER_BOT_COMMANDS, withTelegramBotDefaults } from '../../../shared/telegramBot.js';

function checkedAt(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
}

export default function AdminTelegram({ onAuthExpired, onNavigate, demo = false, demoSettings, onDemoSave, onResetDemo }) {
  const [settings, setSettings] = useState(() => withTelegramBotDefaults(demoSettings));
  const [commands, setCommands] = useState(CUSTOMER_BOT_COMMANDS);
  const [status, setStatus] = useState(null);
  const [connection, setConnection] = useState(null);
  const [lastTest, setLastTest] = useState(null);
  const [loading, setLoading] = useState(!demo);
  const [saving, setSaving] = useState(false);
  const [applying, setApplying] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (demo) return;
    setLoading(true); setError('');
    try {
      const [statusData, settingsData] = await Promise.all([api('/staff/telegram/status'), api('/staff/telegram/settings')]);
      setStatus(statusData);
      setSettings(withTelegramBotDefaults(settingsData.settings));
      setCommands(settingsData.commands || CUSTOMER_BOT_COMMANDS);
      setConnection(settingsData);
    } catch (err) {
      if (err.status === 401) onAuthExpired?.();
      setError(err.message);
    } finally { setLoading(false); }
  }, [demo, onAuthExpired]);
  useEffect(() => { if (!demo) load(); }, [demo, load]);
  useEffect(() => { if (demo && demoSettings) setSettings(withTelegramBotDefaults(demoSettings)); }, [demo, demoSettings]);

  const update = (key, value) => {
    setSettings(current => ({ ...current, [key]: value }));
    setError(''); setNotice('');
  };
  const refresh = () => {
    if (demo) { setSettings(withTelegramBotDefaults(demoSettings)); setNotice('Demo preview refreshed.'); return; }
    load();
  };
  const save = async event => {
    event.preventDefault();
    setSaving(true); setError(''); setNotice('');
    try {
      if (demo) {
        const next = withTelegramBotDefaults(settings);
        onDemoSave?.(next);
        setSettings(next);
        setConnection({ demo: true });
        setNotice('Demo bot settings saved in this browser. The customer-bot preview is up to date.');
        return;
      }
      const result = await send('/staff/telegram/settings', 'PUT', settings);
      setSettings(withTelegramBotDefaults(result.settings));
      setCommands(result.commands || CUSTOMER_BOT_COMMANDS);
      setConnection(result);
      setStatus(current => ({ ...current, botTokenConfigured: result.botTokenConfigured, adminChatConfigured: result.adminChatConfigured, notificationsConfigured: result.notificationsConfigured }));
      setNotice(result.applied
        ? result.application?.webhookConfigured
          ? 'Settings saved and applied to Telegram immediately. The customer webhook is ready.'
          : 'Settings saved. Bot profile and commands were applied; add a public HTTPS app URL and webhook secret to enable customer replies.'
        : result.application?.reason === 'not_configured'
          ? 'Settings saved on the server. Connect the bot token to apply them to Telegram.'
          : 'Settings saved, but Telegram could not be updated. Use Apply to retry.');
    } catch (err) {
      if (err.status === 401) onAuthExpired?.();
      setError(err.message);
    } finally { setSaving(false); }
  };
  const apply = async () => {
    if (demo) { setNotice('The demo preview already reflects the saved settings.'); return; }
    setApplying(true); setError(''); setNotice('');
    try {
      const result = await send('/staff/telegram/apply', 'POST', {});
      setConnection(result);
      setNotice(result.application?.webhookConfigured || result.webhookReady ? 'Saved settings applied to Telegram immediately. The customer webhook is ready.' : 'Saved settings applied to Telegram profile and commands. Add a public HTTPS app URL and webhook secret to enable customer replies.');
    } catch (err) {
      if (err.status === 401) onAuthExpired?.();
      setError(err.message);
    } finally { setApplying(false); }
  };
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
  const resetDemo = () => {
    setError(''); setNotice('');
    const didReset = onResetDemo?.();
    if (didReset === false) return;
    setSettings(withTelegramBotDefaults());
    setNotice('Browser demo data and sample bot settings were reset to their original state.');
  };

  const configured = Boolean(status?.notificationsConfigured);
  const botConfigured = Boolean(connection?.telegramConfigured || status?.botTokenConfigured);
  const connectionLabel = demo ? 'Local preview' : !botConfigured ? 'Needs connection' : connection?.applied === false ? 'Apply needed' : 'Bot token present';
  const navigate = key => onNavigate?.(demo && key === 'channel-posts' ? 'sales' : key);

  return <section className="admin-content-section admin-telegram-section">
    <div className="admin-section-heading"><div><p className="admin-eyebrow"><T>24/7 CUSTOMER BOT · OWNER CONTROL</T></p><h2><T>Telegram bot management</T></h2><p><T>Manage the customer introduction, checkout details, and available commands from one place. Saved settings are used by customer replies immediately.</T></p></div><button className="admin-secondary-button" type="button" onClick={refresh} disabled={loading || saving}><span aria-hidden="true">⟳</span><T>Refresh</T></button></div>
    {demo && <div className="admin-draft-warning admin-telegram-demo-warning"><span aria-hidden="true">◇</span><p><strong><T>DEMO PREVIEW ONLY</T></strong><br/><T>Saving changes updates this browser’s sample bot preview, not the real Telegram bot or shop checkout. Use the secure owner panel to manage the live bot.</T></p></div>}
    <p className={`admin-inline-notice${error ? ' is-error' : notice ? ' is-success' : ''}`} role="status" aria-live="polite">{error || (notice && <T>{notice}</T>)}</p>
    {loading ? <div className="loading-state"><T>Loading Telegram bot controls…</T></div> : <>
      <article className={`admin-bot-card${botConfigured && !demo ? ' is-configured' : ' is-missing'}`}>
        <div className="admin-bot-card-icon" aria-hidden="true">➤</div>
        <div className="admin-bot-card-copy"><span className="admin-bot-kicker"><T>24/7 CUSTOMER BOT</T></span><h3><T>{demo ? 'Sample customer-bot controls' : botConfigured ? 'Owner controls are available' : 'Connect the bot to apply changes'}</T></h3><p><T>{demo ? 'Edit the sample introduction and checkout details below. The preview updates as you type and after saving.' : botConfigured ? 'Saving updates the server settings and synchronizes the bot profile, commands, and webhook when Telegram is connected.' : 'You can save settings now. Add TELEGRAM_BOT_TOKEN on the API server and use Apply to synchronize them with Telegram.'}</T></p></div>
        <span className={`admin-bot-status-pill${botConfigured && !demo ? ' is-ready' : ''}`}><i aria-hidden="true"/><T>{connectionLabel}</T></span>
      </article>

      <form className="staff-card form-grid admin-telegram-settings-form" onSubmit={save}>
        <div className="wide admin-telegram-form-section"><div><p className="admin-eyebrow"><T>BOT INTRODUCTION</T></p><h3><T>How the customer bot introduces the shop</T></h3><p><T>These values appear in customer replies and the preview below.</T></p></div></div>
        <label><T>Shop name</T><input name="shopName" required maxLength="80" value={settings.shopName ?? ''} onChange={event => update('shopName', event.target.value)}/></label>
        <label><T>Bot username</T><input name="username" required maxLength="33" value={settings.username ?? ''} onChange={event => update('username', event.target.value)}/><small><T>Enter with or without @. Telegram account usernames are managed in BotFather.</T></small></label>
        <label><T>Channel name</T><input name="channelName" required maxLength="100" value={settings.channelName ?? ''} onChange={event => update('channelName', event.target.value)}/></label>
        <label><T>Support phone number</T><input name="supportPhone" type="tel" required maxLength="40" value={settings.supportPhone ?? ''} onChange={event => update('supportPhone', event.target.value)}/></label>
        <label className="wide"><T>Welcome message</T><textarea name="welcomeMessage" required maxLength="1000" rows="5" value={settings.welcomeMessage ?? ''} onChange={event => update('welcomeMessage', event.target.value)}/><small>{String(settings.welcomeMessage || '').length}/1000</small></label>
        <div className="wide admin-telegram-preview" aria-live="polite"><span className="admin-bot-kicker"><T>CUSTOMER PREVIEW</T></span><strong>{settings.shopName || 'Shop name'}</strong><p>{settings.welcomeMessage || 'Welcome message'}</p><small>@{String(settings.username || '').replace(/^@/, '')} · {settings.channelName} · {settings.supportPhone}</small></div>

        <div className="wide admin-telegram-form-section"><div><p className="admin-eyebrow"><T>CHECKOUT & DELIVERY</T></p><h3><T>Payment and delivery details for /checkout</T></h3><p><T>Leave a payment account blank to have the bot direct customers to support. These details do not process a payment online.</T></p></div></div>
        <label><T>Telebirr number</T><input name="telebirrNumber" inputMode="tel" autoComplete="off" maxLength="40" value={settings.telebirrNumber ?? ''} onChange={event => update('telebirrNumber', event.target.value)}/></label>
        <label><T>CBE account number</T><input name="cbeAccountNumber" inputMode="numeric" autoComplete="off" maxLength="40" value={settings.cbeAccountNumber ?? ''} onChange={event => update('cbeAccountNumber', event.target.value)}/></label>
        <label><T>Account holder name</T><input name="accountHolderName" required maxLength="120" value={settings.accountHolderName ?? ''} onChange={event => update('accountHolderName', event.target.value)}/></label>
        <label><T>Delivery fee (ETB)</T><input name="deliveryFee" type="number" min="0" step="0.01" value={settings.deliveryFee ?? ''} onChange={event => update('deliveryFee', event.target.value)}/><small><T>Leave blank if the shop confirms delivery fees per order.</T></small></label>
        <label><T>Free-delivery threshold (ETB)</T><input name="freeDeliveryThreshold" type="number" min="0" step="0.01" value={settings.freeDeliveryThreshold ?? ''} onChange={event => update('freeDeliveryThreshold', event.target.value)}/><small><T>Orders at or above this amount are described as eligible for free delivery.</T></small></label>
        <div className="form-actions wide"><button className="admin-primary-button" type="submit" disabled={saving || applying}>{saving ? <T>Saving…</T> : <T>{demo ? 'Save demo settings' : 'Save & apply settings'}</T>}</button>{!demo && <button className="admin-secondary-button" type="button" onClick={apply} disabled={applying || saving || !botConfigured}>{applying ? <T>Applying…</T> : <T>Apply to Telegram</T>}</button>}<button className="quiet-button" type="button" onClick={() => { setSettings(withTelegramBotDefaults(demo ? demoSettings : connection?.settings || settings)); setError(''); setNotice(''); }}><T>Reset form</T></button></div>
        <p className="wide admin-telegram-save-note"><T>{demo ? 'Demo changes stay in this browser and update the sample preview immediately. They do not change the real Telegram bot or shop checkout.' : 'Saving writes the settings to the server and immediately updates Telegram profile/commands when connected. Customer commands read the latest saved settings without a restart.'}</T></p>
      </form>

      <section className="admin-panel admin-bot-commands-panel"><header className="admin-panel-heading"><div><h3><T>Available customer bot commands</T></h3><p><T>These commands are registered with Telegram when the bot is connected and answered using the saved settings.</T></p></div></header><ul className="admin-bot-command-list">{commands.map(item => <li key={item.command}><code>/{item.command}</code><span><T>{item.description}</T></span></li>)}</ul></section>

      {!demo && <div className="admin-telegram-grid admin-telegram-existing-grid">
        <article className="admin-panel admin-telegram-config-panel"><header className="admin-panel-heading"><div><h3><T>Connection configuration</T></h3><p><T>Credentials are checked without displaying secrets.</T></p></div></header><ul className="admin-config-checklist"><li><span className={status?.botTokenConfigured ? 'is-done' : ''} aria-hidden="true">{status?.botTokenConfigured ? '✓' : '○'}</span><div><strong><T>Telegram bot token</T></strong><small><T>{status?.botTokenConfigured ? 'Present on the API server; value hidden.' : 'Missing from the API server environment.'}</T></small></div><b><T>{status?.botTokenConfigured ? 'Set' : 'Missing'}</T></b></li><li><span className={status?.adminChatConfigured ? 'is-done' : ''} aria-hidden="true">{status?.adminChatConfigured ? '✓' : '○'}</span><div><strong><T>Admin chat ID</T></strong><small><T>{status?.adminChatConfigured ? 'Present on the API server; value hidden.' : 'Missing from the API server environment.'}</T></small></div><b><T>{status?.adminChatConfigured ? 'Set' : 'Missing'}</T></b></li></ul><div className="admin-telegram-env-note"><strong><T>Server environment only</T></strong><code>TELEGRAM_BOT_TOKEN<br/>TELEGRAM_ADMIN_CHAT_ID</code><p><T>Set these on the API host’s secret/configuration panel. Never paste the bot token into this page, a VITE_ variable, or Git. Restart the API after updating them.</T></p></div></article>
        <article className="admin-panel admin-telegram-test-panel"><header className="admin-panel-heading"><div><h3><T>Connection test</T></h3><p><T>This sends a short message to the admin chat.</T></p></div></header>{lastTest ? <div className="admin-telegram-last-test"><span aria-hidden="true">✓</span><div><strong><T>Last test delivered</T></strong><small>{lastTest.botUsername ? `@${lastTest.botUsername} · ` : ''}{checkedAt(lastTest.testedAt)}</small></div></div> : <div className="admin-telegram-test-placeholder"><span aria-hidden="true">◌</span><p><T>No successful connection test has been recorded in this page session.</T></p></div>}<button className="admin-primary-button" type="button" onClick={testBot} disabled={!configured || testing || demo}>{testing ? <T>Sending test…</T> : <T>Send test message</T>}</button>{!configured && <small className="muted"><T>Complete both server settings before testing.</T></small>}</article>
      </div>}

      <div className="admin-telegram-footer"><div><strong><T>Payment proof notifications</T></strong><p><T>When a customer submits a receipt, the API sends an alert with their order reference and selected method. Receipt images remain private in the staff dashboard.</T></p></div><button className="admin-secondary-button" type="button" onClick={() => navigate('payments')}><T>{demo ? 'Open sample payments' : 'Open payment reviews'}</T> →</button></div>
      <div className="admin-telegram-footer is-secondary"><div><strong><T>{demo ? 'Sample sales records' : 'Channel posts are drafts'}</T></strong><p><T>{demo ? 'The demo has no real channel-publishing connection. Sample sales remain in this browser.' : 'This bot integration sends payment alerts and customer replies. Draft channel posts are stored for staff to copy; nothing is published automatically.'}</T></p></div><button className="admin-secondary-button" type="button" onClick={() => navigate('channel-posts')}><T>{demo ? 'Open sample sales' : 'Open post drafts'}</T> →</button></div>
      {demo && <div className="admin-telegram-footer is-danger"><div><strong><T>Reset browser-stored demo data</T></strong><p><T>Restore the original sample products, orders, payments, and Telegram bot settings. This does not change the real shop or Telegram.</T></p></div><button className="admin-secondary-button is-danger" type="button" onClick={resetDemo}><T>Reset demo data</T></button></div>}
    </>}
  </section>;
}
