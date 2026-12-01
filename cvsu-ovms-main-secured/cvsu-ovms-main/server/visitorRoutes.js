import crypto from "crypto";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import { execute, logAudit, queryAll, queryOne } from "./db.js";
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
  verifyPassword,
} from "./utils/security.js";

const PUBLIC_OFFICES = [
  { id: "REG", name: "Office of the University Registrar", building: "Admin Bldg. Ground Floor", contact: "Ms. L. Bautista (Registrar II)", hours: "Mon–Fri, 8:00 AM – 5:00 PM", status: "Peak Queue" },
  { id: "OSAS", name: "Office of Student Affairs & Services (OSAS)", building: "Student Union Bldg.", contact: "Dr. R. Pangilinan", hours: "Mon–Fri, 8:00 AM – 5:00 PM", status: "Open" },
  { id: "ADM", name: "Office of Admission & Testing", building: "Old Admin Annex", contact: "Mr. P. Villanueva", hours: "Mon–Fri, 8:00 AM – 5:00 PM", status: "Open" },
  { id: "CEIT", name: "CEIT — Dean's Office", building: "CEIT Bldg. 2nd Floor", contact: "Engr. M. Hernandez", hours: "Mon–Fri, 8:00 AM – 5:00 PM", status: "Open" },
  { id: "CASH", name: "Cashier & Accounting Office", building: "Admin Bldg. Window 1–4", contact: "Mrs. C. Magno", hours: "Mon–Fri, 8:00 AM – 4:30 PM", status: "Peak Queue" },
  { id: "PRES", name: "Office of the University President", building: "Admin Bldg. 2nd Floor", contact: "Exec. Sec. T. Alcaraz", hours: "Mon–Fri, 8:00 AM – 5:00 PM", status: "Open" },
  { id: "CSO", name: "Civil Security & Campus Safety Office", building: "Main Gatehouse", contact: "Chief D. Ramos", hours: "24/7 Campus Gate Operations", status: "Open" },
];

let visitorTablesReady = false;

function getClientIp(req) {
  return req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "127.0.0.1";
}

