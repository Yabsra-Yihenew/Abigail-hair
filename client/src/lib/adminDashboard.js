const verifiedOrderStatuses = new Set(['paid', 'processing', 'ready', 'completed']);

const validDate = value => {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
};

const dayKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

function stockKind(item) {
  const value = item.stock ?? item.quantity;
  if (value === null || value === undefined || value === '') return 'unknown';
  if (Number(value) <= 0) return 'out';
  if (item.minimumStock !== null && item.minimumStock !== undefined && item.minimumStock !== '' && Number(value) <= Number(item.minimumStock)) return 'low';
  return 'good';
}

export function buildAdminDashboard({ orders = [], inventory = [], materials = [], totalOrders = orders.length, now = new Date() } = {}) {
  const current = now instanceof Date ? now : new Date(now);
  const today = new Date(current.getFullYear(), current.getMonth(), current.getDate());
  const firstDay = new Date(today);
  firstDay.setDate(today.getDate() - 6);

  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(firstDay);
    date.setDate(firstDay.getDate() + index);
    return {
      key: dayKey(date),
      date,
      label: index === 6 ? 'Today' : date.toLocaleDateString('en', { weekday: 'short' }),
      amount: 0,
      orders: new Set()
    };
  });
  const daysByKey = new Map(days.map(day => [day.key, day]));
  const verifiedOrders = new Set();
  let revenue7d = 0;

  for (const order of orders) {
    for (const payment of order.payments || []) {
      if (payment.status !== 'approved') continue;
      const verifiedAt = validDate(payment.reviewedAt) || validDate(payment.createdAt);
      if (!verifiedAt || verifiedAt < firstDay || verifiedAt > current) continue;
      const day = daysByKey.get(dayKey(verifiedAt));
      if (!day) continue;
      const amount = Number(payment.amountETB ?? order.totalETB ?? 0);
      if (!Number.isFinite(amount) || amount <= 0) continue;
      day.amount += amount;
      day.orders.add(order.id);
      revenue7d += amount;
      verifiedOrders.add(order.id);
    }
  }

  const paidOrders = orders.filter(order => verifiedOrderStatuses.has(order.status)
    || (order.payments || []).some(payment => payment.status === 'approved'));
  const topProductsByCode = new Map();
  for (const order of paidOrders) {
    for (const item of order.items || []) {
      const key = item.code || item.name;
      if (!key) continue;
      const currentProduct = topProductsByCode.get(key) || { code: item.code || '', name: item.name || item.code, quantity: 0 };
      currentProduct.quantity += Number(item.quantity) || 0;
      topProductsByCode.set(key, currentProduct);
    }
  }
  const productByCode = new Map(inventory.map(item => [item.code, item]));
  const topProducts = [...topProductsByCode.values()]
    .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name))
    .slice(0, 5)
    .map(item => ({ ...item, product: productByCode.get(item.code) || null }));

  const monitoredItems = [...inventory, ...materials];
  const stockNeedsAttention = monitoredItems.filter(item => ['out', 'low'].includes(stockKind(item)));
  const todayKey = dayKey(today);
  const ordersToday = orders.filter(order => {
    const createdAt = validDate(order.createdAt);
    return createdAt && dayKey(createdAt) === todayKey;
  }).length;
  const verifiedOrders7d = verifiedOrders.size;

  return {
    days: days.map(day => ({ ...day, orders: day.orders.size })),
    revenue7d,
    verifiedOrders7d,
    averageOrderValue7d: verifiedOrders7d ? revenue7d / verifiedOrders7d : 0,
    ordersToday,
    totalOrders: Math.max(Number(totalOrders) || 0, orders.length),
    productsCount: inventory.length,
    lowStockCount: stockNeedsAttention.length,
    stockNeedsAttention,
    topProducts,
    paidOrdersCount: paidOrders.length
  };
}
