export const SCHOOL_INFO = {
  name: "Nabaviyyah Religious School",
  shortName: "NRS Dadalla",
  location: "Dadalla, Galle",
  subtitle: "Sunday Islamic School Attendance System",
} as const;

export const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
export type Grade = (typeof GRADES)[number];

export const MEDIUMS = ["ENGLISH", "SINHALA", "TAMIL"] as const;
export type Medium = (typeof MEDIUMS)[number];

export const MEDIUM_LABELS: Record<Medium, string> = {
  ENGLISH: "English",
  SINHALA: "Sinhala",
  TAMIL: "Tamil",
};

export const ATTENDANCE_STATUSES = ["PRESENT", "ABSENT"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const USER_ROLES = ["ADMIN", "TEACHER"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export function normalizeMedium(input: string): Medium | null {
  const cleaned = input.trim().toUpperCase();
  if (cleaned === "ENGLISH" || cleaned === "ENG" || cleaned === "E") return "ENGLISH";
  if (cleaned === "SINHALA" || cleaned === "SIN" || cleaned === "S") return "SINHALA";
  if (cleaned === "TAMIL" || cleaned === "TAM" || cleaned === "T") return "TAMIL";
  return null;
}

export function normalizeGrade(input: string | number): Grade | null {
  const str = String(input).trim().replace(/^grade\s*/i, "");
  const num = Number.parseInt(str, 10);
  if (Number.isInteger(num) && num >= 1 && num <= 11) {
    return num as Grade;
  }
  return null;
}

export function formatClassLabel(grade: number, medium: string): string {
  const label = MEDIUM_LABELS[medium as Medium] ?? medium;
  return `Grade ${grade} – ${label}`;
}

export function formatWhatsAppNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 10) {
    return `94${digits.slice(1)}`;
  }
  if (digits.startsWith("94")) {
    return digits;
  }
  return digits;
}
