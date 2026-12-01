const DEFAULT_API_BASE = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

export async function checkApiHealth() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch(`${DEFAULT_API_BASE}/health`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return false;
    const data = await res.json();
    return data?.status === "ok";
  } catch {
    return false;
  }
}

async function request(path, { method = "GET", token = null, body = null } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${DEFAULT_API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  login: (username, password) => request("/auth/login", { method: "POST", body: { username, password } }),
  logout: (token) => request("/auth/logout", { method: "POST", token }),
  getState: (token) => request("/state", { token }),
  checkInVisitor: (token, form, expectedId) => request("/visitors", { method: "POST", token, body: { form, expectedId } }),
  denyVisitor: (token, form, reason) => request("/visitors/deny", { method: "POST", token, body: { form, reason } }),
  checkoutVisitor: (token, id) => request(`/visitors/${encodeURIComponent(id)}/checkout`, { method: "POST", token }),
  addVisitorNote: (token, id, note) => request(`/visitors/${encodeURIComponent(id)}/notes`, { method: "POST", token, body: { note } }),
  editVisitor: (token, id, payload) => request(`/visitors/${encodeURIComponent(id)}`, { method: "PUT", token, body: payload }),
  revealPii: (token, id) => request(`/visitors/${encodeURIComponent(id)}/reveal-pii`, { method: "POST", token }),
  addExpected: (token, form) => request("/expected", { method: "POST", token, body: form }),
  removeExpected: (token, id) => request(`/expected/${encodeURIComponent(id)}`, { method: "DELETE", token }),
  getReports: (token, period, exported = false) => request(`/reports?period=${encodeURIComponent(period)}&exported=${exported}`, { token }),
  getStaff: (token) => request("/staff", { token }),
  createStaff: (token, payload) => request("/staff", { method: "POST", token, body: payload }),
  toggleStaffStatus: (token, id) => request(`/staff/${encodeURIComponent(id)}/status`, { method: "PATCH", token }),
  unlockStaff: (token, id) => request(`/staff/${encodeURIComponent(id)}/unlock`, { method: "POST", token }),
  resetStaffPassword: (token, id, password) => request(`/staff/${encodeURIComponent(id)}/reset-password`, { method: "POST", token, body: { password } }),
  getArchive: (token) => request("/archive", { token }),
  updateRetention: (token, retentionDays) => request("/archive/retention", { method: "PUT", token, body: { retentionDays } }),
  runArchive: (token) => request("/archive/run", { method: "POST", token }),
  restoreArchive: (token, id) => request(`/archive/${encodeURIComponent(id)}/restore`, { method: "POST", token }),
  purgeArchive: (token, force = false) => request(`/archive/purge?force=${force}`, { method: "DELETE", token }),
  resetDemo: (token) => request("/admin/reset-demo", { method: "POST", token }),
};
