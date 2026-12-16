export async function testTelegramBot(config) {
  const token = config.telegramBotToken;
  const chatId = config.telegramAdminChatId;
  if (!token || !chatId) throw new Error('Telegram notifications are not fully configured.');

  const base = `https://api.telegram.org/bot${token}`;
  const meResponse = await fetch(`${base}/getMe`, { signal: AbortSignal.timeout(8000) });
  const me = await meResponse.json().catch(() => null);
  if (!meResponse.ok || !me?.ok || !me.result?.is_bot) throw new Error('Telegram could not authenticate the configured bot.');

  const messageResponse = await fetch(`${base}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: 'Abigail Hair Food staff workspace: Telegram test message sent successfully.' }),
    signal: AbortSignal.timeout(8000)
  });
  const message = await messageResponse.json().catch(() => null);
  if (!messageResponse.ok || !message?.ok) throw new Error('Telegram did not accept the test message for the configured admin chat.');
  return { botUsername: String(me.result.username || '') };
}

export async function notifyPaymentProof(config, { order, payment }) {
  const token = config.telegramBotToken;
  const chatId = config.telegramAdminChatId;
  if (!token || !chatId) return { sent: false, reason: 'not_configured' };

  const items = order.items.map(item => `${item.quantity} × ${item.name}`).join('\n');
  const lines = [
    'New payment proof uploaded',
    `Order: ${order.id}`,
    `Customer: ${order.customer.name}`,
    `Items:`,
    items,
    `Declared amount: ${payment.amountETB == null ? 'not provided' : `ETB ${Number(payment.amountETB).toFixed(2)}`}`,
    `Payment method: ${payment.paymentMethod === 'telebirr' ? 'Telebirr' : payment.paymentMethod === 'bank' ? 'Bank transfer' : 'not specified'}`
  ];
  if (config.publicAppUrl) lines.push(`Review: ${config.publicAppUrl.replace(/\/$/, '')}/admin?section=orders`);

  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: lines.join('\n') }),
    signal: AbortSignal.timeout(8000)
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok) throw new Error('Telegram notification was not accepted.');
  return { sent: true };
}
