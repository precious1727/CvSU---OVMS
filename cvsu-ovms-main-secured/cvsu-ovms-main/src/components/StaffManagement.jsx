import { useState } from "react";
import { evaluatePasswordStrength, validateUsernameInput } from "../utils/validation";

export default function StaffManagement({
  staffList,
  currentUserId,
  onCreateStaff,
  onToggleStatus,
  onUnlockStaff,
  onResetPassword,
}) {
  const [form, setForm] = useState({
    username: "", fullName: "", deskPost: "Admin Lobby Desk", role: "receptionist", password: "",
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [resetTarget, setResetTarget] = useState(null);
  const [newPass, setNewPass] = useState("");

  const pwStrength = evaluatePasswordStrength(form.password);
  const resetStrength = evaluatePasswordStrength(newPass);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(""); setSuccess("");
    const uErr = validateUsernameInput(form.username);
    if (uErr) return setError(uErr);
    if (!form.fullName.trim() || form.fullName.trim().length < 3) return setError("Full Name must be at least 3 characters.");
    if (!pwStrength.valid) return setError("Password must be 8+ characters with uppercase, lowercase, number, and special character.");
    try {
      await onCreateStaff(form);
      setSuccess(`Account "${form.username.trim().toLowerCase()}" created with securely hashed password.`);
      setForm({ username: "", fullName: "", deskPost: "Admin Lobby Desk", role: "receptionist", password: "" });
    } catch (err) {
      setError(err.message || "Failed to create staff account.");
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    if (!resetStrength.valid) return setError("New password must meet all 5 strong password criteria.");
    try {
      await onResetPassword(resetTarget.id, newPass);
      setSuccess(`Password reset securely for "${resetTarget.username}".`);
      setResetTarget(null); setNewPass(""); setError("");
    } catch (err) {
      setError(err.message || "Failed to reset password.");
    }
  };

  const inputClass = "w-full px-2.5 py-2 border border-[#c8c3b4] rounded-md text-[13px] bg-white focus:outline-none focus:border-[#14452f]";

  return (
    <div className="space-y-4">
      <div>
        <h2 className="m-0 text-base font-bold">Staff &amp; Administrator Account Management</h2>
        <p className="m-0 text-xs text-[#5a665f]">
          Admin-only RBAC control. Passwords are stored exclusively as salted cryptographic hashes.
        </p>
      </div>

      {error && <div className="bg-[#fcebeb] border border-[#e4b4b4] text-[#a12626] text-xs font-semibold px-3.5 py-2.5 rounded-md">{error}</div>}
      {success && <div className="bg-[#e8f1ec] border border-[#bdd8c9] text-[#14452f] text-xs font-semibold px-3.5 py-2.5 rounded-md">{success}</div>}

      <form onSubmit={handleSubmit} className="border border-[#e1ded4] rounded-md p-4 bg-[#fcfcfa]">
        <div className="text-[11px] font-bold tracking-[0.05em] text-[#14452f] uppercase mb-3 pb-2 border-b border-[#e1ded4]">
          Register Authorized Office Personnel Account
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Username *</label>
            <input type="text" required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder="e.g., staff.santos" className={inputClass} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name &amp; Title *</label>
            <input type="text" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="e.g., Ms. R. Santos — CEIT Desk" className={inputClass} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Assigned Desk Post *</label>
            <input type="text" required value={form.deskPost} onChange={(e) => setForm({ ...form, deskPost: e.target.value })} placeholder="e.g., Main Gate Post 2" className={inputClass} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">System Role (RBAC) *</label>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className={inputClass}>
              <option value="receptionist">Office Staff / Receptionist</option>
              <option value="admin">Administrator (Full Access)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Initial Strong Password * ({pwStrength.label})</label>
            <input type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Min 8 chars: Upper, lower, digit, special symbol" className={inputClass} />
            <div className="flex flex-wrap gap-2 mt-1.5 text-[10.5px]">
              <span className={pwStrength.checks.length ? "text-[#14452f] font-semibold" : "text-[#5a665f]"}>{pwStrength.checks.length ? "✓" : "○"} 8+ chars</span>
              <span className={pwStrength.checks.upper ? "text-[#14452f] font-semibold" : "text-[#5a665f]"}>{pwStrength.checks.upper ? "✓" : "○"} Uppercase</span>
              <span className={pwStrength.checks.lower ? "text-[#14452f] font-semibold" : "text-[#5a665f]"}>{pwStrength.checks.lower ? "✓" : "○"} Lowercase</span>
              <span className={pwStrength.checks.digit ? "text-[#14452f] font-semibold" : "text-[#5a665f]"}>{pwStrength.checks.digit ? "✓" : "○"} Number</span>
              <span className={pwStrength.checks.special ? "text-[#14452f] font-semibold" : "text-[#5a665f]"}>{pwStrength.checks.special ? "✓" : "○"} Special char</span>
            </div>
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" className="px-4 py-2 rounded-md text-xs font-semibold bg-[#14452f] hover:bg-[#0e3222] text-white transition cursor-pointer">
            + Create Hashed Account
          </button>
        </div>
      </form>

      {resetTarget && (
        <form onSubmit={handleConfirmReset} className="border border-[#c6922c] rounded-md p-3.5 bg-[#fbf4e4]/60 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-bold text-[#7c5811] mb-1">
              Reset Password for &quot;{resetTarget.username}&quot; ({resetStrength.label})
            </label>
            <input type="password" required value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="Enter new strong password" className={inputClass} />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => { setResetTarget(null); setNewPass(""); }} className="px-3 py-2 rounded-md text-xs font-semibold bg-white border border-[#c8c3b4] cursor-pointer">Cancel</button>
            <button type="submit" className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[#14452f] text-white cursor-pointer">Save New Hash</button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto border border-[#e1ded4] rounded-md">
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            <tr className="bg-[#f0eee7] text-left text-[10px] tracking-[0.06em] text-[#5a665f] border-b border-[#e1ded4]">
              <th className="py-2.5 px-3">USERNAME</th>
              <th className="py-2.5 px-3">PERSONNEL &amp; DESK POST</th>
              <th className="py-2.5 px-3">ROLE</th>
              <th className="py-2.5 px-3">STATUS</th>
              <th className="py-2.5 px-3">LAST LOGIN</th>
              <th className="py-2.5 px-3 text-right">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {staffList.map((u) => {
              const isLocked = u.lockedUntil && new Date(u.lockedUntil).getTime() > Date.now();
              return (
                <tr key={u.id} className="border-b border-[#e1ded4] last:border-b-0">
                  <td className="py-2.5 px-3 font-mono text-xs font-semibold">{u.username}</td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-[#16221c]">{u.fullName}</div>
                    <div className="text-[11px] text-[#5a665f]">{u.deskPost}</div>
                  </td>
                  <td className="py-2.5 px-3">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${u.role === "admin" ? "bg-[#fbf4e4] text-[#7c5811]" : "bg-[#ebf1f6] text-[#355068]"}`}>
                      {u.role === "admin" ? "ADMINISTRATOR" : "RECEPTIONIST"}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    {isLocked ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#fcebeb] text-[#a12626]">LOCKED ({u.failedAttempts} FAILS)</span>
                    ) : u.isActive ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#e8f1ec] text-[#14452f]">ACTIVE</span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#f0eee7] text-[#5a665f]">DISABLED</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-[11.5px] text-[#5a665f] whitespace-nowrap">
                    {u.lastLogin ? new Date(u.lastLogin).toLocaleString([], { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "Never"}
                  </td>
                  <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                    {isLocked && (
                      <button type="button" onClick={() => onUnlockStaff(u.id)} className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[#fdf2e3] text-[#a85c0b] border border-[#ead4a0] cursor-pointer">Unlock</button>
                    )}
                    <button type="button" onClick={() => setResetTarget(u)} className="px-2.5 py-1 rounded-md text-xs font-semibold bg-white border border-[#c8c3b4] hover:bg-[#f0eee7] cursor-pointer">Reset PW</button>
                    {u.id !== currentUserId && (
                      <button type="button" onClick={() => onToggleStatus(u.id)} className={`px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer ${u.isActive ? "bg-white text-[#a12626] border-[#e4b4b4] hover:bg-[#fcebeb]" : "bg-[#e8f1ec] text-[#14452f] border-[#bdd8c9]"}`}>
                        {u.isActive ? "Disable" : "Activate"}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
