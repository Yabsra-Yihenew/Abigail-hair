export class ApiError extends Error {
  constructor(status, data) { super(data?.message || data?.error || `Request failed (${status})`); this.status = status; this.code = data?.error; }
}

const base = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');

export async function api(path, options = {}) {
  const response = await fetch(`${base}${path}`, { credentials: 'include', ...options, headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
  let data = {};
  try { data = await response.json(); } catch {}
  if (!response.ok) throw new ApiError(response.status, data);
  return data;
}

export const send = (path, method, body) => api(path, { method, body: JSON.stringify(body) });
