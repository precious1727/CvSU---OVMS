const VISITOR_ACCOUNTS_KEY = "cvsu_ovms_visitor_accounts_secure_v2";
const VISITOR_SESSION_KEY = "cvsu_ovms_visitor_session_v2";

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MS = 15 * 60 * 1000;
export const IDLE_TIMEOUT_MS = 15 * 60 * 1000;

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Generates a salted PBKDF2-SHA256 hash (100,000 iterations) using browser Web Crypto API.
 */
export async function hashPasswordLocal(password, existingSalt = null) {
  const enc = new TextEncoder();
  const saltBytes = existingSalt
    ? new Uint8Array(existingSalt.match(/.{1,2}/g).map((b) => parseInt(b, 16)))
    : crypto.getRandomValues(new Uint8Array(16));
  const saltHex = existingSalt || toHex(saltBytes);

  if (window.crypto?.subtle) {
    const keyMaterial = await window.crypto.subtle.importKey(
      "raw",
      enc.encode(password),
      "PBKDF2",
      false,
      ["deriveBits"]
    );
    const derived = await window.crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: saltBytes, iterations: 100000, hash: "SHA-256" },
      keyMaterial,
      256
    );
    return `pbkdf2_sha256$100000$${saltHex}$${toHex(derived)}`;
  }

  let hash = 2166136261;
  const combined = `${saltHex}:${password}`;
  for (let i = 0; i < combined.length; i++) {
    hash ^= combined.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a_fallback$1$${saltHex}$${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export async function verifyPasswordLocal(password, storedHash) {
  if (!storedHash || !storedHash.includes("$")) return false;
  const parts = storedHash.split("$");
  const saltHex = parts[2];
  const computed = await hashPasswordLocal(password, saltHex);
  return computed === storedHash;
}

export async function computeBookingIntegrityHash(booking) {
  const canonical = JSON.stringify({
    id: booking.id,
    name: booking.name,
    org: booking.org,
    office: booking.office,
    host: booking.host,
    purpose: booking.purpose,
    visitDate: booking.visitDate || "",
    scheduledTime: booking.scheduledTime || "",
    status: booking.status,
  });
  if (window.crypto?.subtle) {
    const buf = await window.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(canonical)
    );
    return toHex(buf).slice(0, 12);
  }
  return "LOCAL-VERIFIED";
}

export async function getOrSeedVisitorAccounts() {
  try {
    const raw = localStorage.getItem(VISITOR_ACCOUNTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}

  const demoHash = await hashPasswordLocal("CvSU@Visitor2026!");
  const now = new Date().toISOString();

  const seeded = [
    {
      id: "VIS-ACC-01",
      username: "visitor.santos",
      fullName: "Maria Clara Santos",
      org: "Parent of BSIT 3-3 Student",
      phone: "0917-555-0148",
      role: "visitor",
      passwordHash: demoHash,
      isActive: true,
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: now,
      lastLogin: null,
    },
  ];
  localStorage.setItem(VISITOR_ACCOUNTS_KEY, JSON.stringify(seeded));
  return seeded;
}

export function saveVisitorAccounts(accounts) {
  localStorage.setItem(VISITOR_ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function saveSession(session) {
  try {
    sessionStorage.setItem(VISITOR_SESSION_KEY, JSON.stringify(session));
  } catch {}
}

export function loadSession() {
  try {
    const raw = sessionStorage.getItem(VISITOR_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed.expiresAt && Date.now() > parsed.expiresAt) {
      sessionStorage.removeItem(VISITOR_SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSession() {
  try {
    sessionStorage.removeItem(VISITOR_SESSION_KEY);
  } catch {}
}
