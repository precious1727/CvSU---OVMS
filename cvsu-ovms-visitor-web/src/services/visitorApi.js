const DEFAULT_API_BASE = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

export function getApiBase() {
  return DEFAULT_API_BASE;
}

/**
 * Checks whether the CvSU OVMS Express SQLite server has Visitor Auth & Booking routes enabled.
 */
export async function checkVisitorApiHealth() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch(`${DEFAULT_API_BASE}/visitor/health`, {
      signal: controller.signal,
    });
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

export const visitorApi = {
  register: (payload) =>
    request("/visitor/register", { method: "POST", body: payload }),
  login: (username, password) =>
    request("/visitor/login", { method: "POST", body: { username, password } }),
  logout: (token) =>
    request("/visitor/logout", { method: "POST", token }),
  getDashboard: (token) =>
    request("/visitor/bookings", { token }),
  createBooking: (token, payload) =>
    request("/visitor/bookings", { method: "POST", token, body: payload }),
  cancelBooking: (token, id) =>
    request(`/visitor/bookings/${encodeURIComponent(id)}`, {
      method: "DELETE",
      token,
    }),
};
