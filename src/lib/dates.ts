/**
 * All attendance dates are stored as canonical YYYY-MM-DD strings
 * representing Sri Lanka (Asia/Colombo) calendar dates, avoiding UTC off-by-one shifts.
 */

export function getTodayColombo(): string {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now); // YYYY-MM-DD
}

export function parseDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatDateStr(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isSunday(dateStr: string): boolean {
  return parseDateStr(dateStr).getUTCDay() === 0;
}

/**
 * Returns the most recent Sunday on or before the given YYYY-MM-DD date.
 */
export function getMostRecentSunday(fromDateStr?: string): string {
  const base = parseDateStr(fromDateStr ?? getTodayColombo());
  const day = base.getUTCDay(); // 0 = Sunday
  base.setUTCDate(base.getUTCDate() - day);
  return formatDateStr(base);
}

/**
 * Returns a date shifted by `days` (positive or negative).
 */
export function addDays(dateStr: string, days: number): string {
  const d = parseDateStr(dateStr);
  d.setUTCDate(d.getUTCDate() + days);
  return formatDateStr(d);
}

/**
 * Returns an array of recent Sundays (newest first).
 */
export function getRecentSundays(count: number, fromDateStr?: string): string[] {
  const latest = getMostRecentSunday(fromDateStr);
  const result: string[] = [];
  for (let i = 0; i < count; i++) {
    result.push(addDays(latest, -7 * i));
  }
  return result;
}

export function formatDisplayDate(dateStr: string): string {
  const d = parseDateStr(dateStr);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatShortDate(dateStr: string): string {
  const d = parseDateStr(dateStr);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
  }).format(d);
}

export function calculateAge(dobStr?: string | null): number | null {
  if (!dobStr || !/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return null;
  const dob = parseDateStr(dobStr);
  const today = parseDateStr(getTodayColombo());
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = today.getUTCMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getUTCDate() < dob.getUTCDate())) {
    age--;
  }
  return age >= 0 && age < 100 ? age : null;
}

export function getMonthRange(yearMonth?: string): { from: string; to: string } {
  const today = getTodayColombo();
  const ym = yearMonth && /^\d{4}-\d{2}$/.test(yearMonth) ? yearMonth : today.slice(0, 7);
  const [y, m] = ym.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const last = new Date(Date.UTC(y, m, 0));
  return { from: formatDateStr(first), to: formatDateStr(last) };
}
