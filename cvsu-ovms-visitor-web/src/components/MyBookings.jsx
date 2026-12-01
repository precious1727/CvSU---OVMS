import { useState } from "react";
import { bookingStatusLabel, maskId } from "../data/cvsuData";

const STATUS_BADGE_STYLES = {
  scheduled: "bg-[#ebf1f6] text-[#355068]",
  checked_in: "bg-[#e8f1ec] text-[#14452f]",
  checked_out: "bg-[#f0eee7] text-[#5a665f]",
  denied: "bg-[#fcebeb] text-[#a12626]",
  cancelled: "bg-[#f0eee7] text-[#5a665f]",
};

const FILTER_PILLS = [
  { id: "all", label: "All" },
  { id: "scheduled", label: "Pre-Registered" },
  { id: "checked_in", label: "On Campus" },
  { id: "checked_out", label: "Completed" },
];

export default function MyBookings({
  bookings,
  selectedBookingId,
  onSelectBooking,
  onInspectMobile,
  onCancelBooking,
  onGoToBook,
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const q = search.trim().toLowerCase();
  const filtered = bookings.filter((b) => {
    if (statusFilter !== "all" && b.status !== statusFilter) return false;
    if (!q) return true;
    const hay = `${b.id} ${b.tag || ""} ${b.office} ${b.host} ${b.purpose} ${b.visitDate || ""}`.toLowerCase();
    return hay.includes(q);
  });

  return (
    <div className="space-y-4">
      {/* Header Title — Explicitly shows MY PRE-REGISTERED APPOINTMENTS (N) */}
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="m-0 text-base font-bold text-[#16221c]">
            My Pre-Registered Appointments ({bookings.length})
          </h2>
          <p className="m-0 text-xs text-[#5a665f] mt-0.5">
            Your submitted online appointments synced with the CvSU Front Desk &amp; Admin Dashboard.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToBook}
          className="px-3.5 py-2 rounded-md text-xs font-bold bg-[#14452f] hover:bg-[#0e3222] text-white transition cursor-pointer"
        >
          + Schedule New Visit
        </button>
      </div>

      {/* Compact Search & Status Pills */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1 flex items-center">
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="absolute left-3 text-[#5a665f] pointer-events-none"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reference code, office, host, or purpose..."
            className="w-full py-2 pl-9 pr-3 border border-[#c8c3b4] rounded-md text-[13px] bg-[#fcfcfa] focus:outline-none focus:border-[#14452f] focus:bg-white focus:ring-2 focus:ring-[#14452f]/10"
          />
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter appointments">
          {FILTER_PILLS.map((pill) => {
            const active = statusFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border transition cursor-pointer ${
                  active
                    ? "bg-[#14452f] text-white border-[#14452f]"
                    : "bg-[#f6f5f0] text-[#5a665f] border-[#e1ded4] hover:bg-[#f0eee7]"
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Appointments List */}
      {filtered.length === 0 ? (
        <div className="border border-[#e1ded4] rounded-md bg-[#fcfcfa] p-8 text-center space-y-2.5">
          <p className="m-0 text-[13px] text-[#5a665f]">
            {bookings.length === 0
              ? "You have no pre-registered campus appointments yet."
              : "No appointments match your current filter."}
          </p>
          {bookings.length === 0 && (
            <button
              type="button"
              onClick={onGoToBook}
              className="px-4 py-2 rounded-md text-xs font-bold bg-[#14452f] hover:bg-[#0e3222] text-white transition cursor-pointer"
            >
              Book Your First Visit
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((b) => {
            const isSelected = b.id === selectedBookingId;
            return (
              <article
                key={b.id}
                onClick={() => onSelectBooking(b.id)}
                className={`border rounded-lg p-4 transition cursor-pointer ${
                  isSelected
                    ? "bg-[#e8f1ec]/55 border-[#14452f] shadow-sm"
                    : "bg-[#fcfcfa] border-[#e1ded4] hover:border-[#c8c3b4] hover:bg-white"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[11.5px] bg-[#fbf4e4] text-[#7c5811] border border-[#ead4a0] px-2.5 py-0.5 rounded">
                      {b.tag || b.id}
                    </span>
                    <span className="text-[11.5px] font-semibold text-[#5a665f]">
                      ETA {b.visitDate ? `${b.visitDate} • ` : ""}
                      {b.scheduledTime}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                      STATUS_BADGE_STYLES[b.status] || STATUS_BADGE_STYLES.scheduled
                    }`}
                  >
                    {bookingStatusLabel(b.status)}
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="m-0 text-[15px] font-bold text-[#16221c]">{b.office}</h3>
                  <div className="text-xs text-[#5a665f]">
                    <strong className="text-[#16221c]">Host:</strong> {b.host} &bull;{" "}
                    <strong className="text-[#16221c]">Visitor:</strong> {b.name}
                  </div>
                  <div className="text-xs text-[#5a665f]">
                    <strong className="text-[#16221c]">Purpose:</strong> {b.purpose}
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-[#e1ded4] flex flex-wrap items-center justify-between gap-2.5">
                  <div className="text-[11.5px] text-[#5a665f]">
                    Declared ID: <strong className="text-[#16221c]">{b.idType}</strong> (
                    {maskId(b.idNumber)})
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectBooking(b.id);
                        if (onInspectMobile) onInspectMobile(b);
                      }}
                      className="px-3 py-1.5 rounded-md text-xs font-semibold bg-white border border-[#c8c3b4] hover:bg-[#f0eee7] text-[#14452f] transition cursor-pointer"
                    >
                      View Pass Slip
                    </button>
                    {b.status === "scheduled" && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCancelBooking(b);
                        }}
                        className="px-3 py-1.5 rounded-md text-xs font-semibold bg-white text-[#a12626] border border-[#e4b4b4] hover:bg-[#fcebeb] transition cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
