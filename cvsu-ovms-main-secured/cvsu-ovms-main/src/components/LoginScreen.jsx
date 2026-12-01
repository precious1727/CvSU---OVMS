import { useState } from "react";

export default function LoginScreen({ apiOnline, onLogin, authError, isSubmitting }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showDemoHelp, setShowDemoHelp] = useState(true);
  const [imgError, setImgError] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    onLogin(username.trim(), password);
  };

  return (
    <div className="min-h-screen bg-[#f6f5f0] flex flex-col">
      <header className="bg-gradient-to-br from-[#0e3222] to-[#14452f] text-white px-6 py-3.5 border-b-[3px] border-[#c6922c]">
        <div className="w-full flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-full bg-white/10 border-[1.5px] border-[#c6922c]/75 grid place-items-center text-[#f3d285] shrink-0 overflow-hidden">
              {!imgError ? (
                <img src="/cvsu-logo.png" alt="CvSU Seal" className="w-6 h-6 object-contain" onError={() => setImgError(true)} />
              ) : (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M12 2L3 6v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V6l-9-4z" />
                  <path d="M8 11h8M12 7v9" />
                </svg>
              )}
            </div>
            <div>
              <div className="text-[10.5px] tracking-[0.09em] text-[#e6cb8b] font-semibold">
                CAVITE STATE UNIVERSITY &bull; MAIN CAMPUS (INDANG)
              </div>
              <h1 className="m-0 text-xl font-medium tracking-tight leading-tight">
                Office Visitor Management System
              </h1>
            </div>
          </div>

          <span
            className={`text-[10.5px] font-bold px-2.5 py-1 rounded-full border ${
              apiOnline
                ? "bg-[#e8f1ec]/15 text-[#e6cb8b] border-[#c6922c]/60"
                : "bg-white/10 text-[#cde0d5] border-white/25"
            }`}
          >
            {apiOnline ? "SECURE SQLITE API CONNECTED" : "LOCAL SECURE MODE (PBKDF2)"}
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-[450px]">
          <section className="bg-white border border-[#e1ded4] rounded-[10px] shadow-sm overflow-hidden">
            <div className="bg-[#f0eee7] px-5 py-3.5 border-b border-[#e1ded4] flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold tracking-[0.07em] text-[#14452f] uppercase">
                  Authorized Personnel Gate
                </div>
                <h2 className="m-0 text-base font-bold text-[#16221c]">Sign In to CvSU OVMS</h2>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#e8f1ec] text-[#14452f]">
                RBAC PROTECTED
              </span>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {authError && (
                <div role="alert" className="bg-[#fcebeb] border border-[#e4b4b4] text-[#a12626] text-xs font-semibold px-3.5 py-2.5 rounded-md">
                  {authError}
                </div>
              )}

              <div>
                <label htmlFor="login-username" className="block text-xs font-semibold text-[#16221c] mb-1">
                  Username *
                </label>
                <input
                  id="login-username"
                  type="text"
                  required
                  autoComplete="username"
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g., admin or staff.mendoza"
                  className="w-full px-3 py-2 border border-[#c8c3b4] rounded-md text-[13px] bg-white focus:outline-none focus:border-[#14452f] focus:ring-2 focus:ring-[#14452f]/10"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-semibold text-[#16221c] mb-1">
                  Password *
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your authorized password"
                    className="w-full px-3 py-2 pr-16 border border-[#c8c3b4] rounded-md text-[13px] bg-white focus:outline-none focus:border-[#14452f] focus:ring-2 focus:ring-[#14452f]/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-[#14452f] hover:underline cursor-pointer"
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

              <div className="p-3 bg-[#fcfcfa] border border-[#e1ded4] rounded-md text-[11.5px] text-[#5a665f] space-y-1">
                <div className="font-bold text-[#14452f] text-[10.5px] tracking-[0.04em] uppercase">
                  Information Assurance &amp; Security Controls
                </div>
                <p className="m-0">
                  Protected with hashed credentials ({apiOnline ? "bcrypt-12" : "PBKDF2-SHA256"}),
                  5-attempt brute-force lockout, 15-minute idle session timeout, and full audit logging.
                </p>
                <p className="m-0 text-[11px]">
                  Visitor data is processed under the Philippine Data Privacy Act of 2012 (RA 10173).
                </p>
              </div>

              <div className="border-t border-[#e1ded4] pt-3">
                <button
                  type="button"
                  onClick={() => setShowDemoHelp((s) => !s)}
                  className="text-[11.5px] font-semibold text-[#14452f] hover:underline cursor-pointer"
                >
                  {showDemoHelp ? "Hide" : "Show"} Evaluation / Demo Accounts
                </button>
                {showDemoHelp && (
                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11.5px]">
                    <button
                      type="button"
                      onClick={() => { setUsername("admin"); setPassword("CvSU@Admin2026!"); }}
                      className="text-left p-2.5 rounded-md border border-[#e1ded4] bg-[#fbf4e4]/60 hover:bg-[#fbf4e4] transition cursor-pointer"
                    >
                      <div className="font-bold text-[#7c5811]">Administrator</div>
                      <div className="text-[#16221c] font-mono text-[11px]">admin</div>
                      <div className="text-[#5a665f] font-mono text-[10.5px]">CvSU@Admin2026!</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setUsername("staff.mendoza"); setPassword("CvSU@Staff2026!"); }}
                      className="text-left p-2.5 rounded-md border border-[#e1ded4] bg-[#e8f1ec]/60 hover:bg-[#e8f1ec] transition cursor-pointer"
                    >
                      <div className="font-bold text-[#14452f]">Office Staff</div>
                      <div className="text-[#16221c] font-mono text-[11px]">staff.mendoza</div>
                      <div className="text-[#5a665f] font-mono text-[10.5px]">CvSU@Staff2026!</div>
                    </button>
                  </div>
                )}
              </div>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
