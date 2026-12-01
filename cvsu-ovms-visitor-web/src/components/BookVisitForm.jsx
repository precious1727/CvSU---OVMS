import { useEffect, useState } from "react";
import {
  CVSU_OFFICES,
  ID_TYPES,
  QUICK_PURPOSES,
  TIME_SLOTS,
  VISITOR_CATEGORIES,
  getTodayISO,
} from "../data/cvsuData";
import { validateBookingForm } from "../utils/validation";

const INITIAL_FORM = (user, preSelectedOffice) => ({
  name: user?.fullName || "",
  org: user?.org || "",
  phone: user?.phone || "",
  category: VISITOR_CATEGORIES[0],
  idType: ID_TYPES[0],
  idNumber: "",
  office: preSelectedOffice || CVSU_OFFICES[0].name,
  host: "",
  visitDate: getTodayISO(),
  scheduledTime: "14:00",
  purpose: "",
  escort: false,
  privacyConsent: false,
});

export default function BookVisitForm({
  currentUser,
  offices,
  preSelectedOffice,
  onClearPreSelectedOffice,
  onSubmitBooking,
  isSubmitting,
}) {
  const officeList = offices && offices.length > 0 ? offices : CVSU_OFFICES;
  const [form, setForm] = useState(() => INITIAL_FORM(currentUser, preSelectedOffice));
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (preSelectedOffice) {
      setForm((prev) => ({ ...prev, office: preSelectedOffice }));
      if (onClearPreSelectedOffice) onClearPreSelectedOffice();
    }
  }, [preSelectedOffice, onClearPreSelectedOffice]);

  const updateField = (key, val) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    if (errors[key]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateBookingForm(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    const ok = await onSubmitBooking(form);
    if (ok) {
      setForm(INITIAL_FORM(currentUser, null));
      setErrors({});
    }
  };

  const selectedOfficeObj = officeList.find((o) => o.name === form.office);
  const inputClass =
    "w-full px-3 py-2 border border-[#c8c3b4] rounded-md text-[13px] bg-white focus:outline-none focus:border-[#14452f] focus:ring-2 focus:ring-[#14452f]/10";

  return (
    <div className="space-y-4">
      <div>
        <h2 className="m-0 text-base font-bold text-[#16221c]">
          Schedule a Campus Visit Online
        </h2>
        <p className="m-0 text-xs text-[#5a665f] mt-0.5">
          Pre-register ahead of time. Submitted appointments appear directly in the CvSU Staff
          &amp; Admin Dashboard for expedited check-in.
        </p>
      </div>

      {Object.keys(errors).length > 0 && (
        <div
          role="alert"
          className="bg-[#fcebeb] border border-[#e4b4b4] text-[#a12626] px-4 py-3 rounded-md text-xs"
        >
          <strong className="block mb-1">
            Input Validation Error — Please correct the following:
          </strong>
          <ul className="m-0 pl-4 list-disc space-y-0.5">
            {Object.values(errors).map((msg, i) => (
              <li key={i}>{msg}</li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {/* Column 1: Visitor Identity */}
          <div className="border border-[#e1ded4] rounded-lg p-4 bg-[#fcfcfa] space-y-3.5">
            <div className="text-[11px] font-bold tracking-[0.05em] text-[#14452f] uppercase pb-2 border-b border-[#e1ded4]">
              1. Visitor Identity &amp; Valid ID
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => updateField("name", e.target.value)}
                placeholder="e.g., Maria Clara Santos"
                className={inputClass}
              />
              {errors.name && <p className="text-[11px] text-[#a12626] mt-1 mb-0">{errors.name}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Affiliation / School / Company *
                </label>
                <input
                  type="text"
                  required
                  value={form.org}
                  onChange={(e) => updateField("org", e.target.value)}
                  placeholder="e.g., Parent of BSIT-3B"
                  className={inputClass}
                />
                {errors.org && <p className="text-[11px] text-[#a12626] mt-1 mb-0">{errors.org}</p>}
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Mobile Number</label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => updateField("phone", e.target.value)}
                  placeholder="0917-555-0148"
                  className={inputClass}
                />
                {errors.phone && (
                  <p className="text-[11px] text-[#a12626] mt-1 mb-0">{errors.phone}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Visitor Category *</label>
                <select
                  value={form.category}
                  onChange={(e) => updateField("category", e.target.value)}
                  className={inputClass}
                >
                  {VISITOR_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Valid ID to Present *</label>
                <select
                  value={form.idType}
                  onChange={(e) => updateField("idType", e.target.value)}
                  className={inputClass}
                >
                  {ID_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                ID Reference (Last 4 Digits / Code) *
              </label>
              <input
                type="text"
                required
                value={form.idNumber}
                onChange={(e) => updateField("idNumber", e.target.value)}
                placeholder="e.g., PHL-4821 (Automatically masked for privacy)"
                className={inputClass}
              />
              {errors.idNumber && (
                <p className="text-[11px] text-[#a12626] mt-1 mb-0">{errors.idNumber}</p>
              )}
            </div>
          </div>

          {/* Column 2: Office Routing & Appointment Time */}
          <div className="border border-[#e1ded4] rounded-lg p-4 bg-[#fcfcfa] space-y-3.5">
            <div className="text-[11px] font-bold tracking-[0.05em] text-[#14452f] uppercase pb-2 border-b border-[#e1ded4]">
              2. Campus Office Routing &amp; Schedule
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Destination CvSU Office *</label>
              <select
                value={form.office}
                onChange={(e) => updateField("office", e.target.value)}
                className={inputClass}
              >
                {officeList.map((o) => (
                  <option key={o.id} value={o.name}>
                    {o.name} ({o.status})
                  </option>
                ))}
              </select>
              {selectedOfficeObj && (
                <p className="text-[11px] text-[#14452f] font-medium mt-1 mb-0">
                  Location: {selectedOfficeObj.building} &bull; {selectedOfficeObj.hours}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Personnel / Officer to Visit *
              </label>
              <input
                type="text"
                required
                value={form.host}
                onChange={(e) => updateField("host", e.target.value)}
                placeholder={`e.g., ${selectedOfficeObj?.contact || "Dr. R. Pangilinan"}`}
                className={inputClass}
              />
              {errors.host && <p className="text-[11px] text-[#a12626] mt-1 mb-0">{errors.host}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Visit Date *</label>
                <input
                  type="date"
                  required
                  min={getTodayISO()}
                  value={form.visitDate}
                  onChange={(e) => updateField("visitDate", e.target.value)}
                  className={inputClass}
                />
                {errors.visitDate && (
                  <p className="text-[11px] text-[#a12626] mt-1 mb-0">{errors.visitDate}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Expected Arrival Time *</label>
                <select
                  value={form.scheduledTime}
                  onChange={(e) => updateField("scheduledTime", e.target.value)}
                  className={inputClass}
                >
                  {TIME_SLOTS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Official Purpose / Transaction *
              </label>
              <input
                type="text"
                required
                value={form.purpose}
                onChange={(e) => updateField("purpose", e.target.value)}
                placeholder="e.g., Request Official Transcript of Records (TOR)"
                className={inputClass}
              />
              {errors.purpose && (
                <p className="text-[11px] text-[#a12626] mt-1 mb-0">{errors.purpose}</p>
              )}
              <div className="flex flex-wrap gap-1.5 mt-2">
                {QUICK_PURPOSES.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => updateField("purpose", chip.value)}
                    className="bg-[#f0eee7] hover:bg-[#e8f1ec] hover:text-[#14452f] border border-[#e1ded4] hover:border-[#b7d2c2] text-[#5a665f] text-[11px] font-semibold px-2.5 py-1 rounded-full transition cursor-pointer"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 border border-[#e1ded4] rounded-md bg-white cursor-pointer">
              <input
                type="checkbox"
                checked={form.escort}
                onChange={(e) => updateField("escort", e.target.checked)}
                className="mt-1 accent-[#14452f]"
              />
              <div>
                <strong className="block text-xs text-[#16221c]">
                  Request Campus Escort / Accessibility Assistance
                </strong>
                <span className="text-[11px] text-[#5a665f]">
                  Recommended for laboratory visits or mobility assistance.
                </span>
              </div>
            </label>
          </div>
        </div>

        {/* RA 10173 Data Privacy Consent Box */}
        <label className="flex items-start gap-3 p-3.5 rounded-lg bg-[#fbf4e4]/70 border border-[#ead4a0] cursor-pointer">
          <input
            type="checkbox"
            checked={form.privacyConsent}
            onChange={(e) => updateField("privacyConsent", e.target.checked)}
            className="mt-1 accent-[#14452f]"
          />
          <div className="text-xs text-[#16221c] leading-relaxed">
            <strong className="text-[#7c5811] block mb-0.5">
              Data Privacy Consent (Philippine Data Privacy Act of 2012 — RA 10173) *
            </strong>
            I authorize Cavite State University to record my appointment details for campus
            monitoring. My ID reference and contact details remain masked and restricted to
            authorized office personnel.
          </div>
        </label>
        {errors.privacyConsent && (
          <p className="text-[11.5px] text-[#a12626] m-0">{errors.privacyConsent}</p>
        )}

        <div className="pt-3 border-t border-[#e1ded4] flex flex-wrap justify-end gap-3">
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full sm:w-auto px-5 py-2.5 rounded-md text-xs font-bold bg-[#14452f] hover:bg-[#0e3222] disabled:opacity-60 text-white transition cursor-pointer"
          >
            {isSubmitting ? "Submitting Appointment..." : "Submit Online Pre-Registration"}
          </button>
        </div>
      </form>
    </div>
  );
}
