# CvSU Office Visitor Management System (OVMS) — Web Admin & Security API

**Cavite State University — Main Campus (Indang, Cavite)**
College of Engineering and Information Technology | Information Assurance & Security Final Project

## Integrated Security Controls (9/9 IAS Requirements)
1. Authentication — Secure login gate, generic credential errors, 5-attempt brute-force lockout (15 min).
2. Role-Based Access Control (RBAC) — Enforced `admin` vs `receptionist` roles on Express API & React UI.
3. Password Hashing — `bcryptjs` (12 salt rounds) on SQLite API + Web Crypto `PBKDF2-SHA256` local fallback.
4. Data Privacy — Masked mobile numbers (`0917-•••-8190`) & IDs (`••••8834`), audit-logged Admin PII reveal, RA 10173 notice.
5. SQL Injection Prevention — 100% parameterized SQLite prepared statements (`sql.js`).
6. Input Validation — Strict client & server regex validation and HTML/control-char sanitization.
7. Activity Logs — Chronological immutable audit trail of logins, lockouts, check-ins, check-outs, edits, staff management, reports & archiving.
8. Data Integrity — SHA-256 record hashes for tamper detection + authorized-Admin-only edits with required justification.
9. Session Security — Signed HS256 JWT (30-min expiry), server-side token revocation on logout, Helmet headers, rate limiting, and 15-min idle timeout.

## Default Accounts
- Administrator: `admin` / `CvSU@Admin2026!`
- Office Staff / Receptionist: `staff.mendoza` / `CvSU@Staff2026!`
- Office Staff / Receptionist: `staff.villanueva` / `CvSU@Staff2026!`
- Office Staff / Receptionist: `staff.delacruz` / `CvSU@Staff2026!`

## How to Run
```bash
npm install
npm run dev:all
```
- Web Admin Dashboard: `http://localhost:5173`
- Secure SQLite API: `http://localhost:4000/api/health`
