import { useCallback, useEffect, useRef, useState } from "react";
import AppointmentPassInspector from "./components/AppointmentPassInspector";
import BookVisitForm from "./components/BookVisitForm";
import CampusGuidelines from "./components/CampusGuidelines";
import Header from "./components/Header";
import KpiStrip from "./components/KpiStrip";
import LoginScreen from "./components/LoginScreen";
import MyBookings from "./components/MyBookings";
import OfficeRoster from "./components/OfficeRoster";
import {
  CVSU_OFFICES,
  VISITOR_BOOKINGS_STORAGE_KEY,
  getInitialDemoBookings,
} from "./data/cvsuData";
import { checkVisitorApiHealth, visitorApi } from "./services/visitorApi";
import {
  IDLE_TIMEOUT_MS,
  LOCKOUT_MS,
  MAX_FAILED_ATTEMPTS,
  clearSession,
  computeBookingIntegrityHash,
  getOrSeedVisitorAccounts,
  hashPasswordLocal,
  loadSession,
  saveSession,
  saveVisitorAccounts,
  verifyPasswordLocal,
} from "./utils/localSecurity";
import { sanitizeInput } from "./utils/validation";

const TABS = [
  { id: "bookings", label: "My Pre-Registered Appointments" },
  { id: "book", label: "Book a Visit" },
  { id: "offices", label: "Campus Offices & Guidelines" },
];

