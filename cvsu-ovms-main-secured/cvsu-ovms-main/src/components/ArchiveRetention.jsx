import { formatTime, maskId } from "../data/cvsuData";

export default function ArchiveRetention({
  archivedVisitors,
  completedEligibleCount,
  retentionDays,
  onUpdateRetention,
  onArchiveCompleted,
  onRestoreRecord,
  onPurgeExpired,
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="m-0 text-base font-bold">Visitor Record Retention &amp; Archiving</h2>
          <p className="m-0 text-xs text-[#5a665f]">
            Enforce Data Privacy Act (RA 10173) retention schedules by archiving signed-out records and purging expired entries.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-semibold text-[#5a665f]">Retention Policy:</label>
          <select
            value={retentionDays}
            onChange={(e) => onUpdateRetention(Number(e.target.value))}
            className="px-2.5 py-1.5 border border-[#c8c3b4] rounded-md text-xs bg-white font-semibold"
          >
            <option value={30}>30 Days</option>
            <option value={60}>60 Days</option>
            <option value={90}>90 Days (Standard)</option>
            <option value={180}>180 Days</option>
            <option value={365}>365 Days (1 Year)</option>
          </select>
        </div>
      </div>

      <div className="border border-[#e1ded4] rounded-md p-4 bg-[#fcfcfa] flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#5a665f]">
          <strong className="text-[#16221c] block text-[13px]">
            Completed &amp; Denied Records Ready for Archive: {completedEligibleCount}
          </strong>
          Active on-campus visitors are protected and cannot be archived until signed out.
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={completedEligibleCount === 0}
            onClick={onArchiveCompleted}
            className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[#14452f] hover:bg-[#0e3222] disabled:opacity-50 text-white transition cursor-pointer"
          >
            Archive Completed Visits ({completedEligibleCount})
          </button>
          <button
            type="button"
            disabled={archivedVisitors.length === 0}
            onClick={() => onPurgeExpired(false)}
            className="px-3.5 py-2 rounded-md text-xs font-semibold bg-white text-[#a12626] border border-[#e4b4b4] hover:bg-[#fcebeb] disabled:opacity-50 transition cursor-pointer"
          >
            Purge Past {retentionDays}-Day Retention
          </button>
        </div>
      </div>

      <div className="overflow-x-auto border border-[#e1ded4] rounded-md">
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            <tr className="bg-[#f0eee7] text-left text-[10px] tracking-[0.06em] text-[#5a665f] border-b border-[#e1ded4]">
              <th className="py-2.5 px-3">TAG #</th>
              <th className="py-2.5 px-3">VISITOR &amp; AFFILIATION</th>
              <th className="py-2.5 px-3">OFFICE / HOST</th>
              <th className="py-2.5 px-3">MASKED ID</th>
              <th className="py-2.5 px-3">ARCHIVED AT</th>
              <th className="py-2.5 px-3 text-right">ACTION</th>
            </tr>
          </thead>
          <tbody>
            {archivedVisitors.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center text-[#5a665f] py-6">No visitor records currently stored in archive.</td>
              </tr>
            ) : (
              archivedVisitors.map((v) => (
                <tr key={v.id} className="border-b border-[#e1ded4] last:border-b-0">
                  <td className="py-2.5 px-3 font-bold text-xs text-[#7c5811]">{v.tag}</td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-[#16221c]">{v.name}</div>
                    <div className="text-[11px] text-[#5a665f]">{v.org}</div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div>{v.office}</div>
                    <div className="text-[11px] text-[#5a665f]">Host: {v.host}</div>
                  </td>
                  <td className="py-2.5 px-3">{maskId(v.idNumber)}</td>
                  <td className="py-2.5 px-3 text-[11.5px] text-[#5a665f] whitespace-nowrap">
                    {v.archivedAt ? `${new Date(v.archivedAt).toLocaleDateString()} ${formatTime(v.archivedAt)}` : "—"}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button type="button" onClick={() => onRestoreRecord(v.id)} className="px-2.5 py-1 rounded-md text-xs font-semibold bg-white border border-[#c8c3b4] hover:bg-[#f0eee7] cursor-pointer">
                      Restore
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
