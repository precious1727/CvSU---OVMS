import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import initSqlJs from "sql.js";
import { computeVisitorIntegrityHash, hashPassword } from "./utils/security.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.join(__dirname, "data", "cvsu_ovms.db");

let db = null;

function saveDatabase() {
  if (!db) return;
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, buffer);
}

export function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    return rows;
  } finally {
    stmt.free();
  }
}

export function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export function execute(sql, params = [], { persist = true } = {}) {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    stmt.step();
  } finally {
    stmt.free();
  }
  if (persist) saveDatabase();
}

export function getSetting(key, fallback = null) {
  const row = queryOne("SELECT value FROM system_settings WHERE key = ?", [key]);
  return row ? row.value : fallback;
}

export function setSetting(key, value) {
  execute(
    "INSERT INTO system_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [key, String(value)]
  );
}

export function logAudit({ type, actor, role = "system", ipAddress = "127.0.0.1", text }) {
  execute(
    "INSERT INTO audit_logs (time, type, actor, role, ip_address, text) VALUES (?, ?, ?, ?, ?, ?)",
    [new Date().toISOString(), type, actor, role, ipAddress, text]
  );
}

const minsAgo = (m) => new Date(Date.now() - m * 60000).toISOString();
const minsFromNow = (m) => new Date(Date.now() + m * 60000).toISOString();

