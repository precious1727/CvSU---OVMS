import bcrypt from "bcryptjs";
import crypto from "crypto";

export const BCRYPT_ROUNDS = 12;
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MINUTES = 15;
export const SESSION_EXPIRY_MINUTES = 30;

export const JWT_SECRET =
  process.env.OVMS_JWT_SECRET ||
  "cvsu-ovms-ias-2026-dev-secret-change-in-production-" +
    crypto.createHash("sha256").update("cvsu-indang-ovms-2026").digest("hex").slice(0, 32);

export function hashPassword(plain) {
  return bcrypt.hashSync(String(plain), BCRYPT_ROUNDS);
}

export function verifyPassword(plain, hash) {
  if (!plain || !hash) return false;
  return bcrypt.compareSync(String(plain), String(hash));
}

export function sanitizeString(val, maxLen = 200) {
  if (val === null || val === undefined) return "";
  return String(val)
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLen);
}

export function maskId(val) {
  const clean = String(val || "").trim();
  if (!clean) return "—";
  if (clean.length <= 4) return clean;
  return `••••${clean.slice(-4)}`;
}

export function maskPhone(val) {
  const clean = String(val || "").trim();
  if (!clean) return "—";
  if (clean.length <= 4) return "••••";
  return `${clean.slice(0, 4)}-•••-${clean.slice(-4)}`;
}

export function computeVisitorIntegrityHash(v) {
  const canonical = JSON.stringify({
    id: v.id,
    tag: v.tag,
    name: v.name,
    org: v.org,
    phone: v.phone || "",
    category: v.category,
    idType: v.idType || v.id_type,
    idNumber: v.idNumber || v.id_number,
    office: v.office,
    host: v.host,
    purpose: v.purpose,
    timeIn: v.timeIn || v.time_in,
    timeOut: v.timeOut || v.time_out || null,
    status: v.status,
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export function validatePasswordStrength(password) {
  const pw = String(password || "");
  if (pw.length < 8) return "Password must be at least 8 characters long.";
  if (pw.length > 72) return "Password must not exceed 72 characters.";
  if (!/[A-Z]/.test(pw)) return "Password must include at least one uppercase letter.";
  if (!/[a-z]/.test(pw)) return "Password must include at least one lowercase letter.";
  if (!/[0-9]/.test(pw)) return "Password must include at least one number.";
  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pw)) {
    return "Password must include at least one special character.";
  }
  return null;
}

const NAME_REGEX = /^[A-Za-zÀ-ÖØ-öø-ÿ0-9 .,'-]{2,100}$/;
const PHONE_REGEX = /^(\+63|0)9\d{2}[-\s]?\d{3}[-\s]?\d{4}$/;
const ID_REF_REGEX = /^[A-Za-z0-9\-/]{3,40}$/;
const TAG_REGEX = /^[A-Za-z0-9\-]{2,20}$/;

export function validateVisitorInput(input, { isDenial = false } = {}) {
  const errors = [];
  const name = sanitizeString(input.name, 100);
  const org = sanitizeString(input.org, 120);
  const phone = sanitizeString(input.phone, 25);
  const idNumber = sanitizeString(input.idNumber, 40);
  const tag = sanitizeString(input.tag, 20).toUpperCase();
  const office = sanitizeString(input.office, 120);
  const host = sanitizeString(input.host, 100);
  const purpose = sanitizeString(input.purpose, 200);

  if (!isDenial) {
    if (!name || !NAME_REGEX.test(name)) {
      errors.push("Full Name must be 2–100 valid characters.");
    }
    if (!org || org.length < 2) {
      errors.push("Affiliation / School / Company is required (min 2 chars).");
    }
    if (phone && !PHONE_REGEX.test(phone)) {
      errors.push("Mobile Number must be a valid PH format (e.g., 0917-555-0148 or +639175550148).");
    }
    if (!idNumber || !ID_REF_REGEX.test(idNumber)) {
      errors.push("ID Reference must be 3–40 alphanumeric/hyphen characters (e.g., PHL-4821).");
    }
    if (tag && !TAG_REGEX.test(tag)) {
      errors.push("Visitor Tag must be 2–20 alphanumeric/hyphen characters (e.g., TAG-047).");
    }
    if (!office) {
      errors.push("Destination CvSU Office is required.");
    }
    if (!host || host.length < 2) {
      errors.push("Personnel / Officer to Visit is required.");
    }
    if (!purpose || purpose.length < 3) {
      errors.push("Official Purpose must be at least 3 characters.");
    }
  }
  return errors;
}

export function validateUsername(username) {
  const clean = sanitizeString(username, 40).toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(clean)) {
    return "Username must be 3–40 characters (letters, numbers, dots, underscores, hyphens).";
  }
  return null;
}