function loadLocalBookings() {
  try {
    const raw = localStorage.getItem(VISITOR_BOOKINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return getInitialDemoBookings();
}

export default function App() {
  const [apiOnline, setApiOnline] = useState(false);
  const [session, setSession] = useState(() => loadSession());
  const [authError, setAuthError] = useState("");
  const [authSuccess, setAuthSuccess] = useState("");
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);
  const [isBookingSubmitting, setIsBookingSubmitting] = useState(false);

  const [allLocalBookings, setAllLocalBookings] = useState(loadLocalBookings);
  const [apiBookings, setApiBookings] = useState([]);
  const [offices, setOffices] = useState(CVSU_OFFICES);
  const [activeTab, setActiveTab] = useState("bookings");
  const [selectedBookingId, setSelectedBookingId] = useState(null);
  const [mobileModalBooking, setMobileModalBooking] = useState(null);
  const [preSelectedOffice, setPreSelectedOffice] = useState(null);
  const [idleWarning, setIdleWarning] = useState(false);

  const lastActivityRef = useRef(Date.now());
  const currentUser = session?.user || null;
  const token = session?.token || null;
  const usingApi = apiOnline && Boolean(token) && !session?.localOnly;

  // Detect SQLite Visitor API on mount
  useEffect(() => {
    let mounted = true;
    checkVisitorApiHealth().then((ok) => {
      if (mounted) setApiOnline(ok);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Persist local mode bookings
  useEffect(() => {
    if (!usingApi) {
      try {
        localStorage.setItem(VISITOR_BOOKINGS_STORAGE_KEY, JSON.stringify(allLocalBookings));
      } catch {}
    }
  }, [allLocalBookings, usingApi]);

  const syncFromApi = useCallback(async (authToken) => {
    if (!authToken) return;
    try {
      const res = await visitorApi.getDashboard(authToken);
      const list = res.bookings || [];
      setApiBookings(list);
      if (Array.isArray(res.offices) && res.offices.length > 0) {
        setOffices(res.offices);
      }
      setSelectedBookingId((prev) =>
        list.some((b) => b.id === prev) ? prev : list[0]?.id || null
      );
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
    if (usingApi) {
      syncFromApi(token);
      const poll = setInterval(() => syncFromApi(token), 5000);
      return () => clearInterval(poll);
    } else {
      const mine = allLocalBookings.filter(
        (b) => b.visitorUsername === currentUser.username
      );
      setSelectedBookingId((prev) =>
        mine.some((b) => b.id === prev) ? prev : mine[0]?.id || null
      );
    }
  }, [currentUser, usingApi, token, syncFromApi, allLocalBookings]);

  const handleLogout = useCallback(
    async (reasonText = null) => {
      if (usingApi) {
        try {
          await visitorApi.logout(token);
        } catch {}
      }
      clearSession();
      setSession(null);
      setIdleWarning(false);
      setMobileModalBooking(null);
      setActiveTab("bookings");
      if (reasonText) setAuthError(reasonText);
    },
    [usingApi, token]
  );

  // Session Security: 15-minute idle auto-logout
  useEffect(() => {
    if (!currentUser) return;
    lastActivityRef.current = Date.now();
    const resetActivity = () => {
      lastActivityRef.current = Date.now();
      setIdleWarning(false);
    };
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

  // Visitor Login (SQLite bcrypt-12 API or Local PBKDF2-SHA256 fallback)
  const handleLogin = async (username, password) => {
    setAuthError("");
    setAuthSuccess("");
    setIsAuthSubmitting(true);

    const online = await checkVisitorApiHealth();
    setApiOnline(online);

    try {
      if (online) {
        const res = await visitorApi.login(username, password);
        const newSession = {
          token: res.token,
          user: res.user,
          expiresAt: Date.now() + res.expiresIn * 1000,
          localOnly: false,
        };
        saveSession(newSession);
        setSession(newSession);
        setActiveTab("bookings");
        return;
      }

      // Local Secure Mode (PBKDF2-SHA256 + 5-attempt lockout)
      const accounts = await getOrSeedVisitorAccounts();
      const idx = accounts.findIndex((u) => u.username === username.toLowerCase());
      if (idx === -1) {
        setAuthError("Invalid username or password.");
        return;
      }

      const acc = accounts[idx];
      if (!acc.isActive) {
        setAuthError("This visitor account is currently inactive.");
        return;
      }
      if (acc.lockedUntil && new Date(acc.lockedUntil).getTime() > Date.now()) {
        const minsLeft = Math.ceil(
          (new Date(acc.lockedUntil).getTime() - Date.now()) / 60000
        );
        setAuthError(
          `Account temporarily locked due to repeated failed logins. Try again in ${minsLeft} minute(s).`
        );
        return;
      }

      const valid = await verifyPasswordLocal(password, acc.passwordHash);
      if (!valid) {
        const nextFails = (acc.failedAttempts || 0) + 1;
        const lockedUntil =
          nextFails >= MAX_FAILED_ATTEMPTS
            ? new Date(Date.now() + LOCKOUT_MS).toISOString()
            : null;
        accounts[idx] = { ...acc, failedAttempts: nextFails, lockedUntil };
        saveVisitorAccounts(accounts);
        setAuthError(
          lockedUntil
            ? `Account locked for 15 minutes after ${MAX_FAILED_ATTEMPTS} failed attempts.`
            : `Invalid username or password. (${MAX_FAILED_ATTEMPTS - nextFails} attempt(s) remaining)`
        );
        return;
      }

      accounts[idx] = {
        ...acc,
        failedAttempts: 0,
        lockedUntil: null,
        lastLogin: new Date().toISOString(),
      };
      saveVisitorAccounts(accounts);

      const { passwordHash: _ph, ...safeUser } = accounts[idx];
      const newSession = {
        token: `visitor-local-${Date.now()}`,
        user: safeUser,
        expiresAt: Date.now() + 30 * 60 * 1000,
        localOnly: true,
      };
      saveSession(newSession);
      setSession(newSession);
      setActiveTab("bookings");
    } catch (err) {
      setAuthError(err.message || "Authentication failed. Please try again.");
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  // Visitor Registration (Hashed Password Storage)
  const handleRegister = async (regForm) => {
    setAuthError("");
    setAuthSuccess("");
    setIsAuthSubmitting(true);

    const online = await checkVisitorApiHealth();
    setApiOnline(online);

    try {
      if (online) {
        const res = await visitorApi.register({
          username: sanitizeInput(regForm.username, 40).toLowerCase(),
          fullName: sanitizeInput(regForm.fullName, 100),
          org: sanitizeInput(regForm.org, 120),
          phone: sanitizeInput(regForm.phone, 25),
          password: regForm.password,
          privacyConsent: Boolean(regForm.privacyConsent),
        });
        const newSession = {
          token: res.token,
          user: res.user,
          expiresAt: Date.now() + res.expiresIn * 1000,
          localOnly: false,
        };
        saveSession(newSession);
        setSession(newSession);
        setActiveTab("book");
        return;
      }

      const accounts = await getOrSeedVisitorAccounts();
      const uname = sanitizeInput(regForm.username, 40).toLowerCase();
      if (accounts.some((u) => u.username === uname)) {
        setAuthError("This username is already taken. Choose a different username.");
        return;
      }

      const passwordHash = await hashPasswordLocal(regForm.password);
      const created = {
        id: `VIS-ACC-${Date.now()}`,
        username: uname,
        fullName: sanitizeInput(regForm.fullName, 100),
        org: sanitizeInput(regForm.org, 120),
        phone: sanitizeInput(regForm.phone, 25),
        role: "visitor",
        passwordHash,
        isActive: true,
        failedAttempts: 0,
        lockedUntil: null,
        createdAt: new Date().toISOString(),
        lastLogin: new Date().toISOString(),
      };
      saveVisitorAccounts([...accounts, created]);

      const { passwordHash: _ph, ...safeUser } = created;
      const newSession = {
        token: `visitor-local-${Date.now()}`,
        user: safeUser,
        expiresAt: Date.now() + 30 * 60 * 1000,
        localOnly: true,
      };
      saveSession(newSession);
      setSession(newSession);
      setAuthSuccess("Account created securely with hashed password.");
      setActiveTab("book");
    } catch (err) {
      setAuthError(err.message || "Registration failed. Please try again.");
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  // Submit Online Pre-Registration Booking
  const handleSubmitBooking = async (form) => {
    setIsBookingSubmitting(true);
    try {
      const payload = {
        name: sanitizeInput(form.name, 100),
        org: sanitizeInput(form.org, 120),
        phone: sanitizeInput(form.phone, 25),
        category: form.category,
        idType: form.idType,
        idNumber: sanitizeInput(form.idNumber, 40),
        office: form.office,
        host: sanitizeInput(form.host, 100),
        visitDate: sanitizeInput(form.visitDate, 10),
        scheduledTime: sanitizeInput(form.scheduledTime, 5),
        purpose: sanitizeInput(form.purpose, 200),
        escort: Boolean(form.escort),
        privacyConsent: Boolean(form.privacyConsent),
      };

      if (usingApi) {
        const res = await visitorApi.createBooking(token, payload);
        await syncFromApi(token);
        if (res.booking?.id) setSelectedBookingId(res.booking.id);
        setActiveTab("bookings");
        return true;
      }

      const created = {
        id: `EXP-${Date.now().toString().slice(-6)}`,
        visitorUsername: currentUser.username,
        ...payload,
        status: "scheduled",
        createdAt: new Date().toISOString(),
        integrityValid: true,
      };
      created.integrityHash = await computeBookingIntegrityHash(created);

      setAllLocalBookings((prev) => [created, ...prev]);
      setSelectedBookingId(created.id);
      setActiveTab("bookings");
      return true;
    } catch (err) {
      alert(err.message || "Could not submit appointment.");
      return false;
    } finally {
      setIsBookingSubmitting(false);
    }
  };

  const handleCancelBooking = async (booking) => {
    if (!window.confirm(`Cancel your pre-registered visit (${booking.id}) to ${booking.office}?`)) {
      return;
    }
    if (usingApi) {
      try {
        await visitorApi.cancelBooking(token, booking.id);
        await syncFromApi(token);
        if (mobileModalBooking?.id === booking.id) setMobileModalBooking(null);
        return;
      } catch (err) {
        alert(err.message || "Failed to cancel appointment.");
        return;
      }
    }

    setAllLocalBookings((prev) => prev.filter((b) => b.id !== booking.id));
    if (mobileModalBooking?.id === booking.id) setMobileModalBooking(null);
  };

  if (!currentUser) {
    return (
      <LoginScreen
        apiOnline={apiOnline}
        onLogin={handleLogin}
        onRegister={handleRegister}
        authError={authError}
        authSuccess={authSuccess}
        isSubmitting={isAuthSubmitting}
      />
    );
  }

  const myBookings = usingApi
    ? apiBookings
    : allLocalBookings.filter((b) => b.visitorUsername === currentUser.username);
  const selectedBooking =
    myBookings.find((b) => b.id === selectedBookingId) || myBookings[0] || null;

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f5f0]">
      <Header
        currentUser={currentUser}
        apiOnline={usingApi}
        onQuickBook={() => setActiveTab("book")}
        onLogout={() => handleLogout()}
      />

      {idleWarning && (
        <div
          role="alert"
          className="bg-[#fdf2e3] border-b border-[#ead4a0] text-[#a85c0b] px-4 sm:px-6 py-2.5 text-xs font-semibold flex flex-wrap justify-between items-center gap-2"
        >
          <span>
            Session Security Notice: You will be signed out in under 1 minute due to inactivity.
          </span>
          <button
            type="button"
            onClick={() => {
              lastActivityRef.current = Date.now();
              setIdleWarning(false);
            }}
            className="px-3 py-1 rounded bg-[#c6922c] text-[#142219] font-bold cursor-pointer"
          >
            Stay Signed In
          </button>
        </div>
      )}

      <KpiStrip bookings={myBookings} offices={offices} />

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_370px] gap-4 sm:gap-5 px-4 sm:px-6 py-4 sm:py-5 pb-8 items-start">
        {/* Left Primary Workspace Card */}
        <section className="bg-white border border-[#e1ded4] rounded-[10px] shadow-sm overflow-hidden min-w-0">
          <nav
            role="tablist"
            className="flex bg-[#f0eee7] border-b border-[#e1ded4] px-2 gap-1 overflow-x-auto"
          >
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 sm:px-4 py-3 text-[12.5px] sm:text-[13px] font-semibold border-b-[2.5px] whitespace-nowrap transition cursor-pointer ${
                    active
                      ? "text-[#14452f] border-[#14452f]"
                      : "text-[#5a665f] border-transparent hover:text-[#16221c]"
                  }`}
                >
                  {tab.id === "bookings"
                    ? `${tab.label} (${myBookings.length})`
                    : tab.label}
                </button>
              );
            })}
          </nav>

          <div className="p-4 sm:p-5">
            {activeTab === "bookings" && (
              <MyBookings
                bookings={myBookings}
                selectedBookingId={selectedBooking?.id}
                onSelectBooking={setSelectedBookingId}
                onInspectMobile={(b) => {
                  if (window.innerWidth < 1024) setMobileModalBooking(b);
                }}
                onCancelBooking={handleCancelBooking}
                onGoToBook={() => setActiveTab("book")}
              />
            )}

            {activeTab === "book" && (
              <BookVisitForm
                currentUser={currentUser}
                offices={offices}
                preSelectedOffice={preSelectedOffice}
                onClearPreSelectedOffice={() => setPreSelectedOffice(null)}
                onSubmitBooking={handleSubmitBooking}
                isSubmitting={isBookingSubmitting}
              />
            )}

            {activeTab === "offices" && (
              <CampusGuidelines
                offices={offices}
                onBookOffice={(officeName) => {
                  setPreSelectedOffice(officeName);
                  setActiveTab("book");
                }}
              />
            )}
          </div>
        </section>

        {/* Right Contextual Sidebar (Cleanly stacked on mobile, pinned right on desktop) */}
        <aside className="flex flex-col gap-4 sm:gap-5">
          <AppointmentPassInspector
            booking={selectedBooking}
            onCancelBooking={handleCancelBooking}
          />
          <OfficeRoster
            offices={offices}
            onSelectOfficeForBooking={(officeName) => {
              setPreSelectedOffice(officeName);
              setActiveTab("book");
            }}
          />
        </aside>
      </main>

      {/* Mobile Pass Slip Modal (opens cleanly on <1024px when tapping "View Pass Slip") */}
      {mobileModalBooking && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileModalBooking(null);
          }}
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-[#11241b]/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 sm:p-4 z-50 lg:hidden"
        >
          <div className="w-full max-w-[440px] max-h-[90vh] overflow-y-auto rounded-[10px]">
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={() => setMobileModalBooking(null)}
                className="px-3 py-1 rounded-full bg-white text-[#16221c] text-xs font-bold shadow cursor-pointer"
              >
                Close ✕
              </button>
            </div>
            <AppointmentPassInspector
              booking={mobileModalBooking}
              printableId="printable-visitor-pass-mobile"
              onCancelBooking={handleCancelBooking}
            />
          </div>
        </div>
      )}
    </div>
  );
}
