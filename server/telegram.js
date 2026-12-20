import { CUSTOMER_BOT_COMMANDS, DEFAULT_TELEGRAM_BOT_SETTINGS, withTelegramBotDefaults } from '../shared/telegramBot.js';
import { ApiError } from './validation.js';

export const TELEGRAM_BOT_SETTINGS_ID = 'telegram-customer-bot';

const has = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);
const text = (value, key, max, { required = true, multiline = false } = {}) => {
  if (value === undefined || value === null) {
    if (required) throw new ApiError(400, `invalid_${key}`, `${key.replace(/([A-Z])/g, ' $1')} is required.`);
    return '';
  }
  if (typeof value !== 'string' && typeof value !== 'number') throw new ApiError(400, `invalid_${key}`, `Enter a valid ${key.replace(/([A-Z])/g, ' $1')}.`);
  const result = String(value).trim();
  if (required && !result) throw new ApiError(400, `invalid_${key}`, `${key.replace(/([A-Z])/g, ' $1')} is required.`);
  const controls = multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/;
  if (result.length > max || controls.test(result)) throw new ApiError(400, `invalid_${key}`, `Enter a valid ${key.replace(/([A-Z])/g, ' $1')} of ${max} characters or fewer.`);
  return result;
};

function phoneNumber(key, existing, input, { required = false } = {}) {
  const raw = has(input, key) ? input[key] : existing[key];
  const result = text(raw, key, 40, { required });
  if (!result) return '';
  if (!/^[+0-9() -]+$/.test(result) || (result.match(/\d/g) || []).length < 7) {
    throw new ApiError(400, `invalid_${key}`, `Enter a valid ${key === 'supportPhone' ? 'support phone number' : 'payment account number'}.`);
  }
  return result;
}

function money(key, existing, input) {
  const raw = has(input, key) ? input[key] : existing[key];
  if (raw === undefined || raw === null || (typeof raw === 'string' && !raw.trim())) return null;
  if (typeof raw === 'boolean' || (typeof raw !== 'string' && typeof raw !== 'number')) throw new ApiError(400, `invalid_${key}`, 'Enter a valid non-negative amount.');
  const result = Number(raw);
  if (!Number.isFinite(result) || result < 0 || result > 1000000000) throw new ApiError(400, `invalid_${key}`, 'Enter a valid non-negative amount.');
  return result;
}

export function validateTelegramBotSettings(value = {}, existing = DEFAULT_TELEGRAM_BOT_SETTINGS) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400, 'invalid_telegram_settings', 'Provide valid Telegram bot settings.');
  const current = withTelegramBotDefaults(existing);
  const read = key => has(value, key) ? value[key] : current[key];
  const shopName = text(read('shopName'), 'shopName', 80);
  const channelName = text(read('channelName'), 'channelName', 100);
  const welcomeMessage = text(read('welcomeMessage'), 'welcomeMessage', 1000, { multiline: true });
  const supportPhone = phoneNumber('supportPhone', current, value, { required: true });
  const username = text(read('username'), 'username', 33).replace(/^@/, '');
  if (!/^[A-Za-z0-9_]{5,32}$/.test(username)) throw new ApiError(400, 'invalid_username', 'Use 5–32 letters, numbers, or underscores for the Telegram username.');
  const accountHolderName = text(read('accountHolderName'), 'accountHolderName', 120);
  return {
    shopName,
    username,
    channelName,
    welcomeMessage,
    supportPhone,
    telebirrNumber: phoneNumber('telebirrNumber', current, value),
    cbeAccountNumber: phoneNumber('cbeAccountNumber', current, value),
    accountHolderName,
    deliveryFee: money('deliveryFee', current, value),
    freeDeliveryThreshold: money('freeDeliveryThreshold', current, value)
  };
}

export async function getTelegramBotSettings(store) {
  const record = await store.get('meta', TELEGRAM_BOT_SETTINGS_ID);
  return withTelegramBotDefaults(record?.value || {});
}

export function telegramWebhookSecret(config) {
  return String(config.telegramWebhookSecret || config.secret || '').trim();
}

export function telegramWebhookUrl(config) {
  const base = String(config.publicAppUrl || '').trim().replace(/\/+$/, '');
  if (!base) return '';
  try {
    const url = new URL(base);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return '';
    return `${base}/api/telegram/webhook`;
  } catch { return ''; }
}

