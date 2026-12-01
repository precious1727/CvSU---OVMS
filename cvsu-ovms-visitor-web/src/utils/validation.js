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
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validateUsernameInput(username) {
  const clean = sanitizeInput(username, 40).toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(clean)) {
    return "Username must be 3–40 characters (letters, numbers, '.', '_', '-').";
  }
  return null;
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

export function validateRegistrationForm(form) {
  const errors = {};
  const uErr = validateUsernameInput(form.username);
  if (uErr) errors.username = uErr;

  const fullName = sanitizeInput(form.fullName, 100);
  if (!fullName || !NAME_REGEX.test(fullName)) {
    errors.fullName = "Enter your full name (2–100 valid characters).";
  }

  const org = sanitizeInput(form.org, 120);
  if (!org || org.length < 2) {
    errors.org = "Enter your affiliation, school, or company (min 2 characters).";
  }

  const phone = sanitizeInput(form.phone, 25);
  if (phone && !PHONE_REGEX.test(phone)) {
    errors.phone = "Use a valid PH mobile number (e.g., 0917-555-0148).";
  }

  const pwEval = evaluatePasswordStrength(form.password);
  if (!pwEval.valid) {
    errors.password = "Password must meet all 5 strong password security criteria.";
  }

  if (form.password !== form.confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  if (!form.privacyConsent) {
    errors.privacyConsent = "You must agree to the RA 10173 Data Privacy notice to create an account.";
  }

  return errors;
}

export function validateBookingForm(form) {
  const errors = {};
  const name = sanitizeInput(form.name, 100);
  const org = sanitizeInput(form.org, 120);
  const phone = sanitizeInput(form.phone, 25);
  const idNumber = sanitizeInput(form.idNumber, 40);
  const host = sanitizeInput(form.host, 100);
  const purpose = sanitizeInput(form.purpose, 200);
  const visitDate = sanitizeInput(form.visitDate, 10);
  const scheduledTime = sanitizeInput(form.scheduledTime, 5);

  if (!name || !NAME_REGEX.test(name)) {
    errors.name = "Enter a valid full name (2–100 characters, no HTML symbols).";
  }
  if (!org || org.length < 2) {
    errors.org = "Enter your affiliation, school, or company (min 2 characters).";
  }
  if (phone && !phone.includes("•") && !PHONE_REGEX.test(phone)) {
    errors.phone = "Use a valid PH mobile number (e.g., 0917-555-0148 or +639175550148).";
  }
  if (!idNumber || !ID_REF_REGEX.test(idNumber)) {
    errors.idNumber = "ID reference must be 3–40 letters, numbers, or hyphens (e.g., PHL-4821).";
  }
  if (!host || host.length < 2) {
    errors.host = "Specify the CvSU employee or officer you plan to visit.";
  }
  if (!visitDate || !DATE_REGEX.test(visitDate)) {
    errors.visitDate = "Select a valid visit date (YYYY-MM-DD).";
  }
  if (!scheduledTime || !TIME_REGEX.test(scheduledTime)) {
    errors.scheduledTime = "Select a valid 24-hour arrival time.";
  }
  if (!purpose || purpose.length < 3) {
    errors.purpose = "Enter a clear official purpose of visit (min 3 characters).";
  }
  if (!form.privacyConsent) {
    errors.privacyConsent = "Please confirm the Data Privacy Act (RA 10173) consent box.";
  }

  return errors;
}