function computeBookingHash(b) {
  const canonical = JSON.stringify({
    id: b.id,
    name: b.name,
    org: b.org,
    office: b.office,
    host: b.host,
    purpose: b.purpose,
    scheduledTime: b.scheduledTime,
    status: b.status,
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

function ensureVisitorTables() {
  if (visitorTablesReady) return;

  // Separate visitor_accounts table enforces strict privilege separation from admin/staff users
  execute(
    `CREATE TABLE IF NOT EXISTS visitor_accounts (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      org TEXT NOT NULL,
      phone TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT DEFAULT NULL,
      created_at TEXT NOT NULL,
      last_login TEXT DEFAULT NULL
    )`,
    []
  );

  execute(
    `CREATE TABLE IF NOT EXISTS visitor_booking_links (
      booking_id TEXT PRIMARY KEY,
      visitor_account_id TEXT NOT NULL,
      visit_date TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      integrity_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
    []
  );

  try {
    execute("ALTER TABLE visitor_booking_links ADD COLUMN visitor_id TEXT DEFAULT NULL");
  } catch {
    // column already exists
  }

  // Seed default demo visitor account with bcrypt-12 hash + 1 pre-registered appointment
  const existing = queryOne("SELECT id FROM visitor_accounts WHERE username = ?", [
    "visitor.santos",
  ]);
  if (!existing) {
    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);
    execute(
      `INSERT INTO visitor_accounts (
        id, username, full_name, org, phone, password_hash, is_active, failed_attempts, locked_until, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 1, 0, NULL, ?)`,
      [
        "VIS-ACC-01",
        "visitor.santos",
        "Maria Clara Santos",
        "Parent of BSIT 3-3 Student",
        "0917-555-0148",
        hashPassword("CvSU@Visitor2026!"),
        nowIso,
      ]
    );

    const sampleId = "EXP-301";
    const expExists = queryOne("SELECT id FROM expected_visits WHERE id = ?", [sampleId]);
    if (!expExists) {
      execute(
        `INSERT INTO expected_visits (
          id, name, org, category, id_type, id_number, office, host, purpose, scheduled_time, escort, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        [
          sampleId,
          "Maria Clara Santos",
          "Parent of BSIT 3-3 Student",
          "Parent / Guardian",
          "PhilSys National ID",
          "PHL-4821",
          "Office of the University Registrar",
          "Ms. L. Bautista (Registrar II)",
          "Transcript / Diploma Claiming",
          `${todayIso} 14:00`,
          nowIso,
        ]
      );
    }

    const hash = computeBookingHash({
      id: sampleId,
      name: "Maria Clara Santos",
      org: "Parent of BSIT 3-3 Student",
      office: "Office of the University Registrar",
      host: "Ms. L. Bautista (Registrar II)",
      purpose: "Transcript / Diploma Claiming",
      scheduledTime: `${todayIso} 14:00`,
      status: "scheduled",
    });

    execute(
      `INSERT OR IGNORE INTO visitor_booking_links (
        booking_id, visitor_account_id, visit_date, phone, integrity_hash, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [sampleId, "VIS-ACC-01", todayIso, "0917-555-0148", hash, nowIso]
    );
  }

  visitorTablesReady = true;
}

function authenticateVisitorToken(req, res, next) {
  ensureVisitorTables();
  const authHeader = req.headers["authorization"] || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
  if (!token) {
    return res.status(401).json({ error: "Visitor authentication required. Please sign in." });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    if (decoded.role !== "visitor") {
      return res.status(403).json({ error: "Invalid portal role for this endpoint." });
    }

    const revoked = queryOne("SELECT jti FROM revoked_tokens WHERE jti = ?", [decoded.jti]);
    if (revoked) {
      return res.status(401).json({ error: "Session signed out. Please log in again." });
    }

    const acc = queryOne(
      "SELECT id, username, full_name, org, phone, is_active FROM visitor_accounts WHERE id = ?",
      [decoded.sub]
    );
    if (!acc || !acc.is_active) {
      return res.status(401).json({ error: "Visitor account is inactive." });
    }

    req.visitor = {
      id: acc.id,
      username: acc.username,
      fullName: acc.full_name,
      org: acc.org,
      phone: acc.phone,
      role: "visitor",
      jti: decoded.jti,
      exp: decoded.exp,
    };
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired session. Please sign in again." });
  }
}

function issueVisitorJwt(acc) {
  const jti = crypto.randomUUID();
  const expiresIn = SESSION_EXPIRY_MINUTES * 60;
  const token = jwt.sign(
    { sub: acc.id, username: acc.username, role: "visitor", jti },
    JWT_SECRET,
    { algorithm: "HS256", expiresIn }
  );
  return { token, expiresIn };
}

export function registerVisitorRoutes(app) {
  const visitorAuthLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many visitor auth requests. Please wait 15 minutes." },
  });

  app.get("/api/visitor/health", (_req, res) => {
    ensureVisitorTables();
    res.json({
      status: "ok",
      module: "CvSU OVMS Visitor Portal API",
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/visitor/register", visitorAuthLimiter, (req, res) => {
    ensureVisitorTables();
    const ip = getClientIp(req);
    const username = sanitizeString(req.body?.username, 40).toLowerCase();
    const fullName = sanitizeString(req.body?.fullName, 100);
    const org = sanitizeString(req.body?.org, 120);
    const phone = sanitizeString(req.body?.phone, 25);
    const password = String(req.body?.password || "");

    if (!req.body?.privacyConsent) {
      return res.status(400).json({ error: "RA 10173 Data Privacy consent is required." });
    }
    const uErr = validateUsername(username);
    if (uErr) return res.status(400).json({ error: uErr });
    if (!fullName || fullName.length < 2 || !org || org.length < 2) {
      return res.status(400).json({ error: "Full name and affiliation are required." });
    }
    const pErr = validatePasswordStrength(password);
    if (pErr) return res.status(400).json({ error: pErr });

    if (queryOne("SELECT id FROM visitor_accounts WHERE username = ?", [username])) {
      return res.status(409).json({ error: "Username is already registered." });
    }

    const id = `VIS-ACC-${Date.now()}`;
    const nowIso = new Date().toISOString();
    execute(
      `INSERT INTO visitor_accounts (
        id, username, full_name, org, phone, password_hash, is_active, failed_attempts, locked_until, created_at, last_login
      ) VALUES (?, ?, ?, ?, ?, ?, 1, 0, NULL, ?, ?)`,
      [id, username, fullName, org, phone, hashPassword(password), nowIso, nowIso]
    );

    logAudit({
      type: "VISITOR_REGISTER",
      actor: `Visitor (${fullName})`,
      role: "visitor",
      ipAddress: ip,
      text: `New visitor portal account "${username}" registered with bcrypt-12 hashed password.`,
    });

    const user = { id, username, fullName, org, phone, role: "visitor", lastLogin: nowIso };
    const { token, expiresIn } = issueVisitorJwt(user);
    return res.status(201).json({ token, expiresIn, user });
  });

  app.post("/api/visitor/login", visitorAuthLimiter, (req, res) => {
    ensureVisitorTables();
    const ip = getClientIp(req);
    const username = sanitizeString(req.body?.username, 40).toLowerCase();
    const password = String(req.body?.password || "");

    if (!username || !password) {
      return res.status(400).json({ error: "Username and password are required." });
    }

    const acc = queryOne("SELECT * FROM visitor_accounts WHERE username = ?", [username]);
    if (!acc) {
      logAudit({
        type: "LOGIN_FAILED",
        actor: `Visitor (${username})`,
        role: "visitor",
        ipAddress: ip,
        text: `Failed visitor portal login for unrecognized username "${username}".`,
      });
      return res.status(401).json({ error: "Invalid username or password." });
    }

    if (!acc.is_active) {
      return res.status(403).json({ error: "This visitor account is inactive." });
    }

    if (acc.locked_until && new Date(acc.locked_until).getTime() > Date.now()) {
      const minsLeft = Math.ceil((new Date(acc.locked_until).getTime() - Date.now()) / 60000);
      return res.status(423).json({
        error: `Account temporarily locked due to failed logins. Try again in ${minsLeft} minute(s).`,
      });
    }

    if (!verifyPassword(password, acc.password_hash)) {
      const nextFails = (acc.failed_attempts || 0) + 1;
      let lockedUntil = null;
      if (nextFails >= MAX_FAILED_ATTEMPTS) {
        lockedUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60000).toISOString();
        execute(
          "UPDATE visitor_accounts SET failed_attempts = ?, locked_until = ? WHERE id = ?",
          [nextFails, lockedUntil, acc.id]
        );
        logAudit({
          type: "ACCOUNT_LOCKED",
          actor: `Visitor (${acc.full_name})`,
          role: "visitor",
          ipAddress: ip,
          text: `Visitor account "${acc.username}" locked for ${LOCKOUT_MINUTES} mins after ${MAX_FAILED_ATTEMPTS} failed logins.`,
        });
        return res.status(423).json({
          error: `Account locked for ${LOCKOUT_MINUTES} minutes after ${MAX_FAILED_ATTEMPTS} failed attempts.`,
        });
      }

      execute("UPDATE visitor_accounts SET failed_attempts = ? WHERE id = ?", [nextFails, acc.id]);
      logAudit({
        type: "LOGIN_FAILED",
        actor: `Visitor (${acc.full_name})`,
        role: "visitor",
        ipAddress: ip,
        text: `Invalid password on visitor account "${acc.username}" (${nextFails}/${MAX_FAILED_ATTEMPTS}).`,
      });
      return res.status(401).json({
        error: `Invalid username or password. (${MAX_FAILED_ATTEMPTS - nextFails} attempt(s) remaining)`,
      });
    }

    const nowIso = new Date().toISOString();
    execute(
      "UPDATE visitor_accounts SET failed_attempts = 0, locked_until = NULL, last_login = ? WHERE id = ?",
      [nowIso, acc.id]
    );

    logAudit({
      type: "LOGIN_SUCCESS",
      actor: `Visitor (${acc.full_name})`,
      role: "visitor",
      ipAddress: ip,
      text: `Visitor "${acc.username}" signed in to Online Pre-Registration Portal.`,
    });

    const user = {
      id: acc.id,
      username: acc.username,
      fullName: acc.full_name,
      org: acc.org,
      phone: acc.phone,
      role: "visitor",
      lastLogin: nowIso,
    };
    const { token, expiresIn } = issueVisitorJwt(user);
    return res.json({ token, expiresIn, user });
  });

  app.post("/api/visitor/logout", authenticateVisitorToken, (req, res) => {
    execute("INSERT OR REPLACE INTO revoked_tokens (jti, expires_at) VALUES (?, ?)", [
      req.visitor.jti,
      req.visitor.exp,
    ]);
    logAudit({
      type: "LOGOUT",
      actor: `Visitor (${req.visitor.fullName})`,
      role: "visitor",
      ipAddress: getClientIp(req),
      text: `Visitor "${req.visitor.username}" signed out; token revoked.`,
    });
    res.json({ message: "Signed out securely." });
  });

  // Returns ONLY this visitor's pre-registered appointments + public office queue counts
  app.get("/api/visitor/bookings", authenticateVisitorToken, (req, res) => {
    const links = queryAll(
      "SELECT * FROM visitor_booking_links WHERE visitor_account_id = ? ORDER BY created_at DESC",
      [req.visitor.id]
    );

const bookings = [];
    for (const link of links) {
      const exp = queryOne("SELECT * FROM expected_visits WHERE id = ?", [link.booking_id]);
      if (exp) {
        const expectedHash = computeBookingHash({
          id: exp.id,
          name: exp.name,
          org: exp.org,
          office: exp.office,
          host: exp.host,
          purpose: exp.purpose,
          scheduledTime: exp.scheduled_time,
          status: "scheduled",
        });
        bookings.push({
          id: exp.id,
          name: exp.name,
          org: exp.org,
          phone: maskPhone(link.phone),
          category: exp.category,
          idType: exp.id_type,
          idNumber: maskId(exp.id_number),
          office: exp.office,
          host: exp.host,
          visitDate: link.visit_date,
          scheduledTime: exp.scheduled_time,
          purpose: exp.purpose,
          escort: Boolean(exp.escort),
          status: "scheduled",
          integrityValid: expectedHash === link.integrity_hash,
          integrityHash: (link.integrity_hash || "").slice(0, 12),
        });
        continue;
      }

      // Appointment was checked in — fetch live On Campus / Completed status from visitors table
      let vis = link.visitor_id
        ? queryOne("SELECT * FROM visitors WHERE id = ?", [link.visitor_id])
        : null;

      // Fallback for visits checked in before this fix
      if (!vis) {
        vis = queryOne(
          "SELECT * FROM visitors WHERE LOWER(name) = LOWER(?) AND time_in >= ? ORDER BY time_in DESC LIMIT 1",
          [req.visitor.fullName, link.created_at]
        );
      }

      if (vis) {
        const expectedVisHash = computeVisitorIntegrityHash(vis);
        bookings.push({
          id: link.booking_id,
          tag: vis.tag,
          name: vis.name,
          org: vis.org,
          phone: maskPhone(vis.phone || link.phone),
          category: vis.category,
          idType: vis.id_type,
          idNumber: maskId(vis.id_number),
          office: vis.office,
          host: vis.host,
          visitDate: link.visit_date || String(vis.time_in || "").slice(0, 10),
          scheduledTime: new Date(vis.time_in).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          }),
          purpose: vis.purpose,
          escort: Boolean(vis.escort),
          status: vis.status, // "checked_in" (On Campus) | "checked_out" (Completed) | "denied"
          integrityValid: expectedVisHash === vis.integrity_hash,
          integrityHash: (vis.integrity_hash || "").slice(0, 12),
        });
      }
    }

    const counts = queryAll(
      "SELECT office, COUNT(*) AS cnt FROM visitors WHERE status = 'checked_in' AND is_archived = 0 GROUP BY office"
    );
    const map = Object.fromEntries(counts.map((c) => [c.office, c.cnt]));
    const offices = PUBLIC_OFFICES.map((o) => ({ ...o, activeCount: map[o.name] || 0 }));

    res.json({ bookings, offices });
  });

  // Creates an online pre-registration directly into expected_visits (Admin/Staff Scheduled Visits!)
  app.post("/api/visitor/bookings", authenticateVisitorToken, (req, res) => {
    const body = req.body || {};
    if (!body.privacyConsent) {
      return res.status(400).json({ error: "Data Privacy Act (RA 10173) consent is required." });
    }

    const name = sanitizeString(body.name, 100);
    const org = sanitizeString(body.org, 120);
    const phone = sanitizeString(body.phone, 25);
    const category = sanitizeString(body.category, 60) || "Parent / Guardian";
    const idType = sanitizeString(body.idType, 60) || "PhilSys National ID";
    const idNumber = sanitizeString(body.idNumber, 40);
    const office = sanitizeString(body.office, 120);
    const host = sanitizeString(body.host, 100);
    const visitDate = sanitizeString(body.visitDate, 10);
    const scheduledTime = sanitizeString(body.scheduledTime, 5) || "14:00";
    const purpose = sanitizeString(body.purpose, 200);
    const escort = body.escort ? 1 : 0;

    if (!name || name.length < 2 || !org || !idNumber || !office || !host || !purpose) {
      return res.status(400).json({ error: "Please complete all required appointment fields." });
    }

    const id = `EXP-${Date.now().toString().slice(-6)}`;
    const nowIso = new Date().toISOString();
    const timeDisplay = visitDate ? `${visitDate} ${scheduledTime}` : scheduledTime;

    execute(
      `INSERT INTO expected_visits (
        id, name, org, category, id_type, id_number, office, host, purpose, scheduled_time, escort, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, name, org, category, idType, idNumber, office, host, purpose, timeDisplay, escort, nowIso]
    );

    const integrityHash = computeBookingHash({
      id, name, org, office, host, purpose, scheduledTime: timeDisplay, status: "scheduled",
    });

    execute(
      `INSERT INTO visitor_booking_links (
        booking_id, visitor_account_id, visit_date, phone, integrity_hash, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, req.visitor.id, visitDate, phone, integrityHash, nowIso]
    );

    logAudit({
      type: "ONLINE_PRE_REG",
      actor: `Visitor (${req.visitor.fullName})`,
      role: "visitor",
      ipAddress: getClientIp(req),
      text: `Online appointment submitted (${id}): ${name} → ${office} (ETA ${timeDisplay}).`,
    });

    res.status(201).json({
      booking: {
        id, name, org, phone: maskPhone(phone), category, idType, idNumber: maskId(idNumber),
        office, host, visitDate, scheduledTime: timeDisplay, purpose, escort: Boolean(escort),
        status: "scheduled", integrityValid: true, integrityHash: integrityHash.slice(0, 12),
      },
    });
  });

  // Cancel ONLY this visitor's own appointment (IDOR protection)
  app.delete("/api/visitor/bookings/:id", authenticateVisitorToken, (req, res) => {
    const bookingId = sanitizeString(req.params.id, 40);
    const owned = queryOne(
      "SELECT * FROM visitor_booking_links WHERE booking_id = ? AND visitor_account_id = ?",
      [bookingId, req.visitor.id]
    );
    if (!owned) {
      return res.status(404).json({ error: "Appointment not found under your account." });
    }

    execute("DELETE FROM expected_visits WHERE id = ?", [bookingId]);
    execute("DELETE FROM visitor_booking_links WHERE booking_id = ?", [bookingId]);

    logAudit({
      type: "NOTE",
      actor: `Visitor (${req.visitor.fullName})`,
      role: "visitor",
      ipAddress: getClientIp(req),
      text: `Visitor cancelled pre-registered appointment ${bookingId}.`,
    });

    res.json({ cancelled: true });
  });
}