async function telegramRequest(config, method, payload) {
  if (!config.telegramBotToken) throw new Error('Telegram is not configured.');
  const response = await fetch(`https://api.telegram.org/bot${config.telegramBotToken}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8000)
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok) throw new Error(`Telegram ${method} was not accepted.`);
  return result.result;
}

export async function sendTelegramMessage(config, chatId, textValue) {
  return telegramRequest(config, 'sendMessage', { chat_id: chatId, text: textValue });
}

export async function applyTelegramBotSettings(config, settings) {
  if (!config.telegramBotToken) return { applied: false, reason: 'not_configured' };
  const commands = CUSTOMER_BOT_COMMANDS.map(({ command, description }) => ({ command, description }));
  await telegramRequest(config, 'setMyCommands', { commands });
  await telegramRequest(config, 'setMyName', { name: settings.shopName });
  await telegramRequest(config, 'setMyDescription', { description: settings.welcomeMessage.slice(0, 512) });
  await telegramRequest(config, 'setMyShortDescription', { short_description: `${settings.shopName} · ${settings.channelName}`.slice(0, 120) });

  const url = telegramWebhookUrl(config);
  const secret = telegramWebhookSecret(config);
  let webhookConfigured = false;
  let webhookReason = !url ? 'webhook_url_required' : !secret ? 'webhook_secret_required' : '';
  if (url && secret) {
    await telegramRequest(config, 'setWebhook', { url, secret_token: secret, allowed_updates: ['message'] });
    webhookConfigured = true;
    webhookReason = '';
  }
  return { applied: true, commandsUpdated: true, profileUpdated: true, webhookConfigured, webhookReason };
}

const commandList = () => CUSTOMER_BOT_COMMANDS.map(item => `/${item.command} — ${item.description}`).join('\n');
const amount = value => value === null || value === undefined || value === '' ? 'not set — contact the shop' : `ETB ${Number(value).toLocaleString('en-ET', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function customerBotResponse(message, settingsValue) {
  const settings = withTelegramBotDefaults(settingsValue);
  const thresholdMissing = settings.freeDeliveryThreshold === null || settings.freeDeliveryThreshold === undefined || settings.freeDeliveryThreshold === '';
  const first = String(message || '').trim().split(/\s+/)[0] || '';
  const command = first.replace(/^\//, '').split('@')[0].toLowerCase();
  if (command === 'start' || command === 'welcome') return `${settings.welcomeMessage}\n\n${commandList()}`;
  if (command === 'shop') return `${settings.shopName}\nChannel: ${settings.channelName}\nBot: @${settings.username}\nSupport: ${settings.supportPhone}`;
  if (command === 'checkout') {
    return [
      `${settings.shopName} checkout`,
      `Telebirr: ${settings.telebirrNumber || 'not provided — contact support'}`,
      `CBE: ${settings.cbeAccountNumber || 'not provided — contact support'}`,
      `Account holder: ${settings.accountHolderName}`,
      `Delivery fee: ${amount(settings.deliveryFee)}`,
      `Free delivery: ${thresholdMissing ? 'contact the shop for the threshold' : `orders of ETB ${Number(settings.freeDeliveryThreshold).toLocaleString('en-ET')} or more`}`,
      `Support: ${settings.supportPhone}`
    ].join('\n');
  }
  if (command === 'delivery') return `Delivery fee: ${amount(settings.deliveryFee)}\nFree delivery: ${thresholdMissing ? 'contact the shop for the threshold' : `orders of ETB ${Number(settings.freeDeliveryThreshold).toLocaleString('en-ET')} or more`}\nThe shop confirms the final delivery arrangement.`;
  if (command === 'support') return `Contact ${settings.shopName}:\nPhone: ${settings.supportPhone}\nChannel: ${settings.channelName}\nBot: @${settings.username}`;
  if (command === 'commands') return `Available customer commands:\n${commandList()}`;
  return `I didn't recognize that command.\n\n${commandList()}`;
}

export async function handleTelegramWebhook({ config, store, update, sender = sendTelegramMessage }) {
  if (!config.telegramBotToken) throw new Error('Telegram is not configured.');
  const message = update?.message;
  if (!message || !['string', 'number'].includes(typeof message.chat?.id) || typeof message.text !== 'string') return { ignored: true };
  const settings = await getTelegramBotSettings(store);
  await sender(config, message.chat.id, customerBotResponse(message.text, settings));
  return { handled: true };
}

export { CUSTOMER_BOT_COMMANDS, DEFAULT_TELEGRAM_BOT_SETTINGS };
