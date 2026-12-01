import { CVSU_OFFICES } from "../data/cvsuData";

export default function OfficeRoster({ offices, onSelectOfficeForBooking }) {
  const list = offices && offices.length > 0 ? offices : CVSU_OFFICES;

  return (
    <section className="bg-white border border-[#e1ded4] rounded-[10px] shadow-sm overflow-hidden">
      <div className="bg-[#f0eee7] px-4 py-2.5 border-b border-[#e1ded4] flex justify-between items-center text-[10.5px] font-bold tracking-[0.05em]">
        <span>CvSU OFFICES &amp; QUEUE STATUS</span>
        <span className="text-[10px] text-[#14452f]">LIVE LOAD</span>
      </div>

      <ul className="list-none m-0 p-0 divide-y divide-[#e1ded4]">
        {list.map((office) => {
          const statusClass =
            office.status === "Peak Queue"
              ? "bg-[#fdf2e3] text-[#a85c0b]"
              : office.status === "Cutoff"
              ? "bg-[#f0eee7] text-[#5a665f]"
              : "bg-[#e8f1ec] text-[#14452f]";

          return (
            <li
              key={office.id}
              className="px-4 py-3 flex justify-between items-center gap-3 text-[12.5px]"
            >
              <div className="min-w-0">
                <strong className="block text-[#16221c] leading-snug">{office.name}</strong>
                <div className="text-[11.5px] text-[#5a665f] mt-0.5">
                  {office.building}
                  {typeof office.activeCount === "number" && (
                    <>
                      {" "}
                      &bull; Queue: <strong>{office.activeCount}</strong>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-col items-end gap-1 shrink-0">
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${statusClass}`}
                >
                  {office.status.toUpperCase()}
                </span>
                {onSelectOfficeForBooking && (
                  <button
                    type="button"
                    onClick={() => onSelectOfficeForBooking(office.name)}
                    className="text-[11px] font-bold text-[#14452f] hover:underline cursor-pointer"
                  >
                    Book →
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
