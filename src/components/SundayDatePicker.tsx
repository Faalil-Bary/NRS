"use client";

import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import {
  addDays,
  formatDisplayDate,
  getMostRecentSunday,
  isSunday,
} from "@/lib/dates";

interface SundayDatePickerProps {
  value: string;
  onChange: (date: string) => void;
  /** Optional upper bound (YYYY-MM-DD); prevents stepping or picking dates after maxDate (used for Teachers) */
  maxDate?: string;
}

export function SundayDatePicker({
  value,
  onChange,
  maxDate,
}: SundayDatePickerProps) {
  const latestSunday = getMostRecentSunday();
  const isLatest = value === latestSunday;
  const sundayCheck = isSunday(value);
  const nextWeekDate = addDays(value, 7);
  const nextDisabled = Boolean(maxDate && nextWeekDate > maxDate);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center rounded-xl border border-emerald-900/15 bg-white shadow-xs">
        <button
          type="button"
          onClick={() => onChange(addDays(value, -7))}
          className="flex h-10 w-10 items-center justify-center rounded-l-xl text-slate-600 transition hover:bg-emerald-50 hover:text-emerald-900"
          title="Previous Sunday"
          aria-label="Previous Sunday"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <label className="relative flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-semibold text-slate-800">
          <Calendar className="h-4 w-4 text-emerald-700" />
          <span>{formatDisplayDate(value)}</span>
          <input
            type="date"
            value={value}
            max={maxDate}
            onChange={(e) => {
              if (!e.target.value) return;
              if (maxDate && e.target.value > maxDate) return;
              onChange(e.target.value);
            }}
            className="absolute inset-0 cursor-pointer opacity-0"
            aria-label="Select date"
          />
        </label>

        <button
          type="button"
          disabled={nextDisabled}
          onClick={() => !nextDisabled && onChange(nextWeekDate)}
          className={`flex h-10 w-10 items-center justify-center rounded-r-xl transition ${
            nextDisabled
              ? "cursor-not-allowed text-slate-300"
              : "text-slate-600 hover:bg-emerald-50 hover:text-emerald-900"
          }`}
          title={nextDisabled ? "Future weeks are locked" : "Next Sunday"}
          aria-label="Next Sunday"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {!isLatest && (
        <button
          type="button"
          onClick={() => onChange(latestSunday)}
          className="rounded-lg border border-emerald-700/20 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
        >
          This Week&apos;s Sunday
        </button>
      )}

      {!sundayCheck && (
        <span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
          Special session (not a Sunday)
        </span>
      )}
    </div>
  );
}
