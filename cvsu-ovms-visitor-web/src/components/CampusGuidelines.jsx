import { CVSU_OFFICES } from "../data/cvsuData";

export default function CampusGuidelines({ offices, onBookOffice }) {
  const list = offices && offices.length > 0 ? offices : CVSU_OFFICES;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="m-0 text-base font-bold text-[#16221c]">
          Campus Directory &amp; Visitor Security Guidelines
        </h2>
        <p className="m-0 text-xs text-[#5a665f] mt-0.5">
          Office schedules, building locations, and CvSU Indang Main Campus entry protocols.
        </p>
      </div>

      {/* Office Directory Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {list.map((office) => {
          const isPeak = office.status === "Peak Queue";
          return (
            <div
              key={office.id}
              className="border border-[#e1ded4] border-t-[3px] border-t-[#14452f] rounded-lg p-4 bg-[#fcfcfa] flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <strong className="text-[13.5px] text-[#16221c] leading-snug">
                    {office.name}
                  </strong>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      isPeak ? "bg-[#fdf2e3] text-[#a85c0b]" : "bg-[#e8f1ec] text-[#14452f]"
                    }`}
                  >
                    {office.status.toUpperCase()}
                  </span>
                </div>
                <div className="text-xs text-[#5a665f] space-y-0.5">
                  <div>
                    <strong className="text-[#16221c]">Building:</strong> {office.building}
                  </div>
                  <div>
                    <strong className="text-[#16221c]">Officer:</strong> {office.contact}
                  </div>
                  <div>
                    <strong className="text-[#16221c]">Hours:</strong>{" "}
                    {office.hours || "Mon–Fri, 8:00 AM – 5:00 PM"}
                  </div>
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => onBookOffice(office.name)}
                  className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#14452f] hover:bg-[#0e3222] text-white transition cursor-pointer"
                >
                  Schedule Visit Here
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Security & Privacy Notice */}
      <div className="border border-[#e1ded4] rounded-lg p-4 bg-[#fcfcfa] space-y-2 text-xs text-[#5a665f]">
        <div className="text-[11px] font-bold tracking-[0.05em] text-[#14452f] uppercase pb-1.5 border-b border-[#e1ded4]">
          Campus Gate Entry &amp; Data Privacy Policy (RA 10173)
        </div>
        <p className="m-0">
          <strong className="text-[#16221c]">1. Valid Physical ID Required:</strong> Present your
          declared government, school, or company ID at the Main Gate or Admin Lobby Desk upon
          arrival.
        </p>
        <p className="m-0">
          <strong className="text-[#16221c]">2. Physical Visitor Tag Custody:</strong> Wear your
          assigned CvSU Visitor Tag visibly while inside campus premises and return it during
          sign-out to reclaim your ID.
        </p>
        <p className="m-0">
          <strong className="text-[#16221c]">3. Strict Data Privacy Isolation:</strong> Visitors
          can only view their own pre-registered appointments. All ID references and mobile numbers
          are masked and protected by role-based access controls.
        </p>
      </div>
    </div>
  );
}
