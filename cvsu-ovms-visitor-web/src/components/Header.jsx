import { useEffect, useState } from "react";

export default function Header({
  currentUser,
  apiOnline,
  onQuickBook,
  onLogout,
  logoSrc = "/cvsu-logo.png",
}) {
  const [now, setNow] = useState(() => new Date());
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const clockTime = now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const clockDate = now
    .toLocaleDateString([], {
      weekday: "short",
      month: "short",
      day: "2-digit",
      year: "numeric",
    })
    .toUpperCase();

  return (
    <header className="bg-gradient-to-br from-[#0e3222] to-[#14452f] text-white px-4 sm:px-6 py-3.5 border-b-[3px] border-[#c6922c]">
      <div className="w-full flex flex-col md:flex-row md:items-center md:justify-between gap-3.5">
        {/* Left-Aligned Brand & Seal */}
        <div className="flex items-center justify-between md:justify-start gap-3 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/10 border-[1.5px] border-[#c6922c]/75 grid place-items-center text-[#f3d285] shrink-0 overflow-hidden">
              {!imgError ? (
                <img
                  src={logoSrc}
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
              <div className="text-[10px] sm:text-[10.5px] tracking-[0.08em] text-[#e6cb8b] font-semibold flex flex-wrap items-center gap-2">
                <span className="truncate">CAVITE STATE UNIVERSITY &bull; MAIN CAMPUS (INDANG)</span>
                <span className="hidden sm:inline-block text-[9.5px] px-1.5 py-0.5 rounded bg-white/10 text-[#cde0d5] border border-white/20">
                  {apiOnline ? "SQLITE API" : "LOCAL SECURE"}
                </span>
              </div>
              <h1 className="m-0 text-base sm:text-xl lg:text-2xl font-medium tracking-tight leading-tight truncate">
                Office Visitor Management System
              </h1>
            </div>
          </div>

          <span className="sm:hidden text-[9.5px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-[#e6cb8b] border border-[#c6922c]/50 shrink-0">
            {apiOnline ? "API LIVE" : "LOCAL"}
          </span>
        </div>

        {/* Right-Aligned Visitor Account, Clock & Actions */}
        <div className="flex flex-wrap items-center justify-between md:justify-end gap-2.5 sm:gap-4 pt-2 md:pt-0 border-t border-white/15 md:border-t-0">
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="text-[9.5px] tracking-[0.07em] text-[#bdd1c5] flex items-center gap-1.5">
              <span>AUTHENTICATED VISITOR</span>
              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-[#e8f1ec] text-[#14452f]">
                VISITOR
              </span>
            </div>
            <div className="bg-white/10 text-white border border-white/25 px-2.5 py-1 rounded-md text-xs font-medium truncate max-w-[220px]">
              {currentUser?.fullName || "Campus Visitor"}
            </div>
          </div>

          <div className="text-right px-3.5 border-x border-white/20 hidden xl:block">
            <div className="text-base font-bold tracking-wider">{clockTime}</div>
            <div className="text-[10.5px] text-[#bdd1c5]">{clockDate}</div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onQuickBook}
              className="px-3.5 py-2 rounded-md text-xs font-bold bg-[#c6922c] hover:bg-[#d8a236] text-[#142219] transition cursor-pointer whitespace-nowrap"
            >
              + Book a Visit
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Sign out and revoke session"
              className="px-3 py-2 rounded-md text-xs font-semibold bg-white/10 hover:bg-[#a12626] text-white border border-white/25 transition cursor-pointer whitespace-nowrap"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
