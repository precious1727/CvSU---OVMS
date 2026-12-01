import crypto from "crypto";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import jwt from "jsonwebtoken";
import {
  execute,
  getSetting,
  initDatabase,
  logAudit,
  queryAll,
  queryOne,
  resetDemoData,
  setSetting,
} from "./db.js";
import { authenticateToken, requireRole } from "./middleware/auth.js";
import {
  JWT_SECRET,
  LOCKOUT_MINUTES,
  MAX_FAILED_ATTEMPTS,
  SESSION_EXPIRY_MINUTES,
  computeVisitorIntegrityHash,
  hashPassword,
  maskId,
  maskPhone,
  sanitizeString,
  validatePasswordStrength,
  validateUsername,
  validateVisitorInput,
  verifyPassword,
} from "./utils/security.js";
import { registerVisitorRoutes } from "./visitorRoutes.js";

const PORT = process.env.PORT || 4000;
const app = express();

app.use(helmet());
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "100kb" }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests from this IP. Please try again later." },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many login attempts from this device. Please wait 15 minutes." },
});

app.use("/api", apiLimiter);

const WATCHLIST = [
  {
    name: "blocked visitor",
    id: "ID-0000",
    reason: "Campus Security Advisory #2025-14 (Unauthorized Solicitation)",
  },
  {
    name: "carlos mendiola",
    id: "DL-0099",
    reason: "Unresolved Gate Clearance Hold — Civil Security Office",
  },
];

function serializeVisitor(row, { unmask = false } = {}) {
  let notes = [];
  try {
    notes = JSON.parse(row.notes_json || "[]");
  } catch {
    notes = [];
  }

  const rawObj = {
    id: row.id,
    tag: row.tag,
    name: row.name,
    org: row.org,
    phone: row.phone || "",
    category: row.category,
    idType: row.id_type,
    idNumber: row.id_number,
    custody: row.custody,
    office: row.office,
    host: row.host,
    purpose: row.purpose,
    items: row.items || "",
    plate: row.plate || "",
    escort: Boolean(row.escort),
    timeIn: row.time_in,
    dueAt: row.due_at,
    timeOut: row.time_out,
    status: row.status,
    notes,
    isArchived: Boolean(row.is_archived),
    archivedAt: row.archived_at,
    createdBy: row.created_by || "",
    updatedAt: row.updated_at || null,
    updatedBy: row.updated_by || null,
  };

  const expectedHash = computeVisitorIntegrityHash(rawObj);
  const integrityValid = expectedHash === row.integrity_hash;

  return {
    ...rawObj,
    phone: unmask ? rawObj.phone : maskPhone(rawObj.phone),
    idNumber: unmask ? rawObj.idNumber : maskId(rawObj.idNumber),
    piiMasked: !unmask,
    integrityValid,
    integrityHash: (row.integrity_hash || "").slice(0, 12),
  };
}

function getClientIp(req) {
  return req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "127.0.0.1";
}

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "CvSU OVMS Security API",
    security: {
      auth: "JWT HS256 + Revocation List",
      hashing: "bcrypt (12 rounds)",
      sqlProtection: "SQLite Parameterized Prepared Statements",
      rbac: "Enforced (admin, receptionist)",
    },
    timestamp: new Date().toISOString(),
  });
});

