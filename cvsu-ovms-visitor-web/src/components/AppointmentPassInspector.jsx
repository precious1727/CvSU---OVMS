import { bookingStatusLabel, maskId, maskPhone } from "../data/cvsuData";

const PASS_STATUS_CLASSES = {
  scheduled: "bg-[#ebf1f6] text-[#355068]",
  checked_in: "bg-[#e8f1ec] text-[#14452f]",
  checked_out: "bg-[#f0eee7] text-[#5a665f]",
  denied: "bg-[#fcebeb] text-[#a12626]",
  cancelled: "bg-[#f0eee7] text-[#5a665f]",
};

export default function AppointmentPassInspector({
  booking,
  onCancelBooking,
  printableId = "printable-visitor-pass",
}) {
  if (!booking) {
    return (
      <section className="bg-white border border-[#e1ded4] rounded-[10px] shadow-sm overflow-hidden">
        <div className="bg-[#f0eee7] px-4 py-2.5 border-b border-[#e1ded4] flex justify-between items-center text-[10.5px] font-bold tracking-[0.05em]">
          <span>ONLINE APPOINTMENT SLIP</span>
          <span className="text-[10px] text-[#14452f]">PASS INSPECTOR</span>
        </div>
        <div className="p-6 text-center text-[#5a665f] text-[12.5px]">
          Select a pre-registered appointment to view or print your CvSU entry slip.
        </div>
      </section>
    );
  }

  return (
    <section className="bg-white border border-[#e1ded4] rounded-[10px] shadow-sm overflow-hidden">
      <div className="bg-[#f0eee7] px-4 py-2.5 border-b border-[#e1ded4] flex justify-between items-center text-[10.5px] font-bold tracking-[0.05em]">
        <span>ONLINE APPOINTMENT SLIP</span>
        <span className="text-[10px] text-[#14452f]">PASS INSPECTOR</span>
      </div>

      <div className="p-4">
        {/* Printable Pass Card */}
        <div
          id={printableId}
          className="border-[1.5px] border-[#14452f] rounded-lg overflow-hidden bg-white shadow-md"
        >
          <div className="bg-[#14452f] text-white px-3.5 py-2.5 flex justify-between items-center border-b-[3px] border-[#c6922c]">
            <div>
              <div className="text-[10px] tracking-[0.07em] text-[#e8cf8e]">
                CAVITE STATE UNIVERSITY
              </div>
              <div className="font-bold text-[13px]">ONLINE APPOINTMENT SLIP</div>
            </div>
            <span className="font-bold text-xs bg-[#c6922c] text-[#142219] px-2 py-0.5 rounded">
              {booking.tag || booking.id}
            </span>
          </div>

          <div className="bg-[#e8f1ec] text-[#14452f] text-[10.5px] font-bold text-center py-1.5 px-2.5 border-b border-[#cce0d4]">
            {String(booking.office || "").toUpperCase()}
          </div>

          <div className="p-3.5">
            <h4 className="text-[16px] font-bold m-0 mb-0.5 text-[#16221c]">{booking.name}</h4>
            <div className="text-xs text-[#5a665f] mb-2.5">
              {booking.org} &bull; {booking.category}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-dashed border-[#c8c3b4] text-[11.5px]">
              <div>
                <span className="block text-[9.5px] text-[#5a665f]">PERSON TO VISIT</span>
                <strong>{booking.host}</strong>
              </div>
              <div>
                <span className="block text-[9.5px] text-[#5a665f]">SCHEDULED ETA</span>
                <strong>
                  {booking.visitDate ? `${booking.visitDate} ` : ""}
                  {booking.scheduledTime}
                </strong>
              </div>
              <div>
                <span className="block text-[9.5px] text-[#5a665f]">DECLARED ID (MASKED)</span>
                <strong>
                  {booking.idType} ({maskId(booking.idNumber)})
                </strong>
              </div>
              <div>
                <span className="block text-[9.5px] text-[#5a665f]">CONTACT (MASKED)</span>
                <strong>{maskPhone(booking.phone)}</strong>
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-[#e1ded4] flex justify-between items-center">
              <div
                aria-hidden="true"
                className="h-5 w-[130px]"
                style={{
                  background:
                    "repeating-linear-gradient(90deg, #14452f 0px, #14452f 2px, transparent 2px, transparent 4px, #14452f 4px, #14452f 6px, transparent 6px, transparent 9px, #14452f 9px, #14452f 10px, transparent 10px, transparent 13px)",
                }}
              />
              <span
                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                  PASS_STATUS_CLASSES[booking.status] || PASS_STATUS_CLASSES.scheduled
                }`}
              >
                {bookingStatusLabel(booking.status)}
              </span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-2 mt-3.5">
          {booking.status !== "cancelled" && booking.status !== "denied" && (
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-white border border-[#c8c3b4] hover:bg-[#f0eee7] cursor-pointer"
            >
              Print Appointment Slip
            </button>
          )}
          {booking.status === "scheduled" && onCancelBooking && (
            <button
              type="button"
              onClick={() => onCancelBooking(booking)}
              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-white text-[#a12626] border border-[#e4b4b4] hover:bg-[#fcebeb] cursor-pointer"
            >
              Cancel Appointment
            </button>
          )}
        </div>

        {/* Gate Instructions & Integrity */}
        <div className="mt-3.5 pt-3 border-t border-[#e1ded4] text-xs space-y-1.5">
          <div>
            <strong>Purpose:</strong> {booking.purpose}
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#5a665f]">
            <span>
              <strong>Integrity:</strong>{" "}
              <span className="text-[#14452f] font-semibold">
                {booking.integrityValid === false ? "TAMPER WARNING" : "SHA-256 VERIFIED"}
              </span>
            </span>
            {booking.integrityHash && (
              <span className="font-mono text-[10px]">#{booking.integrityHash}</span>
            )}
          </div>
          <div className="p-2.5 rounded-md bg-[#fcfcfa] border border-[#e1ded4] text-[11px] text-[#5a665f] leading-relaxed">
            <strong className="text-[#14452f] block mb-0.5">Gate Check-In Reminder:</strong>
            Present reference code <strong>{booking.id}</strong> and your physical{" "}
            <strong>{booking.idType}</strong> at the CvSU Main Gate or Admin Lobby Desk.
          </div>
        </div>
      </div>
    </section>
  );
}
