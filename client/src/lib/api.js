export class ApiError extends Error {
  constructor(status, data) { super(data?.message || data?.error || `Request failed (${status})`); this.status = status; this.code = data?.error; }
}

const base = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
export const apiUrl = path => {
  const value = String(path);
  if (/^https?:\/\//i.test(value)) return value;
  const route = value.startsWith('/api/') ? value.slice(4) : value;
  return `${base}${route.startsWith('/') ? route : `/${route}`}`;
};

export async function api(path, options = {}) {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = { Accept: 'application/json', ...options.headers };
  if (options.body && !isFormData && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${base}${path}`, { credentials: 'include', ...options, headers });
  let data = {};
  try { data = await response.json(); } catch {}
  if (!response.ok) throw new ApiError(response.status, data);
  return data;
}

export const send = (path, method, body) => api(path, { method, body: JSON.stringify(body) });
