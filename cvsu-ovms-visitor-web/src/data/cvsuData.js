export const VISITOR_BOOKINGS_STORAGE_KEY = "cvsu_ovms_visitor_bookings_v2";

export const CVSU_OFFICES = [
  {
    id: "REG",
    name: "Office of the University Registrar",
    building: "Admin Bldg. Ground Floor",
    contact: "Ms. L. Bautista (Registrar II)",
    hours: "Mon–Fri, 8:00 AM – 5:00 PM",
    status: "Peak Queue",
  },
  {
    id: "OSAS",
    name: "Office of Student Affairs & Services (OSAS)",
    building: "Student Union Bldg.",
    contact: "Dr. R. Pangilinan",
    hours: "Mon–Fri, 8:00 AM – 5:00 PM",
    status: "Open",
  },
  {
    id: "ADM",
    name: "Office of Admission & Testing",
    building: "Old Admin Annex",
    contact: "Mr. P. Villanueva",
    hours: "Mon–Fri, 8:00 AM – 5:00 PM",
    status: "Open",
  },
  {
    id: "CEIT",
    name: "CEIT — Dean's Office",
    building: "CEIT Bldg. 2nd Floor",
    contact: "Engr. M. Hernandez",
    hours: "Mon–Fri, 8:00 AM – 5:00 PM",
    status: "Open",
  },
  {
    id: "CASH",
    name: "Cashier & Accounting Office",
    building: "Admin Bldg. Window 1–4",
    contact: "Mrs. C. Magno",
    hours: "Mon–Fri, 8:00 AM – 4:30 PM",
    status: "Peak Queue",
  },
  {
    id: "PRES",
    name: "Office of the University President",
    building: "Admin Bldg. 2nd Floor",
    contact: "Exec. Sec. T. Alcaraz",
    hours: "Mon–Fri, 8:00 AM – 5:00 PM",
    status: "Open",
  },
  {
    id: "CSO",
    name: "Civil Security & Campus Safety Office",
    building: "Main Gatehouse",
    contact: "Chief D. Ramos",
    hours: "24/7 Campus Gate Operations",
    status: "Open",
  },
];

export const VISITOR_CATEGORIES = [
  "Parent / Guardian",
  "Prospective Student",
  "Alumni",
  "Vendor / Delivery",
  "Official / CHED / Accreditor",
  "Guest Lecturer / Partner",
];

export const ID_TYPES = [
  "PhilSys National ID",
  "Driver's License",
  "UMID / SSS / GSIS",
  "Passport",
  "PRC / Gov Employee ID",
  "School / Company ID",
];

export const TIME_SLOTS = [
  "08:30",
  "09:00",
  "10:00",
  "11:00",
  "13:30",
  "14:00",
  "14:45",
  "15:30",
  "16:00",
];

export const QUICK_PURPOSES = [
  { label: "TOR / Diploma", value: "Transcript / Diploma Claiming" },
  { label: "Admission Inquiry", value: "Admission & Entrance Exam Inquiry" },
  { label: "Cashier / Payment", value: "Tuition / Assessment Payment" },
  { label: "Dean Consultation", value: "Student Consultation / Dean's Office" },
  { label: "Delivery", value: "Supply / Equipment Delivery" },
];

export function getTodayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function maskId(val) {
  const clean = String(val || "").trim();
  if (!clean) return "—";
  if (clean.includes("•")) return clean;
  if (clean.length <= 4) return clean;
  return `••••${clean.slice(-4)}`;
}

export function maskPhone(val) {
  const clean = String(val || "").trim();
  if (!clean) return "—";
  if (clean.includes("•")) return clean;
  if (clean.length <= 4) return "••••";
  return `${clean.slice(0, 4)}-•••-${clean.slice(-4)}`;
}

export function bookingStatusLabel(status) {
  switch (status) {
    case "scheduled":
      return "PRE-REGISTERED";
    case "checked_in":
      return "ON CAMPUS";
    case "checked_out":
      return "VISIT COMPLETED";
    case "denied":
      return "ENTRY DENIED";
    case "cancelled":
      return "CANCELLED";
    default:
      return String(status || "PRE-REGISTERED").toUpperCase();
  }
}

export function getInitialDemoBookings() {
  return [
    {
      id: "EXP-301",
      visitorUsername: "visitor.santos",
      name: "Maria Clara Santos",
      org: "Parent of BSIT 3-3 Student",
      phone: "0917-555-0148",
      category: "Parent / Guardian",
      idType: "PhilSys National ID",
      idNumber: "PHL-4821",
      office: "Office of the University Registrar",
      host: "Ms. L. Bautista (Registrar II)",
      visitDate: getTodayISO(),
      scheduledTime: "14:00",
      purpose: "Transcript / Diploma Claiming",
      escort: false,
      status: "scheduled",
      createdAt: new Date().toISOString(),
      integrityValid: true,
      integrityHash: "a84c91f20e7b",
    },
  ];
}
