const BASE = import.meta.env.VITE_API_URL || '/api';


async function request(path, { method = 'GET', body } = {}) {
  // The timezone offset lets the server count "today" in YOUR day, not UTC's.
  // The session lives in an httpOnly cookie (JavaScript cannot read it), so we only ask the browser to send it.
  const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch', 'X-Tz-Offset': String(new Date().getTimezoneOffset()) };

  let res;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, credentials: 'include', body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Cannot reach the server. Check that the API is running.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('auth:expired'));
  if (!res.ok) throw new Error(data.message || 'Something went wrong.');
  return data;
}

export const api = {
  register: (b) => request('/auth/register', { method: 'POST', body: b }),
  login: (b) => request('/auth/login', { method: 'POST', body: b }),
  me: () => request('/auth/me'),
  logout: () => request('/auth/logout', { method: 'POST' }),
  verifyEmail: (token) => request('/auth/verify-email', { method: 'POST', body: { token } }),
  resendVerification: () => request('/auth/resend-verification', { method: 'POST' }),
  forgotPassword: (email) => request('/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (token, password) => request('/auth/reset-password', { method: 'POST', body: { token, password } }),

  listDecisions: (params = {}) => request(`/decisions?${new URLSearchParams(params)}`),
  dueDecisions: () => request('/decisions/due'),
  createDecision: (b) => request('/decisions', { method: 'POST', body: b }),
  getDecision: (id) => request(`/decisions/${id}`),
  updateDecision: (id, b) => request(`/decisions/${id}`, { method: 'PATCH', body: b }),
  deleteDecision: (id) => request(`/decisions/${id}`, { method: 'DELETE' }),
  chooseOption: (id, b) => request(`/decisions/${id}/choose`, { method: 'PATCH', body: b }),
  saveReview: (id, b) => request(`/decisions/${id}/review`, { method: 'PATCH', body: b }),
  seedDemo: () => request('/decisions/demo', { method: 'POST' }),
  clearDemo: () => request('/decisions/demo', { method: 'DELETE' }),

  analytics: () => request('/analytics'),
  listReports: () => request('/reports'),
  createReport: (b) => request('/reports', { method: 'POST', body: b }),
  deleteReport: (id) => request(`/reports/${id}`, { method: 'DELETE' }),
  adminStats: () => request('/admin/stats'),
  adminUsers: (params = {}) => request(`/admin/users?${new URLSearchParams(params)}`),
  adminDeleteUser: (id) => request(`/admin/users/${id}`, { method: 'DELETE' }),
  adminCache: () => request('/admin/cache'),
  adminRunReminders: () => request('/admin/jobs/reminders', { method: 'POST' }),
  publicReport: (token) => request(`/reports/public/${encodeURIComponent(token)}`),
};
