import { useMemo, useState } from "react";
import { formatTime, getEffectiveStatus, statusLabel } from "../data/cvsuData";

const PERIODS = [
  { id: "daily", label: "Daily (Last 24h)", days: 1 },
  { id: "weekly", label: "Weekly (Last 7 Days)", days: 7 },
  { id: "monthly", label: "Monthly (Last 30 Days)", days: 30 },
];

export default function ReportsPanel({ visitors, onLogReportExport }) {
  const [period, setPeriod] = useState("daily");

  const report = useMemo(() => {
    const selected = PERIODS.find((p) => p.id === period) || PERIODS[0];
    const cutoff = Date.now() - selected.days * 24 * 60 * 60 * 1000;
    const rows = visitors.filter((v) => new Date(v.timeIn).getTime() >= cutoff);

    const byOffice = {};
    const byCategory = {};
    let active = 0, overdue = 0, signedOut = 0, denied = 0;

    rows.forEach((v) => {
      byOffice[v.office] = (byOffice[v.office] || 0) + 1;
      byCategory[v.category] = (byCategory[v.category] || 0) + 1;
      const eff = getEffectiveStatus(v);
      if (eff === "checked_in") active++;
      else if (eff === "overdue") { active++; overdue++; }
      else if (eff === "checked_out") signedOut++;
      else if (eff === "denied") denied++;
    });

    return {
      periodLabel: selected.label, rows, total: rows.length, active, overdue, signedOut, denied,
      byOffice: Object.entries(byOffice).sort((a, b) => b[1] - a[1]),
      byCategory: Object.entries(byCategory).sort((a, b) => b[1] - a[1]),
    };
  }, [visitors, period]);

  const handleExportCsv = () => {
    const headers = ["Tag", "Visitor Name", "Affiliation", "Category", "Destination Office", "Host", "Purpose", "Date", "Time In", "Time Out", "Status"];
    const csvRows = report.rows.map((v) => [
      v.tag,
      `"${String(v.name || "").replace(/"/g, '""')}"`,
      `"${String(v.org || "").replace(/"/g, '""')}"`,
      `"${String(v.category || "").replace(/"/g, '""')}"`,
      `"${String(v.office || "").replace(/"/g, '""')}"`,
      `"${String(v.host || "").replace(/"/g, '""')}"`,
      `"${String(v.purpose || "").replace(/"/g, '""')}"`,
      new Date(v.timeIn).toISOString().slice(0, 10),
      formatTime(v.timeIn),
      formatTime(v.timeOut),
      statusLabel(getEffectiveStatus(v)),
    ]);
    const csv = [headers.join(","), ...csvRows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cvsu_ovms_${period}_report_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    if (onLogReportExport) onLogReportExport(period, report.total);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="m-0 text-base font-bold">Visitor Reports &amp; Analytics</h2>
          <p className="m-0 text-xs text-[#5a665f]">
            Generate daily, weekly, and monthly campus visitor summaries for administrative review.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1" role="group" aria-label="Report period">
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border transition cursor-pointer ${
                  period === p.id
                    ? "bg-[#14452f] text-white border-[#14452f]"
                    : "bg-[#f6f5f0] text-[#5a665f] border-[#e1ded4] hover:bg-[#f0eee7]"
                }`}
              >
                {p.id.toUpperCase()}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#14452f] hover:bg-[#0e3222] text-white transition cursor-pointer"
          >
            Export {period.charAt(0).toUpperCase() + period.slice(1)} CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="border border-[#e1ded4] rounded-md p-3 bg-[#fcfcfa]">
          <div className="text-[10px] font-bold text-[#5a665f] tracking-[0.05em]">TOTAL VISITORS ({period.toUpperCase()})</div>
          <div className="text-2xl font-bold text-[#14452f] mt-1">{report.total}</div>
        </div>
        <div className="border border-[#e1ded4] rounded-md p-3 bg-[#fcfcfa]">
          <div className="text-[10px] font-bold text-[#5a665f] tracking-[0.05em]">ACTIVE / ON CAMPUS</div>
          <div className="text-2xl font-bold text-[#16221c] mt-1">{report.active}</div>
        </div>
        <div className="border border-[#e1ded4] rounded-md p-3 bg-[#fcfcfa]">
          <div className="text-[10px] font-bold text-[#5a665f] tracking-[0.05em]">COMPLETED VISITS</div>
          <div className="text-2xl font-bold text-[#355068] mt-1">{report.signedOut}</div>
        </div>
        <div className="border border-[#e1ded4] rounded-md p-3 bg-[#fcfcfa]">
          <div className="text-[10px] font-bold text-[#5a665f] tracking-[0.05em]">DENIED / OVERDUE</div>
          <div className="text-2xl font-bold text-[#a12626] mt-1">{report.denied + report.overdue}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="border border-[#e1ded4] rounded-md overflow-hidden bg-white">
          <div className="bg-[#f0eee7] px-3.5 py-2 border-b border-[#e1ded4] text-[10.5px] font-bold tracking-[0.05em]">
            VISITS BY DESTINATION OFFICE
          </div>
          <div className="p-3.5 space-y-2.5">
            {report.byOffice.length === 0 ? (
              <div className="text-xs text-[#5a665f] text-center py-3">No records in this period.</div>
            ) : (
              report.byOffice.map(([office, count]) => {
                const pct = report.total ? Math.round((count / report.total) * 100) : 0;
                return (
                  <div key={office} className="text-xs">
                    <div className="flex justify-between mb-1">
                      <span className="font-semibold text-[#16221c]">{office}</span>
                      <span className="text-[#5a665f] font-semibold">{count} ({pct}%)</span>
                    </div>
                    <div className="h-2 bg-[#f0eee7] rounded-full overflow-hidden">
                      <div className="h-full bg-[#14452f] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="border border-[#e1ded4] rounded-md overflow-hidden bg-white">
          <div className="bg-[#f0eee7] px-3.5 py-2 border-b border-[#e1ded4] text-[10.5px] font-bold tracking-[0.05em]">
            VISITS BY VISITOR CATEGORY
          </div>
          <div className="p-3.5 space-y-2.5">
            {report.byCategory.length === 0 ? (
              <div className="text-xs text-[#5a665f] text-center py-3">No records in this period.</div>
            ) : (
              report.byCategory.map(([cat, count]) => {
                const pct = report.total ? Math.round((count / report.total) * 100) : 0;
                return (
                  <div key={cat} className="text-xs">
                    <div className="flex justify-between mb-1">
                      <span className="font-semibold text-[#16221c]">{cat}</span>
                      <span className="text-[#5a665f] font-semibold">{count} ({pct}%)</span>
                    </div>
                    <div className="h-2 bg-[#f0eee7] rounded-full overflow-hidden">
                      <div className="h-full bg-[#c6922c] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto border border-[#e1ded4] rounded-md">
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            <tr className="bg-[#f0eee7] text-left text-[10px] tracking-[0.06em] text-[#5a665f] border-b border-[#e1ded4]">
              <th className="py-2 px-3">TAG #</th>
              <th className="py-2 px-3">VISITOR</th>
              <th className="py-2 px-3">DESTINATION OFFICE</th>
              <th className="py-2 px-3">PURPOSE</th>
              <th className="py-2 px-3">DATE &amp; TIME IN</th>
              <th className="py-2 px-3">STATUS</th>
            </tr>
          </thead>
          <tbody>
            {report.rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center text-[#5a665f] py-6">No visitor records logged for {report.periodLabel}.</td>
              </tr>
            ) : (
              report.rows.map((v) => (
                <tr key={v.id} className="border-b border-[#e1ded4] last:border-b-0">
                  <td className="py-2 px-3 font-bold text-[11.5px] text-[#7c5811]">{v.tag}</td>
                  <td className="py-2 px-3">
                    <div className="font-semibold">{v.name}</div>
                    <div className="text-[11px] text-[#5a665f]">{v.category}</div>
                  </td>
                  <td className="py-2 px-3">{v.office}</td>
                  <td className="py-2 px-3 text-[#5a665f]">{v.purpose}</td>
                  <td className="py-2 px-3 whitespace-nowrap text-[11.5px]">
                    {new Date(v.timeIn).toLocaleDateString()} {formatTime(v.timeIn)}
                  </td>
                  <td className="py-2 px-3 text-[11px] font-bold">{statusLabel(getEffectiveStatus(v))}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
