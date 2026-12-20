export const DEFAULT_TELEGRAM_BOT_SETTINGS = Object.freeze({
  shopName: 'Abigail Hair Food',
  username: 'AbigailHairFoodbot',
  channelName: 'Abigail Hair Food',
  welcomeMessage: 'Welcome to Abigail Hair Food! I can help with products, checkout, delivery, and support.',
  supportPhone: '0993934070',
  telebirrNumber: '',
  cbeAccountNumber: '',
  accountHolderName: 'Abigail Hair Food',
  deliveryFee: null,
  freeDeliveryThreshold: null
});

export const CUSTOMER_BOT_COMMANDS = Object.freeze([
  Object.freeze({ command: 'start', description: 'Welcome message and available commands' }),
  Object.freeze({ command: 'shop', description: 'Shop, channel, and support details' }),
  Object.freeze({ command: 'checkout', description: 'Telebirr, CBE, and account holder details' }),
  Object.freeze({ command: 'delivery', description: 'Delivery fee and free-delivery threshold' }),
  Object.freeze({ command: 'support', description: 'Contact the shop' }),
  Object.freeze({ command: 'commands', description: 'List available commands' })
]);

export function withTelegramBotDefaults(settings = {}) {
  const source = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : {};
  const merged = { ...DEFAULT_TELEGRAM_BOT_SETTINGS, ...source };
  for (const key of Object.keys(DEFAULT_TELEGRAM_BOT_SETTINGS)) {
    if (merged[key] === undefined) merged[key] = DEFAULT_TELEGRAM_BOT_SETTINGS[key];
  }
  return merged;
}
