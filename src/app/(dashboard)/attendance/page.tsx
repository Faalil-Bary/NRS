"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CalendarOff,
  Check,
  CheckCheck,
  Lock,
  Save,
  Search,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import Link from "next/link";
import { SundayDatePicker } from "@/components/SundayDatePicker";
import { MediumBadge } from "@/components/MediumBadge";
import {
  GRADES,
  MEDIUM_LABELS,
  MEDIUMS,
  formatClassLabel,
  type Medium,
} from "@/lib/constants";
import { getMostRecentSunday } from "@/lib/dates";
import type { SessionUser } from "@/lib/auth";

interface RosterStudent {
  id: string;
  admissionNo: string;
  fullName: string;
  parentName: string;
  parentPhone: string;
  address: string | null;
  status: "PRESENT" | "ABSENT" | null;
  priorConsecutiveAbsences: number;
}

function AttendanceMarkingInner() {
  const searchParams = useSearchParams();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [grade, setGrade] = useState<number>(() => {
    const g = Number(searchParams.get("grade"));
    return Number.isInteger(g) && g >= 1 && g <= 11 ? g : 1;
  });
  const [medium, setMedium] = useState<Medium>(() => {
    const m = searchParams.get("medium")?.toUpperCase() as Medium | undefined;
    return m && MEDIUMS.includes(m) ? m : "ENGLISH";
  });
  const [sessionDate, setSessionDate] = useState<string>(
    () => searchParams.get("date") || getMostRecentSunday()
  );

  const [currentWeekSunday, setCurrentWeekSunday] = useState<string>(() =>
    getMostRecentSunday()
  );
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [isFutureBlocked, setIsFutureBlocked] = useState(false);
  const [readOnlyReason, setReadOnlyReason] = useState<string | null>(null);

  const [students, setStudents] = useState<RosterStudent[]>([]);
  const [holiday, setHoliday] = useState<{
    id: string;
    date: string;
    reason: string;
  } | null>(null);
  const [statuses, setStatuses] = useState<Record<string, "PRESENT" | "ABSENT">>({});
  const [alreadyMarked, setAlreadyMarked] = useState(false);
  const [lastMarkedBy, setLastMarkedBy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );
  const [dirty, setDirty] = useState(false);

  // Load current user so teachers auto-select their assigned class and snap future dates to this week
  useEffect(() => {
    async function loadMe() {
      const res = await fetch("/api/auth/me");
      if (res.ok) {
        const data = await res.json();
        const u: SessionUser = data.user;
        setUser(u);
        if (u.role === "TEACHER") {
          const thisSunday = getMostRecentSunday();
          setSessionDate((prev) => (prev > thisSunday ? thisSunday : prev));
          if (u.assignments.length > 0) {
            const urlGrade = Number(searchParams.get("grade"));
            const urlMedium = searchParams.get("medium")?.toUpperCase();
            const hasUrlMatch = u.assignments.some(
              (a) => a.grade === urlGrade && a.medium === urlMedium
            );
            if (!hasUrlMatch) {
              setGrade(u.assignments[0].grade);
              setMedium(u.assignments[0].medium);
            }
          }
        }
      }
    }
    loadMe();
  }, [searchParams]);

  const loadRoster = useCallback(async () => {
    setLoading(true);
    setToast(null);
    try {
      const res = await fetch(
        `/api/attendance?grade=${grade}&medium=${medium}&date=${encodeURIComponent(
          sessionDate
        )}`
      );
      const data = await res.json();
      if (!res.ok) {
        setStudents([]);
        setHoliday(null);
        setStatuses({});
        setToast({ type: "error", text: data.error || "Unable to load class roster." });
        return;
      }

      if (data.currentWeekSunday) setCurrentWeekSunday(data.currentWeekSunday);
      setIsReadOnly(Boolean(data.isReadOnly));
      setIsFutureBlocked(Boolean(data.isFutureBlocked));
      setReadOnlyReason(data.readOnlyReason ?? null);
      setHoliday(data.holiday ?? null);
      setStudents(data.students ?? []);
      setAlreadyMarked(Boolean(data.alreadyMarked));
      setLastMarkedBy(data.lastMarkedBy ?? null);

      const initial: Record<string, "PRESENT" | "ABSENT"> = {};
      for (const s of (data.students ?? []) as RosterStudent[]) {
        if (s.status) {
          initial[s.id] = s.status;
        } else if (!data.isReadOnly) {
          // Only default unmarked students to PRESENT when editable
          initial[s.id] = "PRESENT";
        }
      }
      setStatuses(initial);
      setDirty(!data.isReadOnly && !data.alreadyMarked && (data.students?.length ?? 0) > 0);
    } catch {
      setToast({ type: "error", text: "Network error loading roster." });
    } finally {
      setLoading(false);
    }
  }, [grade, medium, sessionDate]);

  useEffect(() => {
    if (!user) return;
    if (
      user.role === "TEACHER" &&
      !user.assignments.some((a) => a.grade === grade && a.medium === medium)
    ) {
      return;
    }
    loadRoster();
  }, [user, grade, medium, sessionDate, loadRoster]);

  function setStudentStatus(studentId: string, status: "PRESENT" | "ABSENT") {
    if (isReadOnly) return;
    setStatuses((prev) => ({ ...prev, [studentId]: status }));
    setDirty(true);
  }

  function markAll(status: "PRESENT" | "ABSENT") {
    if (isReadOnly) return;
    const next: Record<string, "PRESENT" | "ABSENT"> = {};
    for (const s of students) {
      next[s.id] = status;
    }
    setStatuses(next);
    setDirty(true);
  }

  async function handleSave() {
    if (students.length === 0 || isReadOnly) return;
    setSaving(true);
    setToast(null);
    try {
      const records = students.map((s) => ({
        studentId: s.id,
        status: statuses[s.id] ?? "PRESENT",
      }));
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grade, medium, sessionDate, records }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "error", text: data.error || "Failed to save attendance." });
        return;
      }
      setAlreadyMarked(true);
      setDirty(false);

      let sheetsNote = "";
      if (data.sheetsSync?.attempted) {
        sheetsNote = data.sheetsSync.ok
          ? " · Updated Google Sheet!"
          : " · Saved to DB (Google Sheet sync failed — check Backup page)";
      }

      setToast({
        type: "success",
        text: `Saved ${formatClassLabel(grade, medium)}: ${data.presentCount} Present, ${data.absentCount} Absent${sheetsNote}`,
      });
    } catch {
      setToast({ type: "error", text: "Network error while saving." });
    } finally {
      setSaving(false);
    }
  }

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.admissionNo.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q)
    );
  }, [students, search]);

  const presentCount = useMemo(
    () =>
      students.filter((s) =>
        isReadOnly
          ? statuses[s.id] === "PRESENT"
          : (statuses[s.id] ?? "PRESENT") === "PRESENT"
      ).length,
    [students, statuses, isReadOnly]
  );
  const absentCount = useMemo(
    () =>
      students.filter((s) =>
        isReadOnly
          ? statuses[s.id] === "ABSENT"
          : (statuses[s.id] ?? "PRESENT") === "ABSENT"
      ).length,
    [students, statuses, isReadOnly]
  );

  const isTeacher = user?.role === "TEACHER";

  return (
    <div className="space-y-5 pb-24">
      {/* Page Title & Sunday Picker */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Mark Sunday Attendance
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {isTeacher
              ? "Mark attendance for this week's Sunday. Previous weeks are view-only."
              : "Tap Present or Absent for each student, then save."}
          </p>
        </div>
        <SundayDatePicker
          value={sessionDate}
          onChange={setSessionDate}
          maxDate={isTeacher ? currentWeekSunday : undefined}
        />
      </div>

      {/* Class Selector */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        {isTeacher ? (
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Your Assigned Classes
            </p>
            {user.assignments.length === 0 ? (
              <p className="text-sm text-amber-700">
                No classes have been assigned to your account yet. Please contact the Principal/Admin.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {user.assignments.map((a) => {
                  const selected = a.grade === grade && a.medium === medium;
                  return (
                    <button
                      key={`${a.grade}-${a.medium}`}
                      type="button"
                      onClick={() => {
                        setGrade(a.grade);
                        setMedium(a.medium);
                      }}
                      className={`rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
                        selected
                          ? "border-[#0f5132] bg-[#0f5132] text-white shadow-xs"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-400"
                      }`}
                    >
                      {formatClassLabel(a.grade, a.medium)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Grade (1–11)
              </label>
              <select
                value={grade}
                onChange={(e) => setGrade(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-600"
              >
                {GRADES.map((g) => (
                  <option key={g} value={g}>
                    Grade {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Medium
              </label>
              <div className="grid grid-cols-3 gap-2">
                {MEDIUMS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMedium(m)}
                    className={`rounded-xl border py-2.5 text-xs font-bold transition sm:text-sm ${
                      medium === m
                        ? "border-[#0f5132] bg-[#0f5132] text-white shadow-xs"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-400"
                    }`}
                  >
                    {MEDIUM_LABELS[m]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Read-Only Banner for Teachers viewing Previous Weeks */}
      {isReadOnly && !isFutureBlocked && readOnlyReason && (
        <div className="flex flex-col gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-amber-950 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-sm">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>{readOnlyReason}</span>
          </div>
          <button
            type="button"
            onClick={() => setSessionDate(currentWeekSunday)}
            className="shrink-0 self-start rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700 sm:self-auto"
          >
            Go to This Week&apos;s Sunday
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCheck className="h-4 w-4 shrink-0 text-emerald-700" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Future Week Locked Screen for Teachers */}
      {isFutureBlocked ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-lg font-bold text-slate-900">
            Future Weeks Are Locked
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            {readOnlyReason}
          </p>
          <button
            type="button"
            onClick={() => setSessionDate(currentWeekSunday)}
            className="mt-4 inline-flex items-center rounded-xl bg-[#0f5132] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#0b3d25]"
          >
            Open This Week&apos;s Sunday
          </button>
        </div>
      ) : holiday ? (
        /* Holiday Notice */
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-6 text-center text-indigo-950">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700">
            <CalendarOff className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-lg font-bold">
            School Holiday: {holiday.reason}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-indigo-900/80">
            Attendance marking is closed for this date because it has been declared a holiday by the administration. Student attendance percentages are not affected.
          </p>
          {!isTeacher && (
            <div className="mt-4">
              <Link
                href="/holidays"
                className="inline-flex items-center rounded-xl border border-indigo-300 bg-white px-4 py-2 text-xs font-bold text-indigo-900 hover:bg-indigo-100"
              >
                Manage Sunday Holidays
              </Link>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Summary & Quick Controls */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-bold text-slate-900">
                  Grade {grade}
                </h2>
                <MediumBadge medium={medium} />
                {isReadOnly && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    <Lock className="h-3 w-3" />
                    Read-Only
                  </span>
                )}
                {alreadyMarked ? (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                    Marked{lastMarkedBy ? ` by ${lastMarkedBy.split(" ")[0]}` : ""}
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                    {isReadOnly ? "Not Marked" : "Not Saved Yet"}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 text-sm font-semibold">
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <UserCheck className="h-4 w-4" />
                  {presentCount} Present
                </span>
                <span className="inline-flex items-center gap-1 text-rose-600">
                  <UserX className="h-4 w-4" />
                  {absentCount} Absent
                </span>
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter students in this class..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              {!isReadOnly && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => markAll("PRESENT")}
                    className="flex-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 sm:flex-none"
                  >
                    Mark All Present
                  </button>
                  <button
                    type="button"
                    onClick={() => markAll("ABSENT")}
                    className="flex-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 sm:flex-none"
                  >
                    Mark All Absent
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Student Roll List */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            {loading ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-slate-500">
                {students.length === 0
                  ? `No active students enrolled in ${formatClassLabel(grade, medium)} on or before ${sessionDate}.`
                  : "No students match your search."}
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {filteredStudents.map((student, idx) => {
                  const savedOrCurrent = isReadOnly
                    ? statuses[student.id] ?? null
                    : statuses[student.id] ?? "PRESENT";
                  const isPresent = savedOrCurrent === "PRESENT";
                  const isAbsent = savedOrCurrent === "ABSENT";

                  return (
                    <li
                      key={student.id}
                      className={`flex flex-col gap-3 px-4 py-3.5 transition sm:flex-row sm:items-center sm:justify-between ${
                        isAbsent ? "bg-rose-50/40" : "hover:bg-slate-50/60"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
                            {idx + 1}
                          </span>
                          <Link
                            href={`/students/${student.id}`}
                            target="_blank"
                            className="truncate text-sm font-bold text-slate-900 transition hover:text-emerald-800 hover:underline sm:text-base"
                            title="Open student's attendance calendar"
                          >
                            {student.fullName}
                          </Link>
                          <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                            {student.admissionNo}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 pl-8 text-xs text-slate-500">
                          <span>Parent: {student.parentName}</span>
                          {student.priorConsecutiveAbsences >= 1 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                              Missed last {student.priorConsecutiveAbsences} Sunday
                              {student.priorConsecutiveAbsences > 1 ? "s" : ""}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Read-only pill vs editable Present / Absent buttons */}
                      {isReadOnly ? (
                        <div className="pl-8 sm:pl-0">
                          {isPresent ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3.5 py-1.5 text-xs font-bold text-emerald-800">
                              <Check className="h-3.5 w-3.5" />
                              Present
                            </span>
                          ) : isAbsent ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-3.5 py-1.5 text-xs font-bold text-rose-800">
                              <X className="h-3.5 w-3.5" />
                              Absent
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-slate-100 px-3.5 py-1.5 text-xs font-semibold text-slate-500">
                              Not Marked
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2 pl-8 sm:w-56 sm:pl-0">
                          <button
                            type="button"
                            onClick={() => setStudentStatus(student.id, "PRESENT")}
                            className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-sm font-bold transition active:scale-[0.98] ${
                              isPresent
                                ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                                : "border-slate-200 bg-white text-slate-600 hover:border-emerald-300"
                            }`}
                          >
                            <Check className="h-4 w-4" />
                            <span>Present</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setStudentStatus(student.id, "ABSENT")}
                            className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-sm font-bold transition active:scale-[0.98] ${
                              isAbsent
                                ? "border-rose-600 bg-rose-600 text-white shadow-xs"
                                : "border-slate-200 bg-white text-slate-600 hover:border-rose-300"
                            }`}
                          >
                            <X className="h-4 w-4" />
                            <span>Absent</span>
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Sticky Bottom Save Bar (Hidden in Read-Only Mode) */}
          {students.length > 0 && !isReadOnly && (
            <div className="fixed inset-x-0 bottom-16 z-20 px-4 lg:bottom-6 lg:left-64">
              <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 rounded-2xl border border-emerald-950/15 bg-white/95 px-4 py-3 shadow-xl backdrop-blur-md">
                <div className="text-xs sm:text-sm">
                  <p className="font-bold text-slate-900">
                    {presentCount} Present &middot; {absentCount} Absent
                  </p>
                  <p className="text-slate-500">
                    {dirty
                      ? "Unsaved changes"
                      : alreadyMarked
                      ? "Attendance is saved"
                      : "Ready to save"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0f5132] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#0b3d25] active:scale-[0.98] disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  <span>
                    {saving
                      ? "Saving..."
                      : alreadyMarked
                      ? "Update Attendance"
                      : "Save Attendance"}
                  </span>
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function AttendancePage() {
  return (
    <Suspense
      fallback={<div className="h-48 animate-pulse rounded-2xl bg-white/60" />}
    >
      <AttendanceMarkingInner />
    </Suspense>
  );
}
