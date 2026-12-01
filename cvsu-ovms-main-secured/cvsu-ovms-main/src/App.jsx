import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ArchiveRetention from "./components/ArchiveRetention";
import AuditLedger from "./components/AuditLedger";
import CheckInForm from "./components/CheckInForm";
import Header from "./components/Header";
import KpiStrip from "./components/KpiStrip";
import LoginScreen from "./components/LoginScreen";
import { DenyModalForm, EditVisitorModalForm, Modal, NoteModalForm, ScheduleModalForm } from "./components/Modal";
import OfficeRoster from "./components/OfficeRoster";
import PassInspector from "./components/PassInspector";
import RegistryTable from "./components/RegistryTable";
import ReportsPanel from "./components/ReportsPanel";
import ScheduledVisits from "./components/ScheduledVisits";
import StaffManagement from "./components/StaffManagement";
import { DESK_OFFICERS, STORAGE_KEY, formatTime, getInitialState, minsFromNow, suggestNextTag } from "./data/cvsuData";
import { api, checkApiHealth } from "./services/api";
import {
  IDLE_TIMEOUT_MS, LOCKOUT_MS, MAX_FAILED_ATTEMPTS, clearSession, computeIntegrityHashLocal,
  getOrSeedLocalStaff, hashPasswordLocal, loadSession, saveLocalStaff, saveSession, verifyPasswordLocal,
} from "./utils/localSecurity";
import { sanitizeInput, validateVisitorForm } from "./utils/validation";

const BASE_TABS = [
  { id: "registry", label: "Active & Daily Log", roles: ["admin", "receptionist"] },
  { id: "checkin", label: "Visitor Intake & Pass Issue", roles: ["admin", "receptionist"] },
  { id: "expected", label: "Scheduled Visits", roles: ["admin", "receptionist"] },
  { id: "reports", label: "Reports & Analytics", roles: ["admin"] },
  { id: "staff", label: "Staff Accounts", roles: ["admin"] },
  { id: "archive", label: "Archive & Retention", roles: ["admin"] },
  { id: "audit", label: "Shift Audit Ledger", roles: ["admin", "receptionist"] },
];

function hydrateInitialLocalState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        ...getInitialState(),
        ...parsed,
        archived: Array.isArray(parsed.archived) ? parsed.archived : [],
        retentionDays: parsed.retentionDays || 90,
      };
    }
  } catch {}
  return { ...getInitialState(), archived: [], retentionDays: 90 };
}

