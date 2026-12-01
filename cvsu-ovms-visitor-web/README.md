# CvSU OVMS — Responsive Visitor Pre-Registration Website

**Cavite State University — Main Campus (Indang, Cavite)**
College of Engineering and Information Technology | Information Assurance & Security Final Project

Mirrors the exact clean design of the Admin/Staff Dashboard (`cvsu-ovms-main`), optimized for both **Desktop** and **Mobile Inspect** viewports (360px+), with full Visitor Authentication, Password Hashing, RBAC Isolation, and direct live sync to the Admin/Staff **Scheduled Visits** tab.

## Default Demo Visitor Account
- **Username:** `visitor.santos`
- **Password:** `CvSU@Visitor2026!`
*(You can also register brand-new visitor accounts via the "Create Account" tab with strong password enforcement.)*

## How to Run (Standalone or Connected to Admin SQLite API)
```bash
npm install
npm run dev
```
- **Visitor Website URL:** `http://localhost:5174` (runs side-by-side with Admin Dashboard on `http://localhost:5173`)
- Press **F12 → Toggle Device Toolbar (Mobile Inspect)** to verify the responsive mobile layout.

## Optional 2-Line Integration with `cvsu-ovms-main` SQLite Server (Live Sync)
To make every Visitor Login, Account Registration, and Online Pre-Registration sync directly into the Admin/Staff SQLite database (`cvsu_ovms.db`), **Scheduled Visits** tab, and **Shift Audit Ledger**:
1. Copy `admin-backend-addon/visitorRoutes.js` into `cvsu-ovms-main/server/visitorRoutes.js`.
2. Open `cvsu-ovms-main/server/index.js` and add:
   - At the top with imports:
     `import { registerVisitorRoutes } from "./visitorRoutes.js";`
   - Right above `initDatabase()`:
     `registerVisitorRoutes(app);`
3. Restart `npm run dev:all` inside `cvsu-ovms-main`. The Visitor Website header badge will automatically turn into **`SECURE SQLITE API CONNECTED`**.
