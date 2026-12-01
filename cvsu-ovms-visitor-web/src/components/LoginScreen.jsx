import { useState } from "react";
import { evaluatePasswordStrength, validateRegistrationForm } from "../utils/validation";

export default function LoginScreen({
  apiOnline,
  onLogin,
  onRegister,
  authError,
  authSuccess,
  isSubmitting,
}) {
  const [mode, setMode] = useState("login"); // login | register
  const [imgError, setImgError] = useState(false);

  // Login state
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Register state
  const [regForm, setRegForm] = useState({
    username: "",
    fullName: "",
    org: "",
    phone: "",
    password: "",
    confirmPassword: "",
    privacyConsent: false,
  });
  const [regErrors, setRegErrors] = useState({});

  const pwStrength = evaluatePasswordStrength(regForm.password);

  const handleLoginSubmit = (e) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    onLogin(username.trim(), password);
  };

  const handleRegisterSubmit = (e) => {
    e.preventDefault();
    const errs = validateRegistrationForm(regForm);
    if (Object.keys(errs).length > 0) {
      setRegErrors(errs);
      return;
    }
    setRegErrors({});
    onRegister(regForm);
  };

  const updateReg = (key, val) => {
    setRegForm((prev) => ({ ...prev, [key]: val }));
    if (regErrors[key]) {
      setRegErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const inputClass =
    "w-full px-3 py-2.5 border border-[#c8c3b4] rounded-md text-[13px] bg-white focus:outline-none focus:border-[#14452f] focus:ring-2 focus:ring-[#14452f]/10";

  return (
    <div className="min-h-screen bg-[#f6f5f0] flex flex-col">
      {/* Full-Width Header — Left-Aligned Brand & Seal, Right-Aligned API Badge */}
      <header className="bg-gradient-to-br from-[#0e3222] to-[#14452f] text-white px-4 sm:px-6 py-3.5 border-b-[3px] border-[#c6922c]">
        <div className="w-full flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/10 border-[1.5px] border-[#c6922c]/75 grid place-items-center text-[#f3d285] shrink-0 overflow-hidden">
              {!imgError ? (
                <img
                  src="/cvsu-logo.png"
                  alt="CvSU Seal"
                  className="w-6 h-6 object-contain"
                  onError={() => setImgError(true)}
                />
              ) : (
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <path d="M12 2L3 6v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V6l-9-4z" />
                  <path d="M8 11h8M12 7v9" />
                </svg>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[10.5px] tracking-[0.08em] text-[#e6cb8b] font-semibold truncate">
                CAVITE STATE UNIVERSITY &bull; MAIN CAMPUS (INDANG)
              </div>
              <h1 className="m-0 text-base sm:text-xl font-medium tracking-tight leading-tight truncate">
                Office Visitor Management System
              </h1>
            </div>
          </div>

          <span
            className={`text-[10px] sm:text-[10.5px] font-bold px-3 py-1 rounded-full border shrink-0 ${
              apiOnline
                ? "bg-[#e8f1ec]/15 text-[#e6cb8b] border-[#c6922c]/65"
                : "bg-white/10 text-[#cde0d5] border-white/25"
            }`}
          >
            {apiOnline
              ? "SECURE SQLITE API CONNECTED"
              : "LOCAL SECURE MODE (PBKDF2)"}
          </span>
        </div>
      </header>

      {/* Main Centered Auth Card with Clean Responsive Breathing Room */}
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div className="w-full max-w-[470px]">
          <section className="bg-white border border-[#e1ded4] rounded-[10px] shadow-sm overflow-hidden">
            {/* Card Header */}
            <div className="bg-[#f0eee7] px-5 py-4 border-b border-[#e1ded4] flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold tracking-[0.07em] text-[#14452f] uppercase">
                  Online Visitor Pre-Registration Portal
                </div>
                <h2 className="m-0 text-base font-bold text-[#16221c]">
                  {mode === "login"
                    ? "Visitor Sign In"
                    : "Create Visitor Account"}
                </h2>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#e8f1ec] text-[#14452f] shrink-0">
                VISITOR ROLE
              </span>
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 bg-[#fcfcfa] border-b border-[#e1ded4]">
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`py-2.5 text-xs font-bold border-b-2 transition cursor-pointer ${
                  mode === "login"
                    ? "text-[#14452f] border-[#14452f] bg-white"
                    : "text-[#5a665f] border-transparent hover:text-[#16221c]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode("register")}
                className={`py-2.5 text-xs font-bold border-b-2 transition cursor-pointer ${
                  mode === "register"
                    ? "text-[#14452f] border-[#14452f] bg-white"
                    : "text-[#5a665f] border-transparent hover:text-[#16221c]"
                }`}
              >
                Create Account
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {authError && (
                <div
                  role="alert"
                  className="bg-[#fcebeb] border border-[#e4b4b4] text-[#a12626] text-xs font-semibold px-3.5 py-2.5 rounded-md"
                >
                  {authError}
                </div>
              )}

              {authSuccess && (
                <div
                  role="status"
                  className="bg-[#e8f1ec] border border-[#bdd8c9] text-[#14452f] text-xs font-semibold px-3.5 py-2.5 rounded-md"
                >
                  {authSuccess}
                </div>
              )}

              {mode === "login" ? (
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="visitor-username"
                      className="block text-xs font-semibold text-[#16221c] mb-1.5"
                    >
                      Visitor Username *
                    </label>
                    <input
                      id="visitor-username"
                      type="text"
                      required
                      autoComplete="username"
                      autoFocus
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g., visitor.santos"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="visitor-password"
                      className="block text-xs font-semibold text-[#16221c] mb-1.5"
                    >
                      Password *
                    </label>
                    <div className="relative">
                      <input
                        id="visitor-password"
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your visitor password"
                        className={`${inputClass} pr-16`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-[#14452f] hover:underline cursor-pointer"
                      >
                        {showPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 rounded-md text-[13px] font-bold bg-[#14452f] hover:bg-[#0e3222] disabled:opacity-60 text-white transition cursor-pointer"
                  >
                    {isSubmitting ? "Verifying Credentials..." : "Sign In Securely"}
                  </button>

                  {/* Demo Account Quick Fill */}
                  <div className="border-t border-[#e1ded4] pt-4 space-y-2">
                    <div className="text-[11.5px] font-semibold text-[#14452f]">
                      Demo Visitor Account (Click to Auto-Fill)
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setUsername("visitor.santos");
                        setPassword("CvSU@Visitor2026!");
                      }}
                      className="w-full text-left p-3 rounded-md border border-[#e1ded4] bg-[#e8f1ec]/65 hover:bg-[#e8f1ec] transition cursor-pointer flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-bold text-xs text-[#14452f]">
                          Maria Clara Santos (Pre-Registered Visitor)
                        </div>
                        <div className="text-[11px] text-[#5a665f] font-mono mt-0.5">
                          visitor.santos &bull; CvSU@Visitor2026!
                        </div>
                      </div>
                      <span className="text-[10.5px] font-bold text-[#14452f] shrink-0">
                        Fill →
                      </span>
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleRegisterSubmit} noValidate className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Username *</label>
                      <input
                        type="text"
                        required
                        value={regForm.username}
                        onChange={(e) => updateReg("username", e.target.value)}
                        placeholder="e.g., juan.delacruz"
                        className={inputClass}
                      />
                      {regErrors.username && (
                        <p className="text-[11px] text-[#a12626] mt-1 mb-0">{regErrors.username}</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Full Name *</label>
                      <input
                        type="text"
                        required
                        value={regForm.fullName}
                        onChange={(e) => updateReg("fullName", e.target.value)}
                        placeholder="e.g., Juan Dela Cruz"
                        className={inputClass}
                      />
                      {regErrors.fullName && (
                        <p className="text-[11px] text-[#a12626] mt-1 mb-0">{regErrors.fullName}</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Affiliation / School *
                      </label>
                      <input
                        type="text"
                        required
                        value={regForm.org}
                        onChange={(e) => updateReg("org", e.target.value)}
                        placeholder="e.g., Parent / Alumni"
                        className={inputClass}
                      />
                      {regErrors.org && (
                        <p className="text-[11px] text-[#a12626] mt-1 mb-0">{regErrors.org}</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Mobile Number</label>
                      <input
                        type="tel"
                        value={regForm.phone}
                        onChange={(e) => updateReg("phone", e.target.value)}
                        placeholder="0917-555-0148"
                        className={inputClass}
                      />
                      {regErrors.phone && (
                        <p className="text-[11px] text-[#a12626] mt-1 mb-0">{regErrors.phone}</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Strong Password * ({pwStrength.label})
                    </label>
                    <input
                      type="password"
                      required
                      value={regForm.password}
                      onChange={(e) => updateReg("password", e.target.value)}
                      placeholder="Min 8 chars: Upper, lower, number, symbol"
                      className={inputClass}
                    />
                    <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1.5 text-[10.5px]">
                      <span className={pwStrength.checks.length ? "text-[#14452f] font-semibold" : "text-[#5a665f]"}>
                        {pwStrength.checks.length ? "✓" : "○"} 8+ chars
                      </span>
                      <span className={pwStrength.checks.upper ? "text-[#14452f] font-semibold" : "text-[#5a665f]"}>
                        {pwStrength.checks.upper ? "✓" : "○"} Uppercase
                      </span>
                      <span className={pwStrength.checks.lower ? "text-[#14452f] font-semibold" : "text-[#5a665f]"}>
                        {pwStrength.checks.lower ? "✓" : "○"} Lowercase
                      </span>
                      <span className={pwStrength.checks.digit ? "text-[#14452f] font-semibold" : "text-[#5a665f]"}>
                        {pwStrength.checks.digit ? "✓" : "○"} Number
                      </span>
                      <span className={pwStrength.checks.special ? "text-[#14452f] font-semibold" : "text-[#5a665f]"}>
                        {pwStrength.checks.special ? "✓" : "○"} Symbol
                      </span>
                    </div>
                    {regErrors.password && (
                      <p className="text-[11px] text-[#a12626] mt-1 mb-0">{regErrors.password}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Confirm Password *</label>
                    <input
                      type="password"
                      required
                      value={regForm.confirmPassword}
                      onChange={(e) => updateReg("confirmPassword", e.target.value)}
                      placeholder="Re-enter your password"
                      className={inputClass}
                    />
                    {regErrors.confirmPassword && (
                      <p className="text-[11px] text-[#a12626] mt-1 mb-0">
                        {regErrors.confirmPassword}
                      </p>
                    )}
                  </div>

                  <label className="flex items-start gap-2.5 p-3 rounded-md bg-[#fbf4e4]/70 border border-[#ead4a0] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={regForm.privacyConsent}
                      onChange={(e) => updateReg("privacyConsent", e.target.checked)}
                      className="mt-0.5 accent-[#14452f]"
                    />
                    <span className="text-[11px] text-[#16221c] leading-relaxed">
                      I consent to Cavite State University storing my visitor credentials securely
                      under the Philippine Data Privacy Act of 2012 (RA 10173).
                    </span>
                  </label>
                  {regErrors.privacyConsent && (
                    <p className="text-[11px] text-[#a12626] mt-0 mb-0">
                      {regErrors.privacyConsent}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 rounded-md text-[13px] font-bold bg-[#14452f] hover:bg-[#0e3222] disabled:opacity-60 text-white transition cursor-pointer"
                  >
                    {isSubmitting ? "Creating Secure Account..." : "Create Hashed Visitor Account"}
                  </button>
                </form>
              )}

              {/* Security Controls Footer Box */}
              <div className="p-3.5 bg-[#fcfcfa] border border-[#e1ded4] rounded-md text-[11.5px] text-[#5a665f] space-y-1">
                <div className="font-bold text-[#14452f] text-[10.5px] tracking-[0.04em] uppercase">
                  Information Assurance &amp; Security Controls
                </div>
                <p className="m-0">
                  Protected with salted password hashing ({apiOnline ? "bcrypt-12" : "PBKDF2-SHA256"}),
                  5-attempt brute-force lockout, 15-minute idle timeout, and strict RBAC isolation.
                </p>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