export default function App() {
  const [apiOnline, setApiOnline] = useState(false);
  const [session, setSession] = useState(() => loadSession());
  const [authError, setAuthError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [state, setState] = useState(hydrateInitialLocalState);
  const [staffList, setStaffList] = useState([]);
  const [deskOfficer, setDeskOfficer] = useState(DESK_OFFICERS[0]);
  const [activeTab, setActiveTab] = useState("registry");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [officeFilter, setOfficeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [auditFilter, setAuditFilter] = useState("all");
  const [preFillVisit, setPreFillVisit] = useState(null);
  const [modal, setModal] = useState(null);
  const [idleWarning, setIdleWarning] = useState(false);
  const [, setTick] = useState(0);

  const lastActivityRef = useRef(Date.now());
  const currentUser = session?.user || null;
  const isAdmin = currentUser?.role === "admin";
  const token = session?.token || null;

  useEffect(() => {
    let mounted = true;
    checkApiHealth().then((ok) => { if (mounted) setApiOnline(ok); });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!apiOnline) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
    }
  }, [state, apiOnline]);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  const syncFromApi = useCallback(async (authToken, userRole) => {
    if (!authToken) return;
    try {
      const data = await api.getState(authToken);
      setState((prev) => ({
        ...prev,
        nextTagNum: data.nextTagNum,
        retentionDays: data.retentionDays,
        visitors: data.visitors,
        expected: data.expected,
        audit: data.audit,
        selectedVisitorId: data.visitors.some((v) => v.id === prev.selectedVisitorId)
          ? prev.selectedVisitorId
          : data.visitors[0]?.id || null,
      }));

      if (userRole === "admin") {
        const [staffRes, archRes] = await Promise.all([api.getStaff(authToken), api.getArchive(authToken)]);
        setStaffList(staffRes.staff || []);
        setState((prev) => ({ ...prev, archived: archRes.archived || [], retentionDays: archRes.retentionDays || prev.retentionDays }));
      }
    } catch (err) {
      if (err.status === 401) {
        clearSession();
        setSession(null);
        setAuthError("Your session expired. Please sign in again.");
      }
    }
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    setDeskOfficer(currentUser.fullName);
    if (apiOnline && token && !session?.localOnly) {
      syncFromApi(token, currentUser.role);
    } else {
      getOrSeedLocalStaff().then((list) => setStaffList(list.map(({ passwordHash: _ph, ...rest }) => rest)));
    }
  }, [currentUser, apiOnline, token, session?.localOnly, syncFromApi]);

  const createAuditEntry = useCallback(
    (type, text, customActor = null) => ({
      time: new Date().toISOString(),
      type,
      actor: customActor || deskOfficer || currentUser?.fullName || "System",
      text,
    }),
    [deskOfficer, currentUser]
  );

  const handleLogout = useCallback(
    async (reasonText = null) => {
      if (apiOnline && token && !session?.localOnly) {
        try { await api.logout(token); } catch {}
      } else if (currentUser) {
        setState((prev) => ({
          ...prev,
          audit: [createAuditEntry("LOGOUT", reasonText || `User ${currentUser.username} signed out securely.`, currentUser.fullName), ...prev.audit],
        }));
      }
      clearSession();
      setSession(null);
      setIdleWarning(false);
      setActiveTab("registry");
      setModal(null);
      if (reasonText) setAuthError(reasonText);
    },
    [apiOnline, token, session?.localOnly, currentUser, createAuditEntry]
  );

  useEffect(() => {
    if (!currentUser) return;
    lastActivityRef.current = Date.now();
    const resetActivity = () => { lastActivityRef.current = Date.now(); setIdleWarning(false); };
    const events = ["mousedown", "keydown", "touchstart", "scroll"];
    events.forEach((ev) => window.addEventListener(ev, resetActivity, { passive: true }));

    const timer = setInterval(() => {
      const idleMs = Date.now() - lastActivityRef.current;
      if (idleMs >= IDLE_TIMEOUT_MS) {
        handleLogout("Session automatically signed out after 15 minutes of inactivity.");
      } else if (idleMs >= IDLE_TIMEOUT_MS - 60000) {
        setIdleWarning(true);
      }
    }, 5000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, resetActivity));
      clearInterval(timer);
    };
  }, [currentUser, handleLogout]);

  const handleLogin = async (username, password) => {
    setAuthError("");
    setIsLoggingIn(true);
    const online = await checkApiHealth();
    setApiOnline(online);

    try {
      if (online) {
        const res = await api.login(username, password);
        const newSession = { token: res.token, user: res.user, expiresAt: Date.now() + res.expiresIn * 1000, localOnly: false };
        saveSession(newSession);
        setSession(newSession);
        setActiveTab("registry");
        return;
      }

      const staff = await getOrSeedLocalStaff();
      const idx = staff.findIndex((u) => u.username === username.toLowerCase());
      if (idx === -1) {
        setState((prev) => ({
          ...prev,
          audit: [createAuditEntry("LOGIN_FAILED", `Failed login attempt for unrecognized username "${sanitizeInput(username, 40)}".`, sanitizeInput(username, 40)), ...prev.audit],
        }));
        setAuthError("Invalid username or password.");
        return;
      }

      const user = staff[idx];
      if (!user.isActive) {
        setAuthError("This account has been deactivated. Contact the System Administrator.");
        return;
      }
      if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
        const minsLeft = Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 60000);
        setAuthError(`Account temporarily locked due to failed logins. Try again in ${minsLeft} minute(s).`);
        return;
      }

      const valid = await verifyPasswordLocal(password, user.passwordHash);
      if (!valid) {
        const nextFails = (user.failedAttempts || 0) + 1;
        const lockedUntil = nextFails >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCKOUT_MS).toISOString() : null;
        staff[idx] = { ...user, failedAttempts: nextFails, lockedUntil };
        saveLocalStaff(staff);
        setState((prev) => ({
          ...prev,
          audit: [
            createAuditEntry(
              lockedUntil ? "ACCOUNT_LOCKED" : "LOGIN_FAILED",
              lockedUntil
                ? `Account "${user.username}" locked for 15 mins after ${MAX_FAILED_ATTEMPTS} failed attempts.`
                : `Invalid password entered for "${user.username}" (Attempt ${nextFails}/${MAX_FAILED_ATTEMPTS}).`,
              user.fullName
            ),
            ...prev.audit,
          ],
        }));
        setAuthError(
          lockedUntil
            ? `Account locked for 15 minutes after ${MAX_FAILED_ATTEMPTS} failed attempts.`
            : `Invalid username or password. (${MAX_FAILED_ATTEMPTS - nextFails} attempt(s) remaining)`
        );
        return;
      }

      const nowIso = new Date().toISOString();
      staff[idx] = { ...user, failedAttempts: 0, lockedUntil: null, lastLogin: nowIso };
      saveLocalStaff(staff);
      const { passwordHash: _ph, ...safeUser } = staff[idx];
      const newSession = { token: `local-session-${Date.now()}`, user: safeUser, expiresAt: Date.now() + 30 * 60 * 1000, localOnly: true };
      saveSession(newSession);
      setSession(newSession);
      setState((prev) => ({
        ...prev,
        audit: [createAuditEntry("LOGIN_SUCCESS", `Authenticated local session started for ${safeUser.username} (${safeUser.role.toUpperCase()}).`, safeUser.fullName), ...prev.audit],
      }));
      setActiveTab("registry");
    } catch (err) {
      setAuthError(err.message || "Authentication failed. Please try again.");
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async (visitorId) => {
    if (apiOnline && token && !session?.localOnly) {
      try { await api.checkoutVisitor(token, visitorId); await syncFromApi(token, currentUser.role); return; }
      catch (err) { alert(err.message); return; }
    }
    setState((prev) => {
      const target = prev.visitors.find((v) => v.id === visitorId);
      if (!target || target.status !== "checked_in") return prev;
      const idMsg = String(target.custody || "").startsWith("Held") ? " Held ID returned to visitor." : "";
      return {
        ...prev,
        visitors: prev.visitors.map((v) => v.id === visitorId ? { ...v, status: "checked_out", timeOut: new Date().toISOString() } : v),
        audit: [createAuditEntry("CHECK_OUT", `${target.tag} (${target.name}) signed out from ${target.office}.${idMsg}`), ...prev.audit],
      };
    });
  };

  const handleCheckIn = async (form, expectedId) => {
    if (apiOnline && token && !session?.localOnly) {
      try {
        const res = await api.checkInVisitor(token, form, expectedId);
        await syncFromApi(token, currentUser.role);
        setState((prev) => ({ ...prev, selectedVisitorId: res.visitor.id }));
        setPreFillVisit(null); setActiveTab("registry"); return;
      } catch (err) { alert(err.message); return; }
    }
    const durationMins = parseInt(form.duration, 10) || 60;
    const tagVal = sanitizeInput(form.tag, 20).toUpperCase() || suggestNextTag(state.nextTagNum);
    const newVisitor = {
      id: `VIS-${Date.now()}`, tag: tagVal, name: sanitizeInput(form.name, 100), org: sanitizeInput(form.org, 120),
      phone: sanitizeInput(form.phone, 25), category: form.category, idType: form.idType, idNumber: sanitizeInput(form.idNumber, 40),
      custody: form.custody, office: form.office, host: sanitizeInput(form.host, 100), purpose: sanitizeInput(form.purpose, 200),
      items: sanitizeInput(form.items, 150), plate: sanitizeInput(form.plate, 20).toUpperCase(), escort: Boolean(form.escort),
      timeIn: new Date().toISOString(), dueAt: minsFromNow(durationMins), timeOut: null, status: "checked_in", notes: [], integrityValid: true,
    };
    newVisitor.integrityHash = await computeIntegrityHashLocal(newVisitor);
    setState((prev) => ({
      ...prev, nextTagNum: prev.nextTagNum + 1, selectedVisitorId: newVisitor.id,
      visitors: [newVisitor, ...prev.visitors],
      expected: expectedId ? prev.expected.filter((x) => x.id !== expectedId) : prev.expected,
      audit: [createAuditEntry("CHECK_IN", `Issued ${newVisitor.tag} to ${newVisitor.name} → ${newVisitor.office} (${newVisitor.custody}).`), ...prev.audit],
    }));
    setPreFillVisit(null); setActiveTab("registry");
  };

  const handleConfirmDeny = async (form, reason) => {
    if (apiOnline && token && !session?.localOnly) {
      try {
        const res = await api.denyVisitor(token, form, reason);
        await syncFromApi(token, currentUser.role);
        setState((prev) => ({ ...prev, selectedVisitorId: res.visitor.id }));
        setModal(null); setPreFillVisit(null); setActiveTab("registry"); return;
      } catch (err) { alert(err.message); return; }
    }
    const now = new Date().toISOString();
    const name = sanitizeInput(form.name, 100) || "Unidentified Visitor";
    const cleanReason = sanitizeInput(reason, 200);
    const denied = {
      id: `VIS-${Date.now()}`, tag: "DENIED", name, org: sanitizeInput(form.org, 120) || "Unaffiliated",
      phone: sanitizeInput(form.phone, 25), category: form.category, idType: form.idType, idNumber: sanitizeInput(form.idNumber, 40) || "N/A",
      custody: "Not Issued", office: form.office, host: sanitizeInput(form.host, 100) || "N/A",
      purpose: sanitizeInput(form.purpose, 200) || "Entry Denied", items: sanitizeInput(form.items, 150),
      plate: sanitizeInput(form.plate, 20).toUpperCase(), escort: true, timeIn: now, dueAt: now, timeOut: now,
      status: "denied", notes: [`DENIED ENTRY: ${cleanReason}`], integrityValid: true,
    };
    setState((prev) => ({
      ...prev, selectedVisitorId: denied.id, visitors: [denied, ...prev.visitors],
      audit: [createAuditEntry("DENIED", `Campus entry denied for ${name}. Reason: ${cleanReason}`), ...prev.audit],
    }));
    setModal(null); setPreFillVisit(null); setActiveTab("registry");
  };

  const handleAddNote = async (visitor, noteText) => {
    const clean = sanitizeInput(noteText, 240);
    if (apiOnline && token && !session?.localOnly) {
      try { await api.addVisitorNote(token, visitor.id, clean); await syncFromApi(token, currentUser.role); setModal(null); return; }
      catch (err) { alert(err.message); return; }
    }
    const stamp = formatTime(new Date().toISOString());
    setState((prev) => ({
      ...prev,
      visitors: prev.visitors.map((v) => v.id === visitor.id ? { ...v, notes: [...v.notes, `${stamp} — ${clean}`] } : v),
      audit: [createAuditEntry("NOTE", `Remark added on ${visitor.tag} (${visitor.name}): "${clean}"`), ...prev.audit],
    }));
    setModal(null);
  };

  const handleEditVisitor = async (visitor, form) => {
    if (!isAdmin) return;
    const validationErrors = validateVisitorForm({ ...form, idNumber: visitor.idNumber, tag: visitor.tag });
    if (Object.keys(validationErrors).length > 0) { alert(Object.values(validationErrors)[0]); return; }
    if (apiOnline && token && !session?.localOnly) {
      try { await api.editVisitor(token, visitor.id, form); await syncFromApi(token, currentUser.role); setModal(null); return; }
      catch (err) { alert(err.message); return; }
    }
    const updated = {
      ...visitor, name: sanitizeInput(form.name, 100), org: sanitizeInput(form.org, 120),
      phone: form.phone ? sanitizeInput(form.phone, 25) : visitor.phone, office: form.office,
      host: sanitizeInput(form.host, 100), purpose: sanitizeInput(form.purpose, 200),
      items: sanitizeInput(form.items, 150), plate: sanitizeInput(form.plate, 20).toUpperCase(),
    };
    updated.integrityHash = await computeIntegrityHashLocal(updated);
    setState((prev) => ({
      ...prev,
      visitors: prev.visitors.map((v) => (v.id === visitor.id ? updated : v)),
      audit: [createAuditEntry("EDIT_RECORD", `Authorized Admin edit on ${visitor.tag} (${updated.name}). Reason: "${sanitizeInput(form.editReason, 200)}".`), ...prev.audit],
    }));
    setModal(null);
  };

  const handleRevealPii = async (visitor) => {
    if (!isAdmin) return null;
    if (apiOnline && token && !session?.localOnly) {
      try { const res = await api.revealPii(token, visitor.id); await syncFromApi(token, currentUser.role); return res; }
      catch (err) { alert(err.message); return null; }
    }
    setState((prev) => ({
      ...prev,
      audit: [createAuditEntry("PII_ACCESS", `Administrator viewed unmasked contact/ID details for ${visitor.tag} (${visitor.name}).`), ...prev.audit],
    }));
    return { phone: visitor.phone || "None", idNumber: visitor.idNumber };
  };

  const handleAddScheduled = async (form) => {
    if (apiOnline && token && !session?.localOnly) {
      try { await api.addExpected(token, form); await syncFromApi(token, currentUser.role); setModal(null); return; }
      catch (err) { alert(err.message); return; }
    }
    const item = {
      id: `EXP-${Date.now()}`, name: sanitizeInput(form.name, 100), org: sanitizeInput(form.org, 120),
      category: "Guest Lecturer / Partner", idType: "PRC / Gov Employee ID", idNumber: "",
      office: form.office, host: sanitizeInput(form.host, 100), purpose: sanitizeInput(form.purpose, 200),
      scheduledTime: form.scheduledTime, escort: false,
    };
    setState((prev) => ({
      ...prev, expected: [...prev.expected, item],
      audit: [createAuditEntry("NOTE", `Scheduled appointment: ${item.name} → ${item.office} at ${item.scheduledTime}.`), ...prev.audit],
    }));
    setModal(null);
  };

  const handleRemoveExpected = async (exp) => {
    if (apiOnline && token && !session?.localOnly) {
      try { await api.removeExpected(token, exp.id); await syncFromApi(token, currentUser.role); return; }
      catch (err) { alert(err.message); return; }
    }
    setState((prev) => ({
      ...prev, expected: prev.expected.filter((x) => x.id !== exp.id),
      audit: [createAuditEntry("NOTE", `Removed scheduled appointment for ${exp.name}.`), ...prev.audit],
    }));
  };

  const handleCreateStaff = async (form) => {
    if (!isAdmin) throw new Error("Administrator privileges required.");
    if (apiOnline && token && !session?.localOnly) { await api.createStaff(token, form); await syncFromApi(token, currentUser.role); return; }
    const list = await getOrSeedLocalStaff();
    const uname = sanitizeInput(form.username, 40).toLowerCase();
    if (list.some((u) => u.username === uname)) throw new Error("Username is already registered.");
    const passwordHash = await hashPasswordLocal(form.password);
    const created = {
      id: `USR-${Date.now()}`, username: uname, fullName: sanitizeInput(form.fullName, 100),
      deskPost: sanitizeInput(form.deskPost, 100) || "Main Desk",
      role: form.role === "admin" ? "admin" : "receptionist", passwordHash,
      isActive: true, failedAttempts: 0, lockedUntil: null, createdAt: new Date().toISOString(), lastLogin: null,
    };
    const next = [...list, created];
    saveLocalStaff(next);
    setStaffList(next.map(({ passwordHash: _ph, ...r }) => r));
    setState((prev) => ({
      ...prev,
      audit: [createAuditEntry("STAFF_MGMT", `Created ${created.role.toUpperCase()} account "${created.username}" (${created.fullName}).`), ...prev.audit],
    }));
  };

  const handleToggleStaffStatus = async (id) => {
    if (!isAdmin) return;
    if (apiOnline && token && !session?.localOnly) { await api.toggleStaffStatus(token, id); await syncFromApi(token, currentUser.role); return; }
    const list = await getOrSeedLocalStaff();
    const next = list.map((u) => (u.id === id ? { ...u, isActive: !u.isActive } : u));
    saveLocalStaff(next);
    setStaffList(next.map(({ passwordHash: _ph, ...r }) => r));
  };

  const handleUnlockStaff = async (id) => {
    if (!isAdmin) return;
    if (apiOnline && token && !session?.localOnly) { await api.unlockStaff(token, id); await syncFromApi(token, currentUser.role); return; }
    const list = await getOrSeedLocalStaff();
    const next = list.map((u) => (u.id === id ? { ...u, failedAttempts: 0, lockedUntil: null } : u));
    saveLocalStaff(next);
    setStaffList(next.map(({ passwordHash: _ph, ...r }) => r));
  };

  const handleResetStaffPassword = async (id, newPassword) => {
    if (!isAdmin) return;
    if (apiOnline && token && !session?.localOnly) { await api.resetStaffPassword(token, id, newPassword); await syncFromApi(token, currentUser.role); return; }
    const list = await getOrSeedLocalStaff();
    const newHash = await hashPasswordLocal(newPassword);
    const next = list.map((u) => (u.id === id ? { ...u, passwordHash: newHash, failedAttempts: 0, lockedUntil: null } : u));
    saveLocalStaff(next);
    setStaffList(next.map(({ passwordHash: _ph, ...r }) => r));
  };

  const handleUpdateRetention = async (days) => {
    if (!isAdmin) return;
    if (apiOnline && token && !session?.localOnly) { await api.updateRetention(token, days); await syncFromApi(token, currentUser.role); return; }
    setState((prev) => ({
      ...prev, retentionDays: days,
      audit: [createAuditEntry("ARCHIVE", `Updated visitor record retention policy to ${days} days.`), ...prev.audit],
    }));
  };

  const handleArchiveCompleted = async () => {
    if (!isAdmin) return;
    if (apiOnline && token && !session?.localOnly) { await api.runArchive(token); await syncFromApi(token, currentUser.role); return; }
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const toArchive = prev.visitors.filter((v) => v.status === "checked_out" || v.status === "denied");
      const remaining = prev.visitors.filter((v) => v.status !== "checked_out" && v.status !== "denied");
      const archivedItems = toArchive.map((v) => ({ ...v, isArchived: true, archivedAt: nowIso }));
      return {
        ...prev, visitors: remaining, archived: [...archivedItems, ...(prev.archived || [])],
        audit: [createAuditEntry("ARCHIVE", `Archived ${archivedItems.length} completed/denied visitor record(s).`), ...prev.audit],
      };
    });
  };

  const handleRestoreRecord = async (id) => {
    if (!isAdmin) return;
    if (apiOnline && token && !session?.localOnly) { await api.restoreArchive(token, id); await syncFromApi(token, currentUser.role); return; }
    setState((prev) => {
      const target = (prev.archived || []).find((v) => v.id === id);
      if (!target) return prev;
      return {
        ...prev, archived: prev.archived.filter((v) => v.id !== id),
        visitors: [{ ...target, isArchived: false, archivedAt: null }, ...prev.visitors],
        audit: [createAuditEntry("ARCHIVE", `Restored archived record ${target.tag} (${target.name}).`), ...prev.audit],
      };
    });
  };

  const handlePurgeExpired = async (force = false) => {
    if (!isAdmin) return;
    if (!window.confirm("Permanently purge archived records exceeding the retention window?")) return;
    if (apiOnline && token && !session?.localOnly) { await api.purgeArchive(token, force); await syncFromApi(token, currentUser.role); return; }
    const cutoff = Date.now() - (state.retentionDays || 90) * 86400000;
    setState((prev) => {
      const kept = (prev.archived || []).filter((v) => !force && new Date(v.archivedAt || Date.now()).getTime() > cutoff);
      const purgedCount = (prev.archived || []).length - kept.length;
      return {
        ...prev, archived: kept,
        audit: [createAuditEntry("ARCHIVE", `Purged ${purgedCount} archived record(s) under ${prev.retentionDays}-day retention policy.`), ...prev.audit],
      };
    });
  };

  const handleLogReportExport = async (period, count) => {
    if (apiOnline && token && !session?.localOnly) {
      try { await api.getReports(token, period, true); await syncFromApi(token, currentUser.role); return; } catch {}
    }
    setState((prev) => ({
      ...prev,
      audit: [createAuditEntry("REPORT_EXPORT", `Generated and exported ${period.toUpperCase()} visitor report (${count} records).`), ...prev.audit],
    }));
  };

  const handleExportMuster = () => {
    const active = state.visitors.filter((v) => v.status === "checked_in");
    const headers = ["Tag", "Name", "Affiliation", "Category", "Destination Office", "Host", "ID Custody", "Time In", "Expected Out"];
    const rows = active.map((v) => [
      v.tag, `"${v.name.replace(/"/g, '""')}"`, `"${v.org.replace(/"/g, '""')}"`, `"${v.category}"`,
      `"${v.office}"`, `"${v.host.replace(/"/g, '""')}"`, `"${v.custody}"`, formatTime(v.timeIn), formatTime(v.dueAt),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cvsu_campus_visitor_muster_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetDemo = async () => {
    if (!isAdmin) return;
    if (!window.confirm("Reset CvSU prototype records back to sample campus data?")) return;
    if (apiOnline && token && !session?.localOnly) {
      await api.resetDemo(token);
      await syncFromApi(token, currentUser.role);
      setPreFillVisit(null);
      return;
    }
    setState({ ...getInitialState(), archived: [], retentionDays: 90 });
    setPreFillVisit(null);
  };

  const visibleTabs = useMemo(
    () => BASE_TABS.filter((t) => !currentUser || t.roles.includes(currentUser.role)),
    [currentUser]
  );

  if (!currentUser) {
    return <LoginScreen apiOnline={apiOnline} onLogin={handleLogin} authError={authError} isSubmitting={isLoggingIn} />;
  }

  const selectedVisitor = state.visitors.find((v) => v.id === state.selectedVisitorId);
  const completedEligibleCount = state.visitors.filter((v) => v.status === "checked_out" || v.status === "denied").length;
  const visibleAudit = isAdmin ? state.audit : state.audit.filter((a) => ["CHECK_IN", "CHECK_OUT", "DENIED", "NOTE"].includes(a.type));

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        currentUser={currentUser}
        apiOnline={apiOnline && !session?.localOnly}
        deskOfficer={deskOfficer}
        onDeskOfficerChange={setDeskOfficer}
        onExportMuster={handleExportMuster}
        onResetDemo={handleResetDemo}
        onQuickCheckIn={() => setActiveTab("checkin")}
        onLogout={() => handleLogout()}
      />

      {idleWarning && (
        <div role="alert" className="bg-[#fdf2e3] border-b border-[#ead4a0] text-[#a85c0b] px-6 py-2 text-xs font-semibold flex justify-between items-center">
          <span>Session Security Notice: You will be signed out in under 1 minute due to inactivity.</span>
          <button type="button" onClick={() => { lastActivityRef.current = Date.now(); setIdleWarning(false); }} className="px-2.5 py-1 rounded bg-[#c6922c] text-[#142219] font-bold cursor-pointer">
            Stay Signed In
          </button>
        </div>
      )}

      <KpiStrip visitors={state.visitors} expectedCount={state.expected.length} />

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_370px] gap-4 px-6 py-4 pb-6 items-start">
        <section className="bg-white border border-[#e1ded4] rounded-[10px] shadow-sm overflow-hidden min-w-0">
          <nav role="tablist" className="flex bg-[#f0eee7] border-b border-[#e1ded4] px-2 gap-1 overflow-x-auto">
            {visibleTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-3 text-[13px] font-semibold border-b-[2.5px] whitespace-nowrap transition cursor-pointer ${
                    active ? "text-[#14452f] border-[#14452f]" : "text-[#5a665f] border-transparent hover:text-[#16221c]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="p-4 sm:p-5">
            {activeTab === "registry" && (
              <RegistryTable
                visitors={state.visitors}
                selectedVisitorId={state.selectedVisitorId}
                search={search}
                onSearchChange={setSearch}
                dateFilter={dateFilter}
                onDateFilterChange={setDateFilter}
                officeFilter={officeFilter}
                onOfficeFilterChange={setOfficeFilter}
                statusFilter={statusFilter}
                onStatusFilterChange={setStatusFilter}
                onSelectVisitor={(id) => setState((prev) => ({ ...prev, selectedVisitorId: id }))}
                onSignOut={handleSignOut}
              />
            )}
            {activeTab === "checkin" && (
              <CheckInForm
                suggestedTag={suggestNextTag(state.nextTagNum)}
                preFillVisit={preFillVisit}
                onClearPreFill={() => setPreFillVisit(null)}
                onCheckIn={handleCheckIn}
                onRequestDeny={(form, defaultReason) => setModal({ type: "deny", payload: { form, defaultReason } })}
              />
            )}
            {activeTab === "expected" && (
              <ScheduledVisits
                expected={state.expected}
                onOpenScheduleModal={() => setModal({ type: "schedule" })}
                onCheckInExpected={(exp) => { setPreFillVisit(exp); setActiveTab("checkin"); }}
                onRemoveExpected={handleRemoveExpected}
              />
            )}
            {activeTab === "reports" && isAdmin && (
              <ReportsPanel visitors={[...state.visitors, ...(state.archived || [])]} onLogReportExport={handleLogReportExport} />
            )}
            {activeTab === "staff" && isAdmin && (
              <StaffManagement
                staffList={staffList}
                currentUserId={currentUser.id}
                onCreateStaff={handleCreateStaff}
                onToggleStatus={handleToggleStaffStatus}
                onUnlockStaff={handleUnlockStaff}
                onResetPassword={handleResetStaffPassword}
              />
            )}
            {activeTab === "archive" && isAdmin && (
              <ArchiveRetention
                archivedVisitors={state.archived || []}
                completedEligibleCount={completedEligibleCount}
                retentionDays={state.retentionDays || 90}
                onUpdateRetention={handleUpdateRetention}
                onArchiveCompleted={handleArchiveCompleted}
                onRestoreRecord={handleRestoreRecord}
                onPurgeExpired={handlePurgeExpired}
              />
            )}
            {activeTab === "audit" && (
              <AuditLedger audit={visibleAudit} filter={auditFilter} onFilterChange={setAuditFilter} isAdmin={isAdmin} />
            )}
          </div>
        </section>

        <aside className="flex flex-col gap-4">
          <PassInspector
            visitor={selectedVisitor}
            isAdmin={isAdmin}
            onOpenNoteModal={(v) => setModal({ type: "note", payload: v })}
            onOpenEditModal={(v) => setModal({ type: "edit", payload: v })}
            onRevealPii={handleRevealPii}
            onSignOut={handleSignOut}
          />
          <OfficeRoster visitors={state.visitors} />
        </aside>
      </main>

      <Modal
        isOpen={Boolean(modal)}
        title={
          modal?.type === "note" ? `Add Desk Remark — ${modal.payload.name}`
            : modal?.type === "edit" ? `Edit Visitor Record — ${modal.payload.tag}`
            : modal?.type === "schedule" ? "Schedule CvSU Campus Visit"
            : modal?.type === "deny" ? "Deny Campus Entry" : ""
        }
        onClose={() => setModal(null)}
      >
        {modal?.type === "note" && <NoteModalForm onCancel={() => setModal(null)} onSubmit={(text) => handleAddNote(modal.payload, text)} />}
        {modal?.type === "edit" && isAdmin && <EditVisitorModalForm visitor={modal.payload} onCancel={() => setModal(null)} onSubmit={(form) => handleEditVisitor(modal.payload, form)} />}
        {modal?.type === "schedule" && <ScheduleModalForm onCancel={() => setModal(null)} onSubmit={handleAddScheduled} />}
        {modal?.type === "deny" && (
          <DenyModalForm
            visitorName={modal.payload.form.name.trim() || "Unidentified Visitor"}
            defaultReason={modal.payload.defaultReason}
            onCancel={() => setModal(null)}
            onSubmit={(reason) => handleConfirmDeny(modal.payload.form, reason)}
          />
        )}
      </Modal>
    </div>
  );
}
