"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { formatDisplayDate, getTodayColombo } from "@/lib/dates";

export interface CalendarAttendanceItem {
  id: string;
  sessionDate: string;
  status: "PRESENT" | "ABSENT";
  grade?: number;
  markedBy?: string;
}

export interface CalendarHolidayItem {
  id: string;
  date: string;
  reason: string;
}

interface AttendanceCalendarProps {
  records: CalendarAttendanceItem[];
  holidays: CalendarHolidayItem[];
  enrolledDate: string;
  defaultView?: "year" | "month";
  selectedYear?: number;
  onYearChange?: (year: number) => void;
  showMarkedBy?: boolean;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const SHORT_DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getMonthCalendarCells(year: number, monthIndex: number): (string | null)[] {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay(); // 0 = Sun
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${year}-${pad2(monthIndex + 1)}-${pad2(d)}`);
  }
  return cells;
}

export function AttendanceCalendar({
  records,
  holidays,
  enrolledDate,
  defaultView = "month",
  selectedYear: controlledYear,
  onYearChange,
  showMarkedBy = true,
}: AttendanceCalendarProps) {
  const latestRecordDate = records[0]?.sessionDate ?? null;
  const today = getTodayColombo();

  const initialYear = latestRecordDate
    ? Number(latestRecordDate.slice(0, 4))
    : Number(today.slice(0, 4));
  const initialMonth = latestRecordDate
    ? Number(latestRecordDate.slice(5, 7)) - 1
    : Number(today.slice(5, 7)) - 1;

  const [viewMode, setViewMode] = useState<"year" | "month">(defaultView);
  const [internalYear, setInternalYear] = useState<number>(initialYear);
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number>(initialMonth);
  const [selectedDate, setSelectedDate] = useState<string | null>(latestRecordDate);

  const selectedYear = controlledYear ?? internalYear;
  function updateYear(nextYear: number) {
    if (onYearChange) onYearChange(nextYear);
    else setInternalYear(nextYear);
  }

  const recordByDate = useMemo(() => {
    const map = new Map<string, CalendarAttendanceItem>();
    for (const r of records) {
      map.set(r.sessionDate, r);
    }
    return map;
  }, [records]);

  const holidayByDate = useMemo(() => {
    const map = new Map<string, CalendarHolidayItem>();
    for (const h of holidays) {
      map.set(h.date, h);
    }
    return map;
  }, [holidays]);

  const monthlyStats = useMemo(() => {
    const map = new Map<string, { present: number; absent: number }>();
    for (const r of records) {
      if (r.sessionDate < enrolledDate) continue;
      const ym = r.sessionDate.slice(0, 7);
      const curr = map.get(ym) ?? { present: 0, absent: 0 };
      if (r.status === "PRESENT") curr.present++;
      else curr.absent++;
      map.set(ym, curr);
    }
    return map;
  }, [records, enrolledDate]);

  function getSundayState(iso: string, isSun: boolean) {
    const rec = recordByDate.get(iso);
    if (rec) return { kind: rec.status as "PRESENT" | "ABSENT", rec, hol: null };

    const hol = holidayByDate.get(iso);
    if (hol) return { kind: "HOLIDAY" as const, rec: null, hol };

    // Any unmarked Sunday on/after enrolledDate and on/before today (or latest session) is a Holiday / No Class
    const cutoff = latestRecordDate && latestRecordDate > today ? latestRecordDate : today;
    if (isSun && iso >= enrolledDate && iso <= cutoff) {
      return {
        kind: "HOLIDAY" as const,
        rec: null,
        hol: { id: `auto-${iso}`, date: iso, reason: "Holiday / No Sunday School" },
      };
    }

    return { kind: "NONE" as const, rec: null, hol: null };
  }

  function stepMonth(delta: number) {
    let m = selectedMonthIdx + delta;
    let y = selectedYear;
    if (m < 0) {
      m = 11;
      y--;
    } else if (m > 11) {
      m = 0;
      y++;
    }
    setSelectedMonthIdx(m);
    updateYear(y);
  }

  const selectedState = selectedDate
    ? getSundayState(
        selectedDate,
        new Date(
          Date.UTC(
            Number(selectedDate.slice(0, 4)),
            Number(selectedDate.slice(5, 7)) - 1,
            Number(selectedDate.slice(8, 10))
          )
        ).getUTCDay() === 0
      )
    : null;

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-emerald-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Attendance Calendar View
            </h2>
            <p className="text-xs text-slate-500">
              Tap any Sunday to view details. Unmarked Sundays indicate holidays / no class.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setViewMode("month")}
              className={`rounded-lg px-3 py-1.5 transition ${
                viewMode === "month"
                  ? "bg-[#0f5132] text-white shadow-xs"
                  : "text-slate-600"
              }`}
            >
              Month View
            </button>
            <button
              type="button"
              onClick={() => setViewMode("year")}
              className={`rounded-lg px-3 py-1.5 transition ${
                viewMode === "year"
                  ? "bg-[#0f5132] text-white shadow-xs"
                  : "text-slate-600"
              }`}
            >
              Full Year
            </button>
          </div>

          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => updateYear(selectedYear - 1)}
              className="p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Previous year"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2.5 text-xs font-bold text-slate-900">
              {selectedYear}
            </span>
            <button
              type="button"
              onClick={() => updateYear(selectedYear + 1)}
              className="p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Next year"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Color Legend */}
      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-emerald-600" />
          Present
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-rose-500" />
          Absent
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-indigo-400" />
          Holiday / No Class
        </span>
      </div>

      {/* Selected Sunday Detail Bar */}
      {selectedDate && selectedState && selectedState.kind !== "NONE" && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-900/10 bg-slate-50 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="text-slate-900">
              {formatDisplayDate(selectedDate)}
            </strong>
            {selectedState.rec && (
              <>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-bold ${
                    selectedState.rec.status === "PRESENT"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {selectedState.rec.status === "PRESENT" ? "Present" : "Absent"}
                </span>
                {selectedState.rec.grade && (
                  <span className="text-slate-600">
                    Grade {selectedState.rec.grade}
                  </span>
                )}
                {showMarkedBy && selectedState.rec.markedBy && (
                  <span className="text-slate-500">
                    &middot; Marked by {selectedState.rec.markedBy}
                  </span>
                )}
              </>
            )}
            {selectedState.hol && (
              <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 font-bold text-indigo-800">
                {selectedState.hol.reason}
              </span>
            )}
          </div>
        </div>
      )}

      {/* VIEW 1: FULL 12-MONTH YEAR CALENDAR GRID */}
      {viewMode === "year" ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {MONTH_NAMES.map((monthName, monthIdx) => {
            const cells = getMonthCalendarCells(selectedYear, monthIdx);
            const ym = `${selectedYear}-${pad2(monthIdx + 1)}`;
            const mStat = monthlyStats.get(ym);
            const mTotal = mStat ? mStat.present + mStat.absent : 0;
            const mRate = mTotal > 0 ? Math.round((mStat!.present / mTotal) * 100) : 0;

            return (
              <div
                key={monthName}
                className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3"
              >
                <div className="mb-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMonthIdx(monthIdx);
                      setViewMode("month");
                    }}
                    className="text-xs font-bold text-slate-900 hover:text-emerald-800 hover:underline"
                  >
                    {monthName}
                  </button>
                  {mTotal > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        mRate >= 80
                          ? "bg-emerald-100 text-emerald-800"
                          : mRate >= 50
                          ? "bg-amber-100 text-amber-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {mStat!.present}/{mTotal} ({mRate}%)
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-400">
                  {SHORT_DAYS.map((d) => (
                    <div key={d} className={d === "Su" ? "text-emerald-800" : ""}>
                      {d}
                    </div>
                  ))}
                </div>

                <div className="mt-1 grid grid-cols-7 gap-1 text-center text-[11px]">
                  {cells.map((iso, idx) => {
                    if (!iso) return <div key={`empty-${idx}`} />;
                    const dayNum = Number(iso.slice(8, 10));
                    const isSun = idx % 7 === 0;
                    const state = getSundayState(iso, isSun);
                    const isSelected = selectedDate === iso;

                    let cellClass = "text-slate-400";
                    if (state.kind === "PRESENT") {
                      cellClass =
                        "bg-emerald-600 text-white font-bold hover:bg-emerald-700 cursor-pointer shadow-xs";
                    } else if (state.kind === "ABSENT") {
                      cellClass =
                        "bg-rose-500 text-white font-bold hover:bg-rose-600 cursor-pointer shadow-xs";
                    } else if (state.kind === "HOLIDAY") {
                      cellClass =
                        "bg-indigo-100 text-indigo-800 font-bold hover:bg-indigo-200 cursor-pointer border border-indigo-200";
                    }

                    return (
                      <button
                        key={iso}
                        type="button"
                        disabled={state.kind === "NONE"}
                        onClick={() => setSelectedDate(iso)}
                        title={
                          state.rec
                            ? `${iso}: ${state.rec.status}`
                            : state.hol
                            ? `${iso}: ${state.hol.reason}`
                            : iso
                        }
                        className={`flex h-6 w-full items-center justify-center rounded-md transition ${cellClass} ${
                          isSelected ? "ring-2 ring-slate-900 ring-offset-1" : ""
                        }`}
                      >
                        {dayNum}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* VIEW 2: FULL-SIZE SINGLE MONTH CALENDAR */
        <div className="mt-5">
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <ChevronLeft className="h-4 w-4" />
              Prev
            </button>
            <h3 className="text-base font-bold text-slate-900">
              {MONTH_NAMES[selectedMonthIdx]} {selectedYear}
            </h3>
            <button
              type="button"
              onClick={() => stepMonth(1)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-bold text-slate-500">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div
                key={d}
                className={`py-1 ${d === "Sun" ? "text-emerald-800" : ""}`}
              >
                {d}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1.5">
            {getMonthCalendarCells(selectedYear, selectedMonthIdx).map((iso, idx) => {
              if (!iso) {
                return (
                  <div
                    key={`m-empty-${idx}`}
                    className="h-16 rounded-xl bg-slate-50/40 sm:h-20"
                  />
                );
              }
              const dayNum = Number(iso.slice(8, 10));
              const isSun = idx % 7 === 0;
              const state = getSundayState(iso, isSun);
              const isSelected = selectedDate === iso;

              return (
                <button
                  key={iso}
                  type="button"
                  disabled={state.kind === "NONE"}
                  onClick={() => setSelectedDate(iso)}
                  className={`flex h-16 flex-col items-start justify-between rounded-xl border p-1.5 text-left transition sm:h-20 sm:p-2 ${
                    state.kind === "PRESENT"
                      ? "border-emerald-300 bg-emerald-50 hover:bg-emerald-100 cursor-pointer"
                      : state.kind === "ABSENT"
                      ? "border-rose-300 bg-rose-50 hover:bg-rose-100 cursor-pointer"
                      : state.kind === "HOLIDAY"
                      ? "border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 cursor-pointer"
                      : isSun
                      ? "border-slate-200 bg-slate-50"
                      : "border-slate-100 bg-white"
                  } ${isSelected ? "ring-2 ring-emerald-800" : ""}`}
                >
                  <span
                    className={`text-xs font-bold ${
                      isSun ? "text-slate-900" : "text-slate-400"
                    }`}
                  >
                    {dayNum}
                  </span>
                  {state.kind === "PRESENT" && (
                    <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      Present
                    </span>
                  )}
                  {state.kind === "ABSENT" && (
                    <span className="rounded-md bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      Absent
                    </span>
                  )}
                  {state.kind === "HOLIDAY" && (
                    <span className="max-w-full truncate rounded-md bg-indigo-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      Holiday
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