function seedDatabase() {
  const userCount = queryOne("SELECT COUNT(*) AS cnt FROM users")?.cnt || 0;
  if (userCount === 0) {
    const defaultUsers = [
      {
        id: "USR-ADMIN-01",
        username: "admin",
        full_name: "Dr. Evelyn M. Santos — System Administrator",
        role: "admin",
        desk_post: "Office of the Campus Security & MIS",
        password_hash: hashPassword("CvSU@Admin2026!"),
      },
      {
        id: "USR-STAFF-01",
        username: "staff.mendoza",
        full_name: "Ms. A. Mendoza — Admin Lobby Desk",
        role: "receptionist",
        desk_post: "Admin Lobby Desk",
        password_hash: hashPassword("CvSU@Staff2026!"),
      },
      {
        id: "USR-STAFF-02",
        username: "staff.villanueva",
        full_name: "SG R. Villanueva — Main Gate Post 1",
        role: "receptionist",
        desk_post: "Main Gate Post 1",
        password_hash: hashPassword("CvSU@Staff2026!"),
      },
      {
        id: "USR-STAFF-03",
        username: "staff.delacruz",
        full_name: "Mr. J. Dela Cruz — Registrar Front Desk",
        role: "receptionist",
        desk_post: "Registrar Front Desk",
        password_hash: hashPassword("CvSU@Staff2026!"),
      },
    ];

    for (const u of defaultUsers) {
      execute(
        `INSERT INTO users (id, username, full_name, role, desk_post, password_hash, is_active, failed_attempts, locked_until, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, 0, NULL, ?)`,
        [u.id, u.username, u.full_name, u.role, u.desk_post, u.password_hash, new Date().toISOString()],
        { persist: false }
      );
    }
  }

  const visCount = queryOne("SELECT COUNT(*) AS cnt FROM visitors")?.cnt || 0;
  if (visCount === 0) {
    const initialVisitors = [
      {
        id: "VIS-101",
        tag: "TAG-042",
        name: "Clarissa D. Evangelista",
        org: "Parent of BSCS-3B Student",
        phone: "0917-442-8190",
        category: "Parent / Guardian",
        idType: "PhilSys National ID",
        idNumber: "PHL-8834",
        custody: "Held at Desk (Tag Issued)",
        office: "Office of Student Affairs & Services (OSAS)",
        host: "Dr. R. Pangilinan",
        purpose: "Scholarship Renewal & Good Moral Certificate Inquiry",
        items: "Handbag, Folder",
        plate: "",
        escort: 0,
        timeIn: minsAgo(25),
        dueAt: minsFromNow(35),
        timeOut: null,
        status: "checked_in",
        notes: ["Valid PhilSys ID secured in Gatehouse Slot #42."],
      },
      {
        id: "VIS-102",
        tag: "TAG-043",
        name: "Engr. Mateo Soriano",
        org: "AACCUP Accreditation Team",
        phone: "0918-902-1124",
        category: "Official / CHED / Accreditor",
        idType: "PRC / Gov Employee ID",
        idNumber: "PRC-3319",
        custody: "Verified & Returned",
        office: "CEIT — Dean's Office",
        host: "Engr. M. Hernandez",
        purpose: "Engineering Laboratory Facilities Inspection",
        items: "Laptop, Evaluation Binder",
        plate: "NAV-5520",
        escort: 1,
        timeIn: minsAgo(48),
        dueAt: minsFromNow(72),
        timeOut: null,
        status: "checked_in",
        notes: ["Escorted by CEIT Faculty Representative."],
      },
      {
        id: "VIS-103",
        tag: "TAG-044",
        name: "Jerome P. Macapagal",
        org: "Office Supply Courier",
        phone: "0926-771-0933",
        category: "Vendor / Delivery",
        idType: "Driver's License",
        idNumber: "LTO-6102",
        custody: "Held at Desk (Tag Issued)",
        office: "Office of the University Registrar",
        host: "Ms. L. Bautista (Registrar II)",
        purpose: "Delivery of 10 Boxes Official Security Paper",
        items: "10 Sealed Cartons (Delivery Receipt #884)",
        plate: "CBE-9012",
        escort: 0,
        timeIn: minsAgo(75),
        dueAt: minsAgo(15),
        timeOut: null,
        status: "checked_in",
        notes: ["Delivery vehicle parked at Admin Loading Bay."],
      },
      {
        id: "VIS-104",
        tag: "TAG-041",
        name: "Nathaniel R. Aquino",
        org: "CvSU Batch 2019 Alumnus",
        phone: "0915-204-8821",
        category: "Alumni",
        idType: "UMID / SSS / GSIS",
        idNumber: "UMD-4490",
        custody: "Verified & Returned",
        office: "Office of the University Registrar",
        host: "Window 3 — Records",
        purpose: "Claiming Authenticated Diploma & CAV",
        items: "Document Envelope",
        plate: "",
        escort: 0,
        timeIn: minsAgo(135),
        dueAt: minsAgo(75),
        timeOut: minsAgo(82),
        status: "checked_out",
        notes: ["Tag returned and ID claimed."],
      },
      {
        id: "VIS-105",
        tag: "TAG-045",
        name: "Katrina Mae Tolentino",
        org: "SHS Graduate — Tanza NHS",
        phone: "0995-318-4402",
        category: "Prospective Student",
        idType: "School / Company ID",
        idNumber: "TNHS-204",
        custody: "Held at Desk (Tag Issued)",
        office: "Office of Admission & Testing",
        host: "Mr. P. Villanueva",
        purpose: "CvSU College Entrance Exam Schedule Verification",
        items: "Backpack",
        plate: "",
        escort: 0,
        timeIn: minsAgo(12),
        dueAt: minsFromNow(48),
        timeOut: null,
        status: "checked_in",
        notes: [],
      },
    ];

    for (const v of initialVisitors) {
      const hash = computeVisitorIntegrityHash(v);
      execute(
        `INSERT INTO visitors (
          id, tag, name, org, phone, category, id_type, id_number, custody,
          office, host, purpose, items, plate, escort, time_in, due_at, time_out,
          status, notes_json, is_archived, archived_at, integrity_hash, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)`,
        [
          v.id, v.tag, v.name, v.org, v.phone, v.category, v.idType, v.idNumber,
          v.custody, v.office, v.host, v.purpose, v.items, v.plate, v.escort,
          v.timeIn, v.dueAt, v.timeOut, v.status, JSON.stringify(v.notes),
          hash, "Ms. A. Mendoza — Admin Lobby Desk",
        ],
        { persist: false }
      );
    }

    const initialExpected = [
      {
        id: "EXP-201",
        name: "Atty. Gabriel Cuenca",
        org: "CHED Region IV-A Legal",
        category: "Official / CHED / Accreditor",
        idType: "PRC / Gov Employee ID",
        idNumber: "CHD-710",
        office: "Office of the University President",
        host: "Exec. Sec. T. Alcaraz",
        purpose: "Regional MOA Signing & Institutional Review",
        scheduledTime: "14:00",
        escort: 1,
      },
      {
        id: "EXP-202",
        name: "Rowena Villanueva",
        org: "Parent of Incoming Freshman",
        category: "Parent / Guardian",
        idType: "PhilSys National ID",
        idNumber: "",
        office: "Cashier & Accounting Office",
        host: "Mrs. C. Magno",
        purpose: "Tuition & Miscellaneous Fee Assessment",
        scheduledTime: "14:45",
        escort: 0,
      },
      {
        id: "EXP-203",
        name: "Marco Polo Reyes",
        org: "Converge Fiber Enterprise",
        category: "Vendor / Delivery",
        idType: "School / Company ID",
        idNumber: "CNV-992",
        office: "CEIT — Dean's Office",
        host: "Engr. M. Hernandez",
        purpose: "Campus Fiber Node Bandwidth Testing",
        scheduledTime: "15:30",
        escort: 1,
      },
    ];

    for (const e of initialExpected) {
      execute(
        `INSERT INTO expected_visits (
          id, name, org, category, id_type, id_number, office, host, purpose, scheduled_time, escort, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          e.id, e.name, e.org, e.category, e.idType, e.idNumber,
          e.office, e.host, e.purpose, e.scheduledTime, e.escort, new Date().toISOString(),
        ],
        { persist: false }
      );
    }

    const initialAudit = [
      {
        time: minsAgo(82),
        type: "CHECK_OUT",
        actor: "Ms. A. Mendoza — Admin Lobby Desk",
        role: "receptionist",
        text: "TAG-041 (Nathaniel R. Aquino) returned; UMID ID reclaimed.",
      },
      {
        time: minsAgo(75),
        type: "CHECK_IN",
        actor: "SG R. Villanueva — Main Gate Post 1",
        role: "receptionist",
        text: "Issued TAG-044 to Jerome P. Macapagal (Registrar Delivery).",
      },
      {
        time: minsAgo(48),
        type: "CHECK_IN",
        actor: "Ms. A. Mendoza — Admin Lobby Desk",
        role: "receptionist",
        text: "Issued TAG-043 to Engr. Mateo Soriano (CEIT Accreditation).",
      },
      {
        time: minsAgo(25),
        type: "CHECK_IN",
        actor: "Ms. A. Mendoza — Admin Lobby Desk",
        role: "receptionist",
        text: "Issued TAG-042 to Clarissa D. Evangelista (OSAS — PhilSys ID held).",
      },
      {
        time: minsAgo(12),
        type: "CHECK_IN",
        actor: "SG R. Villanueva — Main Gate Post 1",
        role: "receptionist",
        text: "Issued TAG-045 to Katrina Mae Tolentino (Office of Admission).",
      },
    ];

    for (const a of initialAudit) {
      execute(
        "INSERT INTO audit_logs (time, type, actor, role, ip_address, text) VALUES (?, ?, ?, ?, ?, ?)",
        [a.time, a.type, a.actor, a.role, "127.0.0.1", a.text],
        { persist: false }
      );
    }

    execute("INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)", ["nextTagNum", "47"], { persist: false });
    execute("INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)", ["retentionDays", "90"], { persist: false });
  }

  saveDatabase();
}

export async function initDatabase() {
  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'receptionist')),
      desk_post TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT DEFAULT NULL,
      created_at TEXT NOT NULL,
      last_login TEXT DEFAULT NULL
    );

    CREATE TABLE IF NOT EXISTS visitors (
      id TEXT PRIMARY KEY,
      tag TEXT NOT NULL,
      name TEXT NOT NULL,
      org TEXT NOT NULL,
      phone TEXT DEFAULT '',
      category TEXT NOT NULL,
      id_type TEXT NOT NULL,
      id_number TEXT NOT NULL,
      custody TEXT NOT NULL,
      office TEXT NOT NULL,
      host TEXT NOT NULL,
      purpose TEXT NOT NULL,
      items TEXT DEFAULT '',
      plate TEXT DEFAULT '',
      escort INTEGER NOT NULL DEFAULT 0,
      time_in TEXT NOT NULL,
      due_at TEXT NOT NULL,
      time_out TEXT DEFAULT NULL,
      status TEXT NOT NULL,
      notes_json TEXT NOT NULL DEFAULT '[]',
      is_archived INTEGER NOT NULL DEFAULT 0,
      archived_at TEXT DEFAULT NULL,
      integrity_hash TEXT NOT NULL,
      created_by TEXT DEFAULT '',
      updated_at TEXT DEFAULT NULL,
      updated_by TEXT DEFAULT NULL
    );

    CREATE TABLE IF NOT EXISTS expected_visits (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      org TEXT NOT NULL,
      category TEXT NOT NULL,
      id_type TEXT DEFAULT 'PhilSys National ID',
      id_number TEXT DEFAULT '',
      office TEXT NOT NULL,
      host TEXT NOT NULL,
      purpose TEXT NOT NULL,
      scheduled_time TEXT NOT NULL,
      escort INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      time TEXT NOT NULL,
      type TEXT NOT NULL,
      actor TEXT NOT NULL,
      role TEXT DEFAULT 'system',
      ip_address TEXT DEFAULT '',
      text TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS revoked_tokens (
      jti TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL
    );
  `);

  seedDatabase();
  return db;
}

export function resetDemoData() {
  db.run("DELETE FROM visitors; DELETE FROM expected_visits; DELETE FROM audit_logs;");
  seedDatabase();
}
