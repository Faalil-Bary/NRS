"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpenCheck,
  Calendar,
  CalendarOff,
  CheckCircle2,
  GraduationCap,
  Hash,
  LogOut,
  Phone,
  ShieldCheck,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { MediumBadge } from "@/components/MediumBadge";
import { AttendanceCalendar } from "@/components/AttendanceCalendar";
import { SCHOOL_INFO } from "@/lib/constants";
import { formatDisplayDate } from "@/lib/dates";

interface ChildAttendance {
  id: string;
  admissionNo: string;
  fullName: string;
  grade: number;
  medium: string;
  dateOfBirth: string | null;
  address: string | null;
  enrolledDate: string;
  teachers: { name: string; phone: string | null }[];
  summary: {
    presentCount: number;
    absentCount: number;
    totalSessions: number;
    attendanceRate: number | null;
    consecutiveAbsences: number;
  };
  monthlySummary: {
    month: string;
    present: number;
    absent: number;
    total: number;
    rate: number;
  }[];
  history: {
    id: string;
    sessionDate: string;
    status: "PRESENT" | "ABSENT";
    markedBy: string;
  }[];
}

interface ParentData {
  parentName: string;
  parentPhone: string;
  holidays: { id: string; date: string; reason: string }[];
  children: ChildAttendance[];
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 1));
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(d);
}

