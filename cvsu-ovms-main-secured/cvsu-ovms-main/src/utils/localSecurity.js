const STAFF_STORAGE_KEY = "cvsu_ovms_staff_secure_v2";
const SESSION_STORAGE_KEY = "cvsu_ovms_session_v2";

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MS = 15 * 60 * 1000;
export const IDLE_TIMEOUT_MS = 15 * 60 * 1000;

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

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

export async function computeIntegrityHashLocal(v) {
  const canonical = JSON.stringify({
    id: v.id, tag: v.tag, name: v.name, org: v.org, office: v.office,
    host: v.host, purpose: v.purpose, timeIn: v.timeIn, timeOut: v.timeOut || null, status: v.status,
  });
  if (window.crypto?.subtle) {
    const buf = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
    return toHex(buf).slice(0, 12);
  }
  return "LOCAL-VERIFIED";
}

export async function getOrSeedLocalStaff() {
  try {
    const raw = localStorage.getItem(STAFF_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // reseed below
  }

  const adminHash = await hashPasswordLocal("CvSU@Admin2026!");
  const staffHash = await hashPasswordLocal("CvSU@Staff2026!");
  const now = new Date().toISOString();

  const seeded = [
    {
      id: "USR-ADMIN-01", username: "admin",
      fullName: "Dr. Evelyn M. Santos — System Administrator", role: "admin",
      deskPost: "Office of the Campus Security & MIS", passwordHash: adminHash,
      isActive: true, failedAttempts: 0, lockedUntil: null, createdAt: now, lastLogin: null,
    },
    {
      id: "USR-STAFF-01", username: "staff.mendoza",
      fullName: "Ms. A. Mendoza — Admin Lobby Desk", role: "receptionist",
      deskPost: "Admin Lobby Desk", passwordHash: staffHash,
      isActive: true, failedAttempts: 0, lockedUntil: null, createdAt: now, lastLogin: null,
    },
    {
      id: "USR-STAFF-02", username: "staff.villanueva",
      fullName: "SG R. Villanueva — Main Gate Post 1", role: "receptionist",
      deskPost: "Main Gate Post 1", passwordHash: staffHash,
      isActive: true, failedAttempts: 0, lockedUntil: null, createdAt: now, lastLogin: null,
    },
    {
      id: "USR-STAFF-03", username: "staff.delacruz",
      fullName: "Mr. J. Dela Cruz — Registrar Front Desk", role: "receptionist",
      deskPost: "Registrar Front Desk", passwordHash: staffHash,
      isActive: true, failedAttempts: 0, lockedUntil: null, createdAt: now, lastLogin: null,
    },
  ];

  localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(seeded));
  return seeded;
}

export function saveLocalStaff(staffList) {
  localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(staffList));
}

export function saveSession(session) {
  try { sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session)); } catch {}
}

export function loadSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed.expiresAt && Date.now() > parsed.expiresAt) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSession() {
  try { sessionStorage.removeItem(SESSION_STORAGE_KEY); } catch {}
}