app.post("/api/auth/login", loginLimiter, (req, res) => {
  const username = sanitizeString(req.body?.username, 40).toLowerCase();
  const password = String(req.body?.password || "");
  const ip = getClientIp(req);

  if (!username || !password) {
    return res.status(400).json({ error: "Username and password are required." });
  }

  const user = queryOne("SELECT * FROM users WHERE username = ?", [username]);
  if (!user) {
    logAudit({
      type: "LOGIN_FAILED",
      actor: username,
      role: "unknown",
      ipAddress: ip,
      text: `Failed login attempt for unrecognized username "${username}".`,
    });
    return res.status(401).json({ error: "Invalid username or password." });
  }

  if (!user.is_active) {
    logAudit({
      type: "LOGIN_FAILED",
      actor: user.full_name,
      role: user.role,
      ipAddress: ip,
      text: `Blocked login attempt on deactivated account (${user.username}).`,
    });
    return res.status(403).json({
      error: "This account has been deactivated. Contact the System Administrator.",
    });
  }

  if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    const minsLeft = Math.ceil((new Date(user.locked_until).getTime() - Date.now()) / 60000);
    return res.status(423).json({
      error: `Account temporarily locked due to repeated failed logins. Try again in ${minsLeft} minute(s) or contact an Administrator.`,
    });
  }

  const valid = verifyPassword(password, user.password_hash);
  if (!valid) {
    const nextAttempts = (user.failed_attempts || 0) + 1;
    let lockedUntil = null;
    if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
      lockedUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60000).toISOString();
      execute(
        "UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?",
        [nextAttempts, lockedUntil, user.id]
      );
      logAudit({
        type: "ACCOUNT_LOCKED",
        actor: user.full_name,
        role: user.role,
        ipAddress: ip,
        text: `Account "${user.username}" locked for ${LOCKOUT_MINUTES} mins after ${MAX_FAILED_ATTEMPTS} failed login attempts.`,
      });
      return res.status(423).json({
        error: `Account locked for ${LOCKOUT_MINUTES} minutes after ${MAX_FAILED_ATTEMPTS} failed attempts.`,
      });
    }

    execute("UPDATE users SET failed_attempts = ? WHERE id = ?", [nextAttempts, user.id]);
    logAudit({
      type: "LOGIN_FAILED",
      actor: user.full_name,
      role: user.role,
      ipAddress: ip,
      text: `Invalid password entered for "${user.username}" (Attempt ${nextAttempts}/${MAX_FAILED_ATTEMPTS}).`,
    });
    return res.status(401).json({
      error: `Invalid username or password. (${MAX_FAILED_ATTEMPTS - nextAttempts} attempt(s) remaining before lockout)`,
    });
  }

  const nowIso = new Date().toISOString();
  execute(
    "UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login = ? WHERE id = ?",
    [nowIso, user.id]
  );

  const jti = crypto.randomUUID();
  const expiresInSeconds = SESSION_EXPIRY_MINUTES * 60;
  const token = jwt.sign(
    { sub: user.id, username: user.username, role: user.role, jti },
    JWT_SECRET,
    { algorithm: "HS256", expiresIn: expiresInSeconds }
  );

  logAudit({
    type: "LOGIN_SUCCESS",
    actor: user.full_name,
    role: user.role,
    ipAddress: ip,
    text: `Authenticated session started for ${user.username} (${user.role.toUpperCase()}).`,
  });

  return res.json({
    token,
    expiresIn: expiresInSeconds,
    user: {
      id: user.id,
      username: user.username,
      fullName: user.full_name,
      role: user.role,
      deskPost: user.desk_post,
      lastLogin: nowIso,
    },
  });
});

app.post("/api/auth/logout", authenticateToken, (req, res) => {
  execute(
    "INSERT OR REPLACE INTO revoked_tokens (jti, expires_at) VALUES (?, ?)",
    [req.user.jti, req.user.exp]
  );
  logAudit({
    type: "LOGOUT",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `User ${req.user.username} signed out; session token revoked.`,
  });
  res.json({ message: "Signed out securely." });
});

