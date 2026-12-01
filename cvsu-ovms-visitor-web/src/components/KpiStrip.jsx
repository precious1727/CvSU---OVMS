export default function KpiStrip({ bookings, offices }) {
  const scheduled = bookings.filter((b) => b.status === "scheduled").length;
  const onCampus = bookings.filter((b) => b.status === "checked_in").length;
  const completed = bookings.filter((b) => b.status === "checked_out").length;
  const openOffices = offices.filter((o) => o.status !== "Cutoff").length;

  const cards = [
    {
      label: "PRE-REGISTERED",
      pill: "UPCOMING",
      pillClass: "bg-[#ebf1f6] text-[#355068]",
      value: scheduled,
      hint: "Ready for gate check-in",
    },
    {
      label: "ACTIVE ON CAMPUS",
      pill: "CHECKED IN",
      pillClass: "bg-[#e8f1ec] text-[#14452f]",
      value: onCampus,
      hint: "Issued physical tag",
    },
    {
      label: "COMPLETED VISITS",
      pill: "HISTORY",
      pillClass: "bg-[#f0eee7] text-[#5a665f]",
      value: completed,
      hint: "Signed out & cleared",
    },
    {
      label: "OPEN CVSU OFFICES",
      pill: "DIRECTORY",
      pillClass: "bg-[#fbf4e4] text-[#7c5811]",
      value: openOffices,
      hint: "Indang Main Campus",
    },
  ];

  return (
    <section
      aria-label="Visitor Appointment Overview"
      className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5 px-4 sm:px-6 pt-4"
    >
      {cards.map((card) => (
        <article
          key={card.label}
          className="bg-white border border-[#e1ded4] rounded-[10px] p-3.5 sm:p-4 shadow-sm flex flex-col justify-between"
        >
          <div className="flex flex-wrap justify-between items-center gap-1.5 mb-2.5">
            <span className="text-[10px] font-semibold tracking-[0.05em] text-[#5a665f]">
              {card.label}
            </span>
            <span
              className={`text-[9px] sm:text-[9.5px] font-bold px-2 py-0.5 rounded-full ${card.pillClass}`}
            >
              {card.pill}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl sm:text-[26px] font-bold leading-none text-[#16221c]">
              {card.value}
            </span>
            <span className="text-[11px] sm:text-[11.5px] text-[#5a665f] text-right truncate">
              {card.hint}
            </span>
          </div>
        </article>
      ))}
    </section>
  );
}
