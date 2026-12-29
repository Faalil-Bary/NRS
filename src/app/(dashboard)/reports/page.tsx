"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Search,
} from "lucide-react";
import { MediumBadge } from "@/components/MediumBadge";
import { GRADES, MEDIUM_LABELS, type Medium } from "@/lib/constants";
import { addDays, formatShortDate, getMonthRange, getTodayColombo } from "@/lib/dates";

interface ReportData {
  range: { from: string; to: string };
  holidaysInRange: { id: string; date: string; reason: string }[];
  overall: {
    totalSundays: number;
    totalStudents: number;
    totalRecords: number;
    totalPresent: number;
    totalAbsent: number;
    attendanceRate: number;
  };
  byMedium: {
    medium: Medium;
    studentCount: number;
    present: number;
    absent: number;
    total: number;
    rate: number;
  }[];
  byGrade: {
    grade: number;
    studentCount: number;
    present: number;
    absent: number;
    total: number;
    rate: number;
  }[];
  byClass: {
    grade: number;
    medium: Medium;
    studentCount: number;
    sessionsMarked: number;
    present: number;
    absent: number;
    total: number;
    rate: number;
    teachers: string[];
  }[];
  bySunday: {
    date: string;
    present: number;
    absent: number;
    total: number;
    rate: number;
  }[];
  byStudent: {
    id: string;
    admissionNo: string;
    fullName: string;
    grade: number;
    medium: Medium;
    parentName: string;
    parentPhone: string;
    enrolledDate: string;
    present: number;
    absent: number;
    total: number;
    rate: number;
    consecutiveAbsences: number;
  }[];
}