app.get("/api/auth/me", authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

app.get("/api/state", authenticateToken, (req, res) => {
  const visitorRows = queryAll("SELECT * FROM visitors WHERE is_archived = 0 ORDER BY time_in DESC");
  const expectedRows = queryAll("SELECT * FROM expected_visits ORDER BY scheduled_time ASC");
  const auditRows =
    req.user.role === "admin"
      ? queryAll("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 300")
      : queryAll(
          "SELECT * FROM audit_logs WHERE type IN ('CHECK_IN', 'CHECK_OUT', 'DENIED', 'NOTE') ORDER BY id DESC LIMIT 150"
        );

  const nextTagNum = parseInt(getSetting("nextTagNum", "47"), 10) || 47;
  const retentionDays = parseInt(getSetting("retentionDays", "90"), 10) || 90;

  res.json({
    nextTagNum,
    retentionDays,
    visitors: visitorRows.map((r) => serializeVisitor(r, { unmask: false })),
    expected: expectedRows.map((e) => ({
      id: e.id,
      name: e.name,
      org: e.org,
      category: e.category,
      idType: e.id_type,
      idNumber: e.id_number,
      office: e.office,
      host: e.host,
      purpose: e.purpose,
      scheduledTime: e.scheduled_time,
      escort: Boolean(e.escort),
    })),
    audit: auditRows.map((a) => ({
      id: a.id,
      time: a.time,
      type: a.type,
      actor: a.actor,
      role: a.role,
      text: a.text,
    })),
  });
});

app.post("/api/visitors", authenticateToken, (req, res) => {
  const { form, expectedId } = req.body || {};
  if (!form) return res.status(400).json({ error: "Visitor form data is required." });

  const validationErrors = validateVisitorInput(form);
  if (validationErrors.length > 0) {
    return res.status(400).json({ error: validationErrors[0], details: validationErrors });
  }

  const name = sanitizeString(form.name, 100);
  const idNumber = sanitizeString(form.idNumber, 40);

  const watchlistHit = WATCHLIST.find(
    (w) =>
      name.toLowerCase().includes(w.name) ||
      idNumber.toLowerCase() === w.id.toLowerCase()
  );
  if (watchlistHit) {
    return res.status(403).json({
      error: `Entry Blocked: Visitor matched Campus Restricted List (${watchlistHit.reason}). Use Deny Entry instead.`,
    });
  }

  const nextTagNum = parseInt(getSetting("nextTagNum", "47"), 10) || 47;
  const tag =
    sanitizeString(form.tag, 20).toUpperCase() ||
    `TAG-${String(nextTagNum).padStart(3, "0")}`;
  const durationMins = Math.min(Math.max(parseInt(form.duration, 10) || 60, 15), 720);
  const nowIso = new Date().toISOString();
  const dueAt = new Date(Date.now() + durationMins * 60000).toISOString();

  const newVisitor = {
    id: `VIS-${Date.now()}`,
    tag,
    name,
    org: sanitizeString(form.org, 120),
    phone: sanitizeString(form.phone, 25),
    category: sanitizeString(form.category, 60) || "Parent / Guardian",
    idType: sanitizeString(form.idType, 60) || "PhilSys National ID",
    idNumber,
    custody: sanitizeString(form.custody, 60) || "Held at Desk (Tag Issued)",
    office: sanitizeString(form.office, 120),
    host: sanitizeString(form.host, 100),
    purpose: sanitizeString(form.purpose, 200),
    items: sanitizeString(form.items, 150),
    plate: sanitizeString(form.plate, 20).toUpperCase(),
    escort: form.escort ? 1 : 0,
    timeIn: nowIso,
    dueAt,
    timeOut: null,
    status: "checked_in",
  };

  const integrityHash = computeVisitorIntegrityHash(newVisitor);

  execute(
    `INSERT INTO visitors (
      id, tag, name, org, phone, category, id_type, id_number, custody,
      office, host, purpose, items, plate, escort, time_in, due_at, time_out,
      status, notes_json, is_archived, archived_at, integrity_hash, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 0, NULL, ?, ?)`,
    [
      newVisitor.id, newVisitor.tag, newVisitor.name, newVisitor.org, newVisitor.phone,
      newVisitor.category, newVisitor.idType, newVisitor.idNumber, newVisitor.custody,
      newVisitor.office, newVisitor.host, newVisitor.purpose, newVisitor.items,
      newVisitor.plate, newVisitor.escort, newVisitor.timeIn, newVisitor.dueAt,
      newVisitor.timeOut, newVisitor.status, integrityHash, req.user.fullName,
    ]
  );

setSetting("nextTagNum", nextTagNum + 1);
  if (expectedId) {
    const cleanExpId = sanitizeString(expectedId, 40);
    try {
      execute("ALTER TABLE visitor_booking_links ADD COLUMN visitor_id TEXT DEFAULT NULL");
    } catch {
      // column already exists
    }
    try {
      execute("UPDATE visitor_booking_links SET visitor_id = ? WHERE booking_id = ?", [
        newVisitor.id,
        cleanExpId,
      ]);
    } catch {
      // ignore if visitor table not initialized yet
    }
    execute("DELETE FROM expected_visits WHERE id = ?", [cleanExpId]);
  }

  logAudit({
    type: "CHECK_IN",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `Issued ${newVisitor.tag} to ${newVisitor.name} → ${newVisitor.office} (${newVisitor.custody}).`,
  });

  const saved = queryOne("SELECT * FROM visitors WHERE id = ?", [newVisitor.id]);
  res.status(201).json({ visitor: serializeVisitor(saved, { unmask: false }) });
});

app.post("/api/visitors/deny", authenticateToken, (req, res) => {
  const { form, reason } = req.body || {};
  const cleanReason = sanitizeString(reason, 200);
  if (!cleanReason || cleanReason.length < 3) {
    return res.status(400).json({ error: "A valid reason for denial is required." });
  }

  const nowIso = new Date().toISOString();
  const name = sanitizeString(form?.name, 100) || "Unidentified Visitor";
  const denied = {
    id: `VIS-${Date.now()}`,
    tag: "DENIED",
    name,
    org: sanitizeString(form?.org, 120) || "Unaffiliated",
    phone: sanitizeString(form?.phone, 25),
    category: sanitizeString(form?.category, 60) || "Parent / Guardian",
    idType: sanitizeString(form?.idType, 60) || "PhilSys National ID",
    idNumber: sanitizeString(form?.idNumber, 40) || "N/A",
    custody: "Not Issued",
    office: sanitizeString(form?.office, 120) || "Main Gatehouse",
    host: sanitizeString(form?.host, 100) || "N/A",
    purpose: sanitizeString(form?.purpose, 200) || "Entry Denied",
    items: sanitizeString(form?.items, 150),
    plate: sanitizeString(form?.plate, 20).toUpperCase(),
    escort: 1,
    timeIn: nowIso,
    dueAt: nowIso,
    timeOut: nowIso,
    status: "denied",
  };

  const notes = [`DENIED ENTRY: ${cleanReason}`];
  const integrityHash = computeVisitorIntegrityHash(denied);

  execute(
    `INSERT INTO visitors (
      id, tag, name, org, phone, category, id_type, id_number, custody,
      office, host, purpose, items, plate, escort, time_in, due_at, time_out,
      status, notes_json, is_archived, archived_at, integrity_hash, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)`,
    [
      denied.id, denied.tag, denied.name, denied.org, denied.phone, denied.category,
      denied.idType, denied.idNumber, denied.custody, denied.office, denied.host,
      denied.purpose, denied.items, denied.plate, denied.escort, denied.timeIn,
      denied.dueAt, denied.timeOut, denied.status, JSON.stringify(notes),
      integrityHash, req.user.fullName,
    ]
  );

  logAudit({
    type: "DENIED",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `Campus entry denied for ${name}. Reason: ${cleanReason}`,
  });

  const saved = queryOne("SELECT * FROM visitors WHERE id = ?", [denied.id]);
  res.status(201).json({ visitor: serializeVisitor(saved, { unmask: false }) });
});

app.post("/api/visitors/:id/checkout", authenticateToken, (req, res) => {
  const id = sanitizeString(req.params.id, 40);
  const target = queryOne("SELECT * FROM visitors WHERE id = ?", [id]);
  if (!target) return res.status(404).json({ error: "Visitor record not found." });
  if (target.status !== "checked_in") {
    return res.status(400).json({ error: "Visitor is already signed out or denied." });
  }

  const nowIso = new Date().toISOString();
  const updated = { ...target, status: "checked_out", time_out: nowIso };
  const newHash = computeVisitorIntegrityHash(updated);

  execute(
    "UPDATE visitors SET status = 'checked_out', time_out = ?, integrity_hash = ?, updated_at = ?, updated_by = ? WHERE id = ?",
    [nowIso, newHash, nowIso, req.user.fullName, id]
  );

  const idMsg = String(target.custody || "").startsWith("Held")
    ? " Held ID returned to visitor."
    : "";

  logAudit({
    type: "CHECK_OUT",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `${target.tag} (${target.name}) signed out from ${target.office}.${idMsg}`,
  });

  const saved = queryOne("SELECT * FROM visitors WHERE id = ?", [id]);
  res.json({ visitor: serializeVisitor(saved, { unmask: false }) });
});

app.post("/api/visitors/:id/notes", authenticateToken, (req, res) => {
  const id = sanitizeString(req.params.id, 40);
  const noteText = sanitizeString(req.body?.note, 240);
  if (!noteText || noteText.length < 2) {
    return res.status(400).json({ error: "Desk remark cannot be empty." });
  }

  const target = queryOne("SELECT * FROM visitors WHERE id = ?", [id]);
  if (!target) return res.status(404).json({ error: "Visitor record not found." });

  let notes = [];
  try {
    notes = JSON.parse(target.notes_json || "[]");
  } catch {
    notes = [];
  }
  const stamp = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  notes.push(`${stamp} — ${noteText}`);

  execute("UPDATE visitors SET notes_json = ? WHERE id = ?", [JSON.stringify(notes), id]);

  logAudit({
    type: "NOTE",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `Remark added on ${target.tag} (${target.name}): "${noteText}"`,
  });

  const saved = queryOne("SELECT * FROM visitors WHERE id = ?", [id]);
  res.json({ visitor: serializeVisitor(saved, { unmask: false }) });
});

app.put("/api/visitors/:id", authenticateToken, requireRole("admin"), (req, res) => {
  const id = sanitizeString(req.params.id, 40);
  const target = queryOne("SELECT * FROM visitors WHERE id = ?", [id]);
  if (!target) return res.status(404).json({ error: "Visitor record not found." });

  const editReason = sanitizeString(req.body?.editReason, 200);
  if (!editReason || editReason.length < 3) {
    return res.status(400).json({ error: "An audit justification/reason is required to edit a visitor record." });
  }

  const updates = {
    name: sanitizeString(req.body?.name, 100) || target.name,
    org: sanitizeString(req.body?.org, 120) || target.org,
    phone:
      req.body?.phone !== undefined && !String(req.body.phone).includes("•")
        ? sanitizeString(req.body.phone, 25)
        : target.phone,
    office: sanitizeString(req.body?.office, 120) || target.office,
    host: sanitizeString(req.body?.host, 100) || target.host,
    purpose: sanitizeString(req.body?.purpose, 200) || target.purpose,
    items: req.body?.items !== undefined ? sanitizeString(req.body.items, 150) : target.items,
    plate:
      req.body?.plate !== undefined
        ? sanitizeString(req.body.plate, 20).toUpperCase()
        : target.plate,
  };

  const validationErrors = validateVisitorInput({
    ...updates,
    idNumber: target.id_number,
    tag: target.tag,
  });
  if (validationErrors.length > 0) {
    return res.status(400).json({ error: validationErrors[0] });
  }

  const nowIso = new Date().toISOString();
  const nextRow = { ...target, ...updates };
  const newHash = computeVisitorIntegrityHash(nextRow);

  execute(
    `UPDATE visitors
     SET name = ?, org = ?, phone = ?, office = ?, host = ?, purpose = ?, items = ?, plate = ?,
         integrity_hash = ?, updated_at = ?, updated_by = ?
     WHERE id = ?`,
    [
      updates.name, updates.org, updates.phone, updates.office, updates.host,
      updates.purpose, updates.items, updates.plate, newHash, nowIso, req.user.fullName, id,
    ]
  );

  logAudit({
    type: "EDIT_RECORD",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `Authorized Admin edit on ${target.tag} (${updates.name}). Reason: "${editReason}". Integrity hash updated.`,
  });

  const saved = queryOne("SELECT * FROM visitors WHERE id = ?", [id]);
  res.json({ visitor: serializeVisitor(saved, { unmask: false }) });
});

app.post("/api/visitors/:id/reveal-pii", authenticateToken, requireRole("admin"), (req, res) => {
  const id = sanitizeString(req.params.id, 40);
  const target = queryOne("SELECT * FROM visitors WHERE id = ?", [id]);
  if (!target) return res.status(404).json({ error: "Visitor record not found." });

  logAudit({
    type: "PII_ACCESS",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `Administrator viewed unmasked personal contact/ID details for ${target.tag} (${target.name}).`,
  });

  res.json({ id: target.id, phone: target.phone || "None", idNumber: target.id_number });
});

app.post("/api/expected", authenticateToken, (req, res) => {
  const form = req.body || {};
  const name = sanitizeString(form.name, 100);
  const org = sanitizeString(form.org, 120);
  const office = sanitizeString(form.office, 120);
  const host = sanitizeString(form.host, 100);
  const purpose = sanitizeString(form.purpose, 200);
  const scheduledTime = sanitizeString(form.scheduledTime, 10) || "14:00";

  if (!name || !org || !office || !host || !purpose) {
    return res.status(400).json({ error: "All required appointment fields must be completed." });
  }

  const id = `EXP-${Date.now()}`;
  execute(
    `INSERT INTO expected_visits (
      id, name, org, category, id_type, id_number, office, host, purpose, scheduled_time, escort, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, name, org, "Guest Lecturer / Partner", "PRC / Gov Employee ID", "",
      office, host, purpose, scheduledTime, 0, new Date().toISOString(),
    ]
  );

  logAudit({
    type: "NOTE",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `Scheduled appointment: ${name} → ${office} at ${scheduledTime}.`,
  });

  res.status(201).json({
    expected: {
      id, name, org, category: "Guest Lecturer / Partner", idType: "PRC / Gov Employee ID",
      idNumber: "", office, host, purpose, scheduledTime, escort: false,
    },
  });
});

app.delete("/api/expected/:id", authenticateToken, (req, res) => {
  const id = sanitizeString(req.params.id, 40);
  const exp = queryOne("SELECT * FROM expected_visits WHERE id = ?", [id]);
  if (!exp) return res.status(404).json({ error: "Scheduled appointment not found." });

  execute("DELETE FROM expected_visits WHERE id = ?", [id]);
  logAudit({
    type: "NOTE",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `Removed scheduled appointment for ${exp.name}.`,
  });
  res.json({ deleted: true });
});

app.get("/api/reports", authenticateToken, requireRole("admin"), (req, res) => {
  const period = ["daily", "weekly", "monthly"].includes(req.query.period) ? req.query.period : "daily";
  const daysMap = { daily: 1, weekly: 7, monthly: 30 };
  const cutoffIso = new Date(Date.now() - daysMap[period] * 24 * 60 * 60 * 1000).toISOString();
  const rows = queryAll("SELECT * FROM visitors WHERE time_in >= ? ORDER BY time_in DESC", [cutoffIso]);
  const visitors = rows.map((r) => serializeVisitor(r, { unmask: false }));

  if (req.query.exported === "true") {
    logAudit({
      type: "REPORT_EXPORT",
      actor: req.user.fullName,
      role: req.user.role,
      ipAddress: getClientIp(req),
      text: `Generated and exported ${period.toUpperCase()} visitor report (${visitors.length} records).`,
    });
  }

  res.json({ period, generatedAt: new Date().toISOString(), total: visitors.length, visitors });
});

app.get("/api/staff", authenticateToken, requireRole("admin"), (_req, res) => {
  const rows = queryAll(
    "SELECT id, username, full_name, role, desk_post, is_active, failed_attempts, locked_until, created_at, last_login FROM users ORDER BY created_at ASC"
  );
  res.json({
    staff: rows.map((u) => ({
      id: u.id, username: u.username, fullName: u.full_name, role: u.role,
      deskPost: u.desk_post, isActive: Boolean(u.is_active), failedAttempts: u.failed_attempts,
      lockedUntil: u.locked_until, createdAt: u.created_at, lastLogin: u.last_login,
    })),
  });
});

app.post("/api/staff", authenticateToken, requireRole("admin"), (req, res) => {
  const username = sanitizeString(req.body?.username, 40).toLowerCase();
  const fullName = sanitizeString(req.body?.fullName, 100);
  const deskPost = sanitizeString(req.body?.deskPost, 100);
  const role = req.body?.role === "admin" ? "admin" : "receptionist";
  const password = String(req.body?.password || "");

  const uErr = validateUsername(username);
  if (uErr) return res.status(400).json({ error: uErr });
  if (!fullName || fullName.length < 3) return res.status(400).json({ error: "Full name must be at least 3 characters." });
  const pErr = validatePasswordStrength(password);
  if (pErr) return res.status(400).json({ error: pErr });

  if (queryOne("SELECT id FROM users WHERE username = ?", [username])) {
    return res.status(409).json({ error: "Username is already registered." });
  }

  const id = `USR-${Date.now()}`;
  const nowIso = new Date().toISOString();
  execute(
    `INSERT INTO users (id, username, full_name, role, desk_post, password_hash, is_active, failed_attempts, locked_until, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, 0, NULL, ?)`,
    [id, username, fullName, role, deskPost || "Main Desk", hashPassword(password), nowIso]
  );

  logAudit({
    type: "STAFF_MGMT",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `Created ${role.toUpperCase()} account "${username}" (${fullName}) with bcrypt-12 hashed password.`,
  });

  res.status(201).json({
    staff: {
      id, username, fullName, role, deskPost: deskPost || "Main Desk",
      isActive: true, failedAttempts: 0, lockedUntil: null, createdAt: nowIso, lastLogin: null,
    },
  });
});

app.patch("/api/staff/:id/status", authenticateToken, requireRole("admin"), (req, res) => {
  const id = sanitizeString(req.params.id, 40);
  if (id === req.user.id) return res.status(400).json({ error: "You cannot deactivate your own active administrator account." });
  const user = queryOne("SELECT id, username, full_name, is_active FROM users WHERE id = ?", [id]);
  if (!user) return res.status(404).json({ error: "Staff account not found." });

  const nextActive = user.is_active ? 0 : 1;
  execute("UPDATE users SET is_active = ? WHERE id = ?", [nextActive, id]);
  logAudit({
    type: "STAFF_MGMT",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `${nextActive ? "Activated" : "Deactivated"} account "${user.username}" (${user.full_name}).`,
  });
  res.json({ id, isActive: Boolean(nextActive) });
});

app.post("/api/staff/:id/unlock", authenticateToken, requireRole("admin"), (req, res) => {
  const id = sanitizeString(req.params.id, 40);
  const user = queryOne("SELECT id, username FROM users WHERE id = ?", [id]);
  if (!user) return res.status(404).json({ error: "Staff account not found." });

  execute("UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?", [id]);
  logAudit({
    type: "STAFF_MGMT",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `Unlocked account "${user.username}" and reset failed login counter.`,
  });
  res.json({ unlocked: true });
});

app.post("/api/staff/:id/reset-password", authenticateToken, requireRole("admin"), (req, res) => {
  const id = sanitizeString(req.params.id, 40);
  const newPassword = String(req.body?.password || "");
  const pErr = validatePasswordStrength(newPassword);
  if (pErr) return res.status(400).json({ error: pErr });

  const user = queryOne("SELECT id, username FROM users WHERE id = ?", [id]);
  if (!user) return res.status(404).json({ error: "Staff account not found." });

  execute(
    "UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?",
    [hashPassword(newPassword), id]
  );
  logAudit({
    type: "STAFF_MGMT",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `Reset password for "${user.username}" (re-hashed with bcrypt-12).`,
  });
  res.json({ reset: true });
});

app.get("/api/archive", authenticateToken, requireRole("admin"), (_req, res) => {
  const retentionDays = parseInt(getSetting("retentionDays", "90"), 10) || 90;
  const rows = queryAll("SELECT * FROM visitors WHERE is_archived = 1 ORDER BY archived_at DESC");
  res.json({ retentionDays, archived: rows.map((r) => serializeVisitor(r, { unmask: false })) });
});

app.put("/api/archive/retention", authenticateToken, requireRole("admin"), (req, res) => {
  const days = parseInt(req.body?.retentionDays, 10);
  if (![30, 60, 90, 180, 365].includes(days)) {
    return res.status(400).json({ error: "Retention period must be 30, 60, 90, 180, or 365 days." });
  }
  setSetting("retentionDays", days);
  logAudit({
    type: "ARCHIVE",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `Updated visitor record retention policy to ${days} days.`,
  });
  res.json({ retentionDays: days });
});

app.post("/api/archive/run", authenticateToken, requireRole("admin"), (req, res) => {
  const candidates = queryAll("SELECT id FROM visitors WHERE is_archived = 0 AND status IN ('checked_out', 'denied')");
  const nowIso = new Date().toISOString();
  for (const c of candidates) {
    execute("UPDATE visitors SET is_archived = 1, archived_at = ? WHERE id = ?", [nowIso, c.id]);
  }
  logAudit({
    type: "ARCHIVE",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `Archived ${candidates.length} completed/denied visitor record(s) into cold storage.`,
  });
  res.json({ archivedCount: candidates.length });
});

app.post("/api/archive/:id/restore", authenticateToken, requireRole("admin"), (req, res) => {
  const id = sanitizeString(req.params.id, 40);
  const row = queryOne("SELECT id, tag, name FROM visitors WHERE id = ? AND is_archived = 1", [id]);
  if (!row) return res.status(404).json({ error: "Archived visitor record not found." });

  execute("UPDATE visitors SET is_archived = 0, archived_at = NULL WHERE id = ?", [id]);
  logAudit({
    type: "ARCHIVE",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `Restored archived record ${row.tag} (${row.name}) to active daily registry.`,
  });
  res.json({ restored: true });
});

app.delete("/api/archive/purge", authenticateToken, requireRole("admin"), (req, res) => {
  const retentionDays = parseInt(getSetting("retentionDays", "90"), 10) || 90;
  const forceAll = req.query.force === "true";
  const cutoff = new Date(Date.now() - retentionDays * 86400000).toISOString();
  const expired = forceAll
    ? queryAll("SELECT id FROM visitors WHERE is_archived = 1")
    : queryAll("SELECT id FROM visitors WHERE is_archived = 1 AND archived_at <= ?", [cutoff]);

  for (const e of expired) {
    execute("DELETE FROM visitors WHERE id = ?", [e.id]);
  }
  logAudit({
    type: "ARCHIVE",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: `Purged ${expired.length} archived visitor record(s) under ${retentionDays}-day Data Privacy retention policy.`,
  });
  res.json({ purgedCount: expired.length });
});

app.post("/api/admin/reset-demo", authenticateToken, requireRole("admin"), (req, res) => {
  resetDemoData();
  logAudit({
    type: "NOTE",
    actor: req.user.fullName,
    role: req.user.role,
    ipAddress: getClientIp(req),
    text: "Administrator reset campus visitor records back to default CvSU sample data.",
  });
  res.json({ reset: true });
});

// ==================== PUBLIC VISITOR ONLINE PRE-REGISTRATION ====================
const publicScheduleLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many appointment requests from this device. Please try again later." },
});

const PUBLIC_OFFICES = [
  { id: "REG", name: "Office of the University Registrar", building: "Admin Bldg. Ground Floor", contact: "Ms. L. Bautista (Registrar II)", hours: "Mon–Fri, 8:00 AM – 5:00 PM", status: "Peak Queue" },
  { id: "OSAS", name: "Office of Student Affairs & Services (OSAS)", building: "Student Union Bldg.", contact: "Dr. R. Pangilinan", hours: "Mon–Fri, 8:00 AM – 5:00 PM", status: "Open" },
  { id: "ADM", name: "Office of Admission & Testing", building: "Old Admin Annex", contact: "Mr. P. Villanueva", hours: "Mon–Fri, 8:00 AM – 5:00 PM", status: "Open" },
  { id: "CEIT", name: "CEIT — Dean's Office", building: "CEIT Bldg. 2nd Floor", contact: "Engr. M. Hernandez", hours: "Mon–Fri, 8:00 AM – 5:00 PM", status: "Open" },
  { id: "CASH", name: "Cashier & Accounting Office", building: "Admin Bldg. Window 1–4", contact: "Mrs. C. Magno", hours: "Mon–Fri, 8:00 AM – 4:30 PM", status: "Peak Queue" },
  { id: "PRES", name: "Office of the University President", building: "Admin Bldg. 2nd Floor", contact: "Exec. Sec. T. Alcaraz", hours: "Mon–Fri, 8:00 AM – 5:00 PM", status: "Open" },
  { id: "CSO", name: "Civil Security & Campus Safety Office", building: "Main Gatehouse", contact: "Chief D. Ramos", hours: "24/7 Campus Gate Operations", status: "Open" },
];

// Public office queue counts only — ZERO visitor PII exposed
app.get("/api/public/offices", (_req, res) => {
  const counts = queryAll(
    "SELECT office, COUNT(*) AS cnt FROM visitors WHERE status = 'checked_in' AND is_archived = 0 GROUP BY office"
  );
  const map = Object.fromEntries(counts.map((c) => [c.office, c.cnt]));
  res.json({
    offices: PUBLIC_OFFICES.map((o) => ({ ...o, activeCount: map[o.name] || 0 })),
  });
});

// Public visitor online booking -> inserts straight into expected_visits (Scheduled Visits tab)
app.post("/api/public/schedule", publicScheduleLimiter, (req, res) => {
  const body = req.body || {};
  if (!body.privacyConsent) {
    return res.status(400).json({ error: "Data Privacy Act (RA 10173) consent is required." });
  }

  const name = sanitizeString(body.name, 100);
  const org = sanitizeString(body.org, 120);
  const category = sanitizeString(body.category, 60) || "Parent / Guardian";
  const idType = sanitizeString(body.idType, 60) || "PhilSys National ID";
  const idNumber = sanitizeString(body.idNumber, 40);
  const office = sanitizeString(body.office, 120);
  const host = sanitizeString(body.host, 100);
  const purpose = sanitizeString(body.purpose, 200);
  const visitDate = sanitizeString(body.visitDate, 10);
  const scheduledTime = sanitizeString(body.scheduledTime, 5) || "14:00";
  const escort = body.escort ? 1 : 0;

  if (!/^[A-Za-zÀ-ÖØ-öø-ÿ0-9 .,'-]{2,100}$/.test(name)) {
    return res.status(400).json({ error: "Enter a valid full name (2–100 characters)." });
  }
  if (!org || org.length < 2 || !office || !host || host.length < 2 || !purpose || purpose.length < 3) {
    return res.status(400).json({ error: "Complete all required appointment fields." });
  }
  if (!idNumber || !/^[A-Za-z0-9\-/]{3,40}$/.test(idNumber)) {
    return res.status(400).json({ error: "ID Reference must be 3–40 alphanumeric/hyphen characters." });
  }

  const id = `EXP-${Date.now().toString().slice(-6)}`;
  const timeDisplay = visitDate ? `${visitDate} ${scheduledTime}` : scheduledTime;

  execute(
    `INSERT INTO expected_visits (
      id, name, org, category, id_type, id_number, office, host, purpose, scheduled_time, escort, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, name, org, category, idType, idNumber, office, host, purpose, timeDisplay, escort, new Date().toISOString()]
  );

  logAudit({
    type: "ONLINE_PRE_REG",
    actor: `Visitor Portal (${name})`,
    role: "visitor",
    ipAddress: getClientIp(req),
    text: `Online appointment submitted (${id}): ${name} → ${office} (ETA ${timeDisplay}).`,
  });

  res.status(201).json({
    booking: {
      id, name, org, category, idType, idNumber: maskId(idNumber),
      office, host, purpose, scheduledTime, visitDate, status: "scheduled",
    },
  });
});

// Privacy-safe self-lookup (requires BOTH Reference Code AND Surname to prevent IDOR)
app.post("/api/public/lookup", publicScheduleLimiter, (req, res) => {
  const refCode = sanitizeString(req.body?.referenceCode, 30).toUpperCase();
  const lastName = sanitizeString(req.body?.lastName, 60).toLowerCase();
  if (!refCode || lastName.length < 2) {
    return res.status(400).json({ error: "Reference Code and Surname are required." });
  }

  const exp = queryOne("SELECT * FROM expected_visits WHERE UPPER(id) = ?", [refCode]);
  if (exp && exp.name.toLowerCase().includes(lastName)) {
    return res.json({
      booking: {
        id: exp.id, name: exp.name, org: exp.org, category: exp.category,
        idType: exp.id_type, idNumber: maskId(exp.id_number), office: exp.office,
        host: exp.host, purpose: exp.purpose, scheduledTime: exp.scheduled_time, status: "scheduled",
      },
    });
  }

  const vis = queryOne("SELECT * FROM visitors WHERE UPPER(tag) = ? OR UPPER(id) = ?", [refCode, refCode]);
  if (vis && vis.name.toLowerCase().includes(lastName)) {
    return res.json({
      booking: {
        id: vis.id, tag: vis.tag, name: vis.name, org: vis.org, category: vis.category,
        idType: vis.id_type, idNumber: maskId(vis.id_number), office: vis.office,
        host: vis.host, purpose: vis.purpose, scheduledTime: vis.time_in, status: vis.status,
      },
    });
  }

  return res.status(404).json({ error: "No matching appointment found. Verify your Reference Code and Surname." });
});
registerVisitorRoutes(app);
initDatabase()
  .then(() => {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`============================================================`);
      console.log(`  CvSU OVMS Security API Server running on port ${PORT}`);
      console.log(`  Local URL:  http://localhost:${PORT}/api/health`);
      console.log(`  LAN Access: http://<YOUR-PC-IP>:${PORT}/api (for React Native)`);
      console.log(`  Database:   server/data/cvsu_ovms.db (SQLite Prepared Stmts)`);
      console.log(`============================================================`);
    });
  })
  .catch((err) => {
    console.error("Failed to initialize SQLite database:", err);
    process.exit(1);
  });
