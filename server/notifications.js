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