export default function ParentPortalPage() {
  const [checkingSession, setCheckingSession] = useState(true);
  const [data, setData] = useState<ParentData | null>(null);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>("ALL");

  // Verification form state
  const [parentPhone, setParentPhone] = useState("");
  const [verifyBy, setVerifyBy] = useState<"admission" | "dob">("admission");
  const [admissionNo, setAdmissionNo] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadParentAttendance = useCallback(async () => {
    try {
      const res = await fetch("/api/parent/attendance");
      if (res.ok) {
        const payload: ParentData = await res.json();
        setData(payload);
        if (payload.children.length > 0) {
          setSelectedChildId((prev) =>
            prev && payload.children.some((c) => c.id === prev)
              ? prev
              : payload.children[0].id
          );
        }
      } else {
        setData(null);
      }
    } finally {
      setCheckingSession(false);
    }
  }, []);

  useEffect(() => {
    loadParentAttendance();
  }, [loadParentAttendance]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/parent/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parentPhone,
          admissionNo: verifyBy === "admission" ? admissionNo : undefined,
          dateOfBirth: verifyBy === "dob" ? dateOfBirth : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Verification failed.");
        return;
      }
      await loadParentAttendance();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/parent/logout", { method: "POST" });
    setData(null);
    setSelectedChildId(null);
    setSelectedMonth("ALL");
  }

  function fillDemoParent() {
    setParentPhone("0771234567");
    setVerifyBy("admission");
    setAdmissionNo("NRS-0001");
    setError(null);
  }

  const activeChild = useMemo(
    () => data?.children.find((c) => c.id === selectedChildId) ?? data?.children[0] ?? null,
    [data, selectedChildId]
  );

  const filteredHistory = useMemo(() => {
    if (!activeChild) return [];
    if (selectedMonth === "ALL") return activeChild.history;
    return activeChild.history.filter((h) => h.sessionDate.startsWith(selectedMonth));
  }, [activeChild, selectedMonth]);

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f5f7f4]">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-700 border-t-transparent" />
      </div>
    );
  }

  // Unauthenticated: Parent Verification Screen
  if (!data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-[#0f5132] via-[#135d3b] to-[#f5f7f4] px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-6 text-center text-white">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 text-amber-200 shadow-lg ring-1 ring-amber-300/40">
              <BookOpenCheck className="h-8 w-8" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">{SCHOOL_INFO.name}</h1>
            <p className="mt-1 text-sm font-medium text-emerald-100">
              {SCHOOL_INFO.location} &middot; Parent Attendance Portal
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-950/10 bg-white p-6 shadow-xl sm:p-8">
            <div className="mb-5">
              <h2 className="text-lg font-bold text-slate-900">
                Check Your Child&apos;s Attendance
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Enter your registered parent phone number and one child&apos;s Admission
                Number (or Date of Birth). All siblings under your phone will appear together.
              </p>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleVerify} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Registered Parent Phone Number
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    required
                    placeholder="e.g. 0771234567"
                    value={parentPhone}
                    onChange={(e) => setParentPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-sm font-semibold text-slate-700">
                    Verify With
                  </label>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setVerifyBy("admission")}
                      className={`rounded-md px-2.5 py-1 transition ${
                        verifyBy === "admission"
                          ? "bg-white text-emerald-900 shadow-xs"
                          : "text-slate-500"
                      }`}
                    >
                      Admission No
                    </button>
                    <button
                      type="button"
                      onClick={() => setVerifyBy("dob")}
                      className={`rounded-md px-2.5 py-1 transition ${
                        verifyBy === "dob"
                          ? "bg-white text-emerald-900 shadow-xs"
                          : "text-slate-500"
                      }`}
                    >
                      Date of Birth
                    </button>
                  </div>
                </div>

                {verifyBy === "admission" ? (
                  <div className="relative">
                    <Hash className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      placeholder="e.g. NRS-0001"
                      value={admissionNo}
                      onChange={(e) => setAdmissionNo(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm uppercase text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                    />
                  </div>
                ) : (
                  <div className="relative">
                    <Calendar className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="date"
                      required
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-[#0f5132] py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#0b3d25] disabled:opacity-60"
              >
                {submitting ? "Checking records..." : "View Attendance"}
              </button>
            </form>

            {/* Demo Family Helper */}
            <div className="mt-5 rounded-xl border border-emerald-900/10 bg-emerald-50/60 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs">
                  <p className="flex items-center gap-1 font-semibold text-emerald-900">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Demo Parent (2 siblings)
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    Phone: <strong>0771234567</strong> &middot; Adm: <strong>NRS-0001</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={fillDemoParent}
                  className="shrink-0 rounded-lg border border-emerald-700/20 bg-white px-2.5 py-1.5 text-xs font-bold text-emerald-900 hover:border-emerald-600"
                >
                  Autofill
                </button>
              </div>
            </div>

            <div className="mt-5 border-t border-slate-100 pt-4 text-center">
              <Link
                href="/login"
                className="text-xs font-semibold text-emerald-800 hover:underline"
              >
                Teacher or Admin? Sign in here &rarr;
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Authenticated Parent Dashboard
  return (
    <div className="min-h-screen bg-[#f5f7f4] pb-12">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-emerald-950/10 bg-[#0f5132] text-white shadow-xs">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-amber-200">
              <BookOpenCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight">{SCHOOL_INFO.name}</p>
              <p className="text-xs text-emerald-200">
                Parent Portal &middot; {SCHOOL_INFO.location}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/25"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
        {/* Welcome Banner */}
        <div className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
            Assalamu Alaikum
          </p>
          <h1 className="mt-0.5 text-xl font-bold text-slate-900 sm:text-2xl">
            {data.parentName}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Showing Sunday school attendance for{" "}
            <strong>
              {data.children.length}{" "}
              {data.children.length === 1 ? "child" : "children"}
            </strong>{" "}
            registered under {data.parentPhone}.
          </p>

          {/* Sibling Switcher */}
          {data.children.length > 1 && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
              {data.children.map((child) => {
                const selected = child.id === activeChild?.id;
                return (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => {
                      setSelectedChildId(child.id);
                      setSelectedMonth("ALL");
                    }}
                    className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-left text-sm font-semibold transition ${
                      selected
                        ? "border-[#0f5132] bg-[#0f5132] text-white shadow-xs"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-400"
                    }`}
                  >
                    <Users className="h-4 w-4 shrink-0" />
                    <span>{child.fullName}</span>
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[11px] ${
                        selected
                          ? "bg-white/20 text-white"
                          : "bg-slate-200/70 text-slate-600"
                      }`}
                    >
                      Gr {child.grade}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {activeChild && (
          <>
            {/* Consecutive Absence Notice */}
            {activeChild.summary.consecutiveAbsences >= 2 && (
              <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div className="text-sm">
                  <p className="font-bold">
                    Missed the last {activeChild.summary.consecutiveAbsences} consecutive Sundays
                  </p>
                  <p className="mt-0.5 text-amber-900/80">
                    We hope everything is well with {activeChild.fullName}. Please let the class
                    teacher know if you need any assistance.
                  </p>
                </div>
              </div>
            )}

            {/* Child Details + Attendance Stats */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">
                      {activeChild.admissionNo}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700">
                      <GraduationCap className="h-3.5 w-3.5 text-emerald-700" />
                      Grade {activeChild.grade}
                    </span>
                    <MediumBadge medium={activeChild.medium} size="xs" />
                  </div>
                  <h2 className="mt-2 text-xl font-bold text-slate-900">
                    {activeChild.fullName}
                  </h2>

                  {activeChild.teachers.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
                      <span>Class Teacher:</span>
                      {activeChild.teachers.map((t, idx) => (
                        <span key={idx} className="font-semibold text-slate-800">
                          {t.name}
                          {t.phone && (
                            <a
                              href={`tel:${t.phone}`}
                              className="ml-1.5 text-emerald-700 hover:underline"
                            >
                              ({t.phone})
                            </a>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Attendance Rate Ring Box */}
                <div className="flex items-center gap-4 rounded-2xl border border-emerald-200/80 bg-emerald-50/50 px-5 py-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
                      Attendance Rate
                    </p>
                    <p className="text-3xl font-extrabold text-emerald-900">
                      {activeChild.summary.attendanceRate != null
                        ? `${activeChild.summary.attendanceRate}%`
                        : "–"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-emerald-800/75">
                      Since enrolled ({activeChild.enrolledDate})
                    </p>
                  </div>
                  <div className="space-y-1 border-l border-emerald-200 pl-4 text-xs">
                    <p className="font-bold text-emerald-700">
                      {activeChild.summary.presentCount} Present
                    </p>
                    <p className="font-bold text-rose-600">
                      {activeChild.summary.absentCount} Absent
                    </p>
                    <p className="text-slate-500">
                      {activeChild.summary.totalSessions} Sundays
                    </p>
                  </div>
                </div>
              </div>

              {/* Monthly Breakdown Filter Pills */}
              {activeChild.monthlySummary.length > 0 && (
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <p className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Monthly Summary (Tap to filter)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedMonth("ALL")}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        selectedMonth === "ALL"
                          ? "border-[#0f5132] bg-[#0f5132] text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-400"
                      }`}
                    >
                      All Sundays ({activeChild.summary.totalSessions})
                    </button>
                    {activeChild.monthlySummary.map((m) => (
                      <button
                        key={m.month}
                        type="button"
                        onClick={() => setSelectedMonth(m.month)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                          selectedMonth === m.month
                            ? "border-[#0f5132] bg-[#0f5132] text-white"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-400"
                        }`}
                      >
                        {formatMonthLabel(m.month)}: <strong>{m.rate}%</strong> ({m.present}/
                        {m.total})
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Interactive Attendance Calendar for Parents */}
            <AttendanceCalendar
              key={activeChild.id}
              records={activeChild.history}
              holidays={data.holidays}
              enrolledDate={activeChild.enrolledDate}
              defaultView="month"
              showMarkedBy={false}
            />

            {/* Sunday-by-Sunday Attendance History */}
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
              <div className="border-b border-slate-100 px-5 py-4">
                <h3 className="text-base font-bold text-slate-900">
                  Sunday Attendance Record
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedMonth === "ALL"
                    ? "Most recent Sundays first"
                    : `Showing ${formatMonthLabel(selectedMonth)}`}
                </p>
              </div>

              {filteredHistory.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-slate-500">
                  No attendance records have been marked yet.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {filteredHistory.map((item) => {
                    const isPresent = item.status === "PRESENT";
                    return (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-5 py-3.5"
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                              isPresent
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-rose-50 text-rose-600"
                            }`}
                          >
                            {isPresent ? (
                              <CheckCircle2 className="h-5 w-5" />
                            ) : (
                              <XCircle className="h-5 w-5" />
                            )}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              {formatDisplayDate(item.sessionDate)}
                            </p>
                            <p className="text-xs text-slate-500">
                              Marked by {item.markedBy}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold ${
                            isPresent
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {isPresent ? "Present" : "Absent"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            {/* School Holidays Notice */}
            {data.holidays.length > 0 && (
              <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/60 p-5 shadow-xs">
                <div className="flex items-center gap-2 text-indigo-950">
                  <CalendarOff className="h-4 w-4 text-indigo-700" />
                  <h3 className="text-sm font-bold uppercase tracking-wide">
                    Declared Sunday School Holidays
                  </h3>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {data.holidays.map((h) => (
                    <div
                      key={h.id}
                      className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
                    >
                      <p className="font-bold text-indigo-950">{h.reason}</p>
                      <p className="text-slate-500">{formatDisplayDate(h.date)}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
