export function sanitizeInput(val, maxLen = 200) {
  if (val === null || val === undefined) return "";
  return String(val)
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLen);
}

const NAME_REGEX = /^[A-Za-zÀ-ÖØ-öø-ÿ0-9 .,'-]{2,100}$/;
const PHONE_REGEX = /^(\+63|0)9\d{2}[-\s]?\d{3}[-\s]?\d{4}$/;
const ID_REF_REGEX = /^[A-Za-z0-9\-/]{3,40}$/;
const TAG_REGEX = /^[A-Za-z0-9\-]{2,20}$/;

export function validateVisitorForm(form) {
  const errors = {};
  const name = sanitizeInput(form.name, 100);
  const org = sanitizeInput(form.org, 120);
  const phone = sanitizeInput(form.phone, 25);
  const idNumber = sanitizeInput(form.idNumber, 40);
  const tag = sanitizeInput(form.tag, 20).toUpperCase();
  const host = sanitizeInput(form.host, 100);
  const purpose = sanitizeInput(form.purpose, 200);

  if (!name || !NAME_REGEX.test(name)) {
    errors.name = "Enter a valid full name (2–100 characters, no special HTML symbols).";
  }
  if (!org || org.length < 2) {
    errors.org = "Enter affiliation, school, or company (min 2 characters).";
  }
  if (phone && !phone.includes("•") && !PHONE_REGEX.test(phone)) {
    errors.phone = "Use a valid PH mobile number (e.g., 0917-555-0148 or +639175550148).";
  }
  if (!idNumber || (!idNumber.includes("•") && !ID_REF_REGEX.test(idNumber))) {
    errors.idNumber = "ID reference must be 3–40 letters, numbers, or hyphens (e.g., PHL-4821).";
  }
  if (tag && !TAG_REGEX.test(tag)) {
    errors.tag = "Tag must be 2–20 alphanumeric/hyphen characters (e.g., TAG-047).";
  }
  if (!host || host.length < 2) {
    errors.host = "Specify the CvSU employee or officer to visit.";
  }
  if (!purpose || purpose.length < 3) {
    errors.purpose = "Enter a clear purpose of visit (min 3 characters).";
  }

  return errors;
}

export function evaluatePasswordStrength(password) {
  const pw = String(password || "");
  const checks = {
    length: pw.length >= 8 && pw.length <= 72,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    digit: /[0-9]/.test(pw),
    special: /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pw),
  };
  const score = Object.values(checks).filter(Boolean).length;
  const valid = score === 5;
  const label = score <= 2 ? "Weak" : score === 3 ? "Fair" : score === 4 ? "Good" : "Strong";
  return { checks, score, valid, label };
}

export function validateUsernameInput(username) {
  const clean = sanitizeInput(username, 40).toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(clean)) {
    return "Username must be 3–40 chars (letters, numbers, '.', '_', '-').";
  }
  return null;
}