export default function ReportsPage() {
  const today = getTodayColombo();
  const [from, setFrom] = useState(() => addDays(today, -60));
  const [to, setTo] = useState(() => today);
  const [grade, setGrade] = useState("ALL");
  const [medium, setMedium] = useState("ALL");
  const [studentSearch, setStudentSearch] = useState("");
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const params = new URLSearchParams({ from, to, grade, medium });
        const res = await fetch(`/api/reports?${params.toString()}`);
        if (res.ok && !cancelled) {
          setData(await res.json());
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [from, to, grade, medium]);

  function applyPreset(preset: "thisMonth" | "lastMonth" | "term" | "year") {
    const t = getTodayColombo();
    if (preset === "thisMonth") {
      const r = getMonthRange(t.slice(0, 7));
      setFrom(r.from);
      setTo(r.to);
    } else if (preset === "lastMonth") {
      const [y, m] = t.split("-").map(Number);
      const prevYear = m === 1 ? y - 1 : y;
      const prevMonth = m === 1 ? 12 : m - 1;
      const r = getMonthRange(`${prevYear}-${String(prevMonth).padStart(2, "0")}`);
      setFrom(r.from);
      setTo(r.to);
    } else if (preset === "term") {
      setFrom(addDays(t, -90));
      setTo(t);
    } else {
      setFrom(`${t.slice(0, 4)}-01-01`);
      setTo(t);
    }
  }

  function exportUrl(format: "csv" | "xlsx") {
    const params = new URLSearchParams({ format, from, to, grade, medium });
    return `/api/reports/export?${params.toString()}`;
  }

  const filteredStudents = useMemo(() => {
    const list = data?.byStudent ?? [];
    const q = studentSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.admissionNo.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q)
    );
  }, [data, studentSearch]);

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Attendance Reports & Summaries
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Monthly & term analytics across Grades 1–11 and all 3 mediums, with CSV & Excel exports.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={exportUrl("csv")}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 shadow-xs transition hover:border-emerald-400 hover:text-emerald-900"
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </a>
          <a
            href={exportUrl("xlsx")}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0f5132] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0b3d25]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Export Excel (.xlsx)</span>
          </a>
        </div>
      </div>

      {/* Filters Card */}
      <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Quick Period:
          </span>
          <button
            type="button"
            onClick={() => applyPreset("thisMonth")}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50"
          >
            This Month
          </button>
          <button
            type="button"
            onClick={() => applyPreset("lastMonth")}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50"
          >
            Last Month
          </button>
          <button
            type="button"
            onClick={() => applyPreset("term")}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50"
          >
            Last 3 Months (Term)
          </button>
          <button
            type="button"
            onClick={() => applyPreset("year")}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50"
          >
            This Year
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              From Date
            </label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              To Date
            </label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              Grade
            </label>
            <select
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"
            >
              <option value="ALL">All Grades (1–11)</option>
              {GRADES.map((g) => (
                <option key={g} value={String(g)}>
                  Grade {g}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              Medium
            </label>
            <select
              value={medium}
              onChange={(e) => setMedium(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"
            >
              <option value="ALL">All Mediums</option>
              <option value="ENGLISH">{MEDIUM_LABELS.ENGLISH}</option>
              <option value="SINHALA">{MEDIUM_LABELS.SINHALA}</option>
              <option value="TAMIL">{MEDIUM_LABELS.TAMIL}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Overall KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Overall Rate
          </p>
          <p className="mt-1.5 text-3xl font-bold text-emerald-800">
            {loading ? "–" : `${data?.overall.attendanceRate ?? 0}%`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {data?.overall.totalSundays ?? 0} Sunday sessions
            {(data?.holidaysInRange?.length ?? 0) > 0
              ? ` · ${data?.holidaysInRange.length} holiday${
                  data?.holidaysInRange.length === 1 ? "" : "s"
                }`
              : ""}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Students in Scope
          </p>
          <p className="mt-1.5 text-3xl font-bold text-slate-900">
            {loading ? "–" : data?.overall.totalStudents ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Active enrolled</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Total Present Marks
          </p>
          <p className="mt-1.5 text-3xl font-bold text-emerald-700">
            {loading ? "–" : data?.overall.totalPresent ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Student-days attended</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Total Absent Marks
          </p>
          <p className="mt-1.5 text-3xl font-bold text-rose-700">
            {loading ? "–" : data?.overall.totalAbsent ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Student-days missed</p>
        </div>
      </div>

      {/* Medium & Grade Breakdown */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* By Medium */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">
            Summary by Medium
          </h2>
          <div className="mt-4 space-y-4">
            {(data?.byMedium ?? []).map((m) => (
              <div key={m.medium}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <MediumBadge medium={m.medium} />
                    <span className="text-xs text-slate-500">
                      {m.studentCount} students
                    </span>
                  </div>
                  <span className="font-bold text-slate-800">
                    {m.rate}%{" "}
                    <span className="text-xs font-normal text-slate-500">
                      ({m.present}/{m.total})
                    </span>
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-600"
                    style={{ width: `${m.rate}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Sunday Breakdown Pills */}
          {(data?.bySunday.length ?? 0) > 0 && (
            <div className="mt-6 border-t border-slate-100 pt-4">
              <p className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                Sunday Sessions in Period
              </p>
              <div className="flex flex-wrap gap-2">
                {data?.bySunday.map((s) => (
                  <div
                    key={s.date}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                  >
                    <span className="font-semibold text-slate-700">
                      {formatShortDate(s.date)}:
                    </span>{" "}
                    <span className="font-bold text-emerald-700">{s.rate}%</span>{" "}
                    <span className="text-slate-500">
                      ({s.present}/{s.total})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* By Grade */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">
              Summary by Grade (1–11)
            </h2>
            <BarChart3 className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-4 space-y-2.5">
            {(data?.byGrade ?? []).map((g) => (
              <div key={g.grade} className="flex items-center gap-3 text-xs">
                <span className="w-16 shrink-0 font-semibold text-slate-700">
                  Grade {g.grade}
                </span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${
                      g.rate >= 80
                        ? "bg-emerald-600"
                        : g.rate >= 65
                        ? "bg-amber-500"
                        : "bg-rose-500"
                    }`}
                    style={{ width: `${g.rate}%` }}
                  />
                </div>
                <span className="w-12 text-right font-bold text-slate-800">
                  {g.rate}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Classwise Attendance Table (Grade + Medium) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-col gap-1 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Classwise Attendance Summary
            </h2>
            <p className="text-xs text-slate-500">
              Attendance percentage for each Grade &amp; Medium class. Click a class to filter the student table below.
            </p>
          </div>
          {(grade !== "ALL" || medium !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setGrade("ALL");
                setMedium("ALL");
              }}
              className="self-start rounded-lg border border-emerald-700/20 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900 hover:bg-emerald-100 sm:self-auto"
            >
              Show All Classes
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Class</th>
                <th className="px-4 py-3 font-semibold">Teacher(s)</th>
                <th className="px-4 py-3 text-center font-semibold">Students</th>
                <th className="px-4 py-3 text-center font-semibold">Sundays</th>
                <th className="px-4 py-3 text-center font-semibold">Present / Absent</th>
                <th className="px-4 py-3 font-semibold">Class Attendance %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Loading classwise summary...
                  </td>
                </tr>
              ) : (data?.byClass ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No classes found for this filter.
                  </td>
                </tr>
              ) : (
                (data?.byClass ?? []).map((cls) => (
                  <tr
                    key={`${cls.grade}-${cls.medium}`}
                    onClick={() => {
                      setGrade(String(cls.grade));
                      setMedium(cls.medium);
                    }}
                    className="cursor-pointer transition hover:bg-emerald-50/50"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">
                          Grade {cls.grade}
                        </span>
                        <MediumBadge medium={cls.medium} size="xs" />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {cls.teachers.length > 0 ? (
                        cls.teachers.join(", ")
                      ) : (
                        <span className="text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-slate-700">
                      {cls.studentCount}
                    </td>
                    <td className="px-4 py-3 text-center text-xs font-semibold text-slate-600">
                      {cls.sessionsMarked}
                    </td>
                    <td className="px-4 py-3 text-center text-xs font-bold">
                      <span className="text-emerald-700">{cls.present}</span>
                      <span className="mx-1 text-slate-300">/</span>
                      <span className="text-rose-600">{cls.absent}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              cls.rate >= 80
                                ? "bg-emerald-600"
                                : cls.rate >= 65
                                ? "bg-amber-500"
                                : "bg-rose-500"
                            }`}
                            style={{ width: `${cls.rate}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold text-slate-800">
                          {cls.total > 0 ? `${cls.rate}%` : "–"}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Individual Student Summary Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Per-Student Attendance Summary
            </h2>
            <p className="text-xs text-slate-500">
              {filteredStudents.length} students shown
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search student or admission no..."
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-emerald-600 focus:bg-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Student</th>
                <th className="px-4 py-3 font-semibold">Class</th>
                <th className="px-4 py-3 text-center font-semibold">Present</th>
                <th className="px-4 py-3 text-center font-semibold">Absent</th>
                <th className="px-4 py-3 font-semibold">Attendance %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    Loading report...
                  </td>
                </tr>
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    No attendance records found for this filter.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <Link
                        href={`/students/${s.id}`}
                        className="group inline-block"
                      >
                        <p className="font-semibold text-slate-900 transition group-hover:text-emerald-800 group-hover:underline">
                          {s.fullName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {s.admissionNo} &middot; {s.parentName} &middot; Enrolled {s.enrolledDate}
                        </p>
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-700">
                          Gr {s.grade}
                        </span>
                        <MediumBadge medium={s.medium} size="xs" />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center font-bold text-emerald-700">
                      {s.present}
                    </td>
                    <td className="px-4 py-3 text-center font-bold text-rose-600">
                      {s.absent}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              s.rate >= 80
                                ? "bg-emerald-600"
                                : s.rate >= 65
                                ? "bg-amber-500"
                                : "bg-rose-500"
                            }`}
                            style={{ width: `${s.rate}%` }}
                          />
                        </div>
                        <span
                          className={`text-xs font-bold ${
                            s.rate < 70 ? "text-rose-700" : "text-slate-800"
                          }`}
                        >
                          {s.total > 0 ? `${s.rate}%` : "–"}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
