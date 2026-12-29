"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarOff,
  CheckCircle2,
  CheckSquare,
  Clock,
  ExternalLink,
  TrendingUp,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from "lucide-react";
import { SundayDatePicker } from "@/components/SundayDatePicker";
import { MediumBadge } from "@/components/MediumBadge";
import { formatShortDate, getMostRecentSunday } from "@/lib/dates";
import { MEDIUM_LABELS, type Medium } from "@/lib/constants";
import type { SessionUser } from "@/lib/auth";

interface DashboardData {
  sessionDate: string;
  holiday: {
    id: string;
    date: string;
    reason: string;
    createdBy: string;
  } | null;
  summary: {
    totalStudents: number;
    totalPresent: number;
    totalAbsent: number;
    totalMarked: number;
    attendanceRate: number | null;
    classesMarkedCount: number;
    totalClassesCount: number;
    alertCount: number;
  };
  mediumSummary: {
    medium: Medium;
    totalStudents: number;
    present: number;
    absent: number;
    rate: number | null;
  }[];
  classesStatus: {
    grade: number;
    medium: Medium;
    totalStudents: number;
    present: number;
    absent: number;
    markedCount: number;
    isMarked: boolean;
    markedByName: string | null;
  }[];
  trend: {
    date: string;
    present: number;
    absent: number;
    rate: number;
  }[];
}

export default function DashboardPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [sessionDate, setSessionDate] = useState(getMostRecentSunday());
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [mediumFilter, setMediumFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "MARKED">("ALL");

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) setUser(d.user);
      });
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/dashboard?date=${encodeURIComponent(sessionDate)}`);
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
  }, [sessionDate]);

  const filteredClasses = (data?.classesStatus ?? []).filter((c) => {
    if (mediumFilter !== "ALL" && c.medium !== mediumFilter) return false;
    if (statusFilter === "PENDING" && c.isMarked) return false;
    if (statusFilter === "MARKED" && !c.isMarked) return false;
    return true;
  });

  const isAdmin = user?.role === "ADMIN";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sunday Attendance Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Nabaviyyah Religious School, Dadalla, Galle
          </p>
        </div>
        <SundayDatePicker value={sessionDate} onChange={setSessionDate} />
      </div>

      {/* Role-aware Quick Actions */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Link
          href="/attendance"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0f5132] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0b3d25]"
        >
          <CheckSquare className="h-4 w-4" />
          <span>{isAdmin ? "Mark Attendance" : "Mark My Class Attendance"}</span>
        </Link>

        {isAdmin && (
          <>
            <Link
              href="/students?register=1"
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-700/25 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100"
            >
              <UserPlus className="h-4 w-4" />
              <span>Register New Student</span>
            </Link>
            <Link
              href="/holidays"
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs font-bold text-indigo-900 transition hover:bg-indigo-100"
            >
              <CalendarOff className="h-4 w-4" />
              <span>Sunday Holidays</span>
            </Link>
          </>
        )}

        <Link
          href="/parent"
          target="_blank"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-emerald-400 hover:text-emerald-900"
        >
          <span>Parent Portal</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Declared Sunday Holiday Banner */}
      {data?.holiday && (
        <div className="flex flex-col gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-5 text-indigo-950 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
              <CalendarOff className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-bold">
                School Holiday: {data.holiday.reason}
              </p>
              <p className="mt-0.5 text-sm text-indigo-900/80">
                No Sunday school session on this date — attendance marking is disabled and student percentages are unaffected.
              </p>
            </div>
          </div>
          {isAdmin && (
            <Link
              href="/holidays"
              className="shrink-0 rounded-xl border border-indigo-300 bg-white px-3.5 py-2 text-xs font-bold text-indigo-900 hover:bg-indigo-100"
            >
              Manage Holidays
            </Link>
          )}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Present
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-800 sm:text-3xl">
            {loading ? "–" : data?.summary.totalPresent ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            of {data?.summary.totalStudents ?? 0} active students
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Absent
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <UserX className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-700 sm:text-3xl">
            {loading ? "–" : data?.summary.totalAbsent ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data?.summary.attendanceRate != null
              ? `${data.summary.attendanceRate}% attendance rate`
              : "Not marked yet"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Classes Marked
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
            {loading
              ? "–"
              : `${data?.summary.classesMarkedCount ?? 0}/${data?.summary.totalClassesCount ?? 0}`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {(data?.summary.totalClassesCount ?? 0) -
              (data?.summary.classesMarkedCount ?? 0)}{" "}
            pending today
          </p>
        </div>

        <Link
          href="/alerts"
          className="group rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4 shadow-xs transition hover:border-amber-300 hover:bg-amber-50"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-amber-800">
              Absentee Alerts
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-900 sm:text-3xl">
            {loading ? "–" : data?.summary.alertCount ?? 0}
          </p>
          <p className="mt-1 flex items-center gap-1 text-xs font-medium text-amber-800">
            <span>2+ consecutive Sundays</span>
            <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" />
          </p>
        </Link>
      </div>

      {/* Medium Summary + 6-Sunday Trend */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Medium Breakdown */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">
            Attendance by Medium
          </h2>
          <div className="mt-4 space-y-4">
            {(data?.mediumSummary ?? []).map((m) => (
              <div key={m.medium}>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <MediumBadge medium={m.medium} />
                    <span className="text-xs text-slate-500">
                      {m.totalStudents} students
                    </span>
                  </div>
                  <span className="font-semibold text-slate-800">
                    {m.rate != null ? `${m.present} present (${m.rate}%)` : "Pending"}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-all"
                    style={{ width: `${m.rate ?? 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent 6 Sundays Trend */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">
              Recent 6 Sundays Trend
            </h2>
            <TrendingUp className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-5 flex h-36 items-end justify-between gap-2 sm:gap-4">
            {(data?.trend ?? []).map((t) => {
              const isSelected = t.date === sessionDate;
              return (
                <button
                  key={t.date}
                  type="button"
                  onClick={() => setSessionDate(t.date)}
                  className="group flex flex-1 flex-col items-center gap-1.5"
                >
                  <span className="text-[11px] font-semibold text-slate-600">
                    {t.present + t.absent > 0 ? `${t.rate}%` : "–"}
                  </span>
                  <div className="flex h-24 w-full max-w-11 items-end rounded-lg bg-slate-100 p-1">
                    <div
                      className={`w-full rounded-md transition-all ${
                        isSelected
                          ? "bg-[#0f5132]"
                          : "bg-emerald-500/80 group-hover:bg-emerald-600"
                      }`}
                      style={{
                        height: `${Math.max(t.rate, t.present + t.absent > 0 ? 8 : 0)}%`,
                      }}
                    />
                  </div>
                  <span
                    className={`text-[11px] ${
                      isSelected ? "font-bold text-emerald-900" : "text-slate-500"
                    }`}
                  >
                    {formatShortDate(t.date)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Classes Completion Grid */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Class Roll Status
            </h2>
            <p className="text-xs text-slate-500">
              Tap any class to mark or update attendance for this Sunday.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={mediumFilter}
              onChange={(e) => setMediumFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Mediums</option>
              <option value="ENGLISH">{MEDIUM_LABELS.ENGLISH}</option>
              <option value="SINHALA">{MEDIUM_LABELS.SINHALA}</option>
              <option value="TAMIL">{MEDIUM_LABELS.TAMIL}</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | "PENDING" | "MARKED")
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Classes</option>
              <option value="PENDING">Pending Only</option>
              <option value="MARKED">Marked Only</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-24 animate-pulse rounded-xl bg-slate-100"
              />
            ))}
          </div>
        ) : filteredClasses.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
            No classes match the selected filter.
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredClasses.map((cls) => (
              <Link
                key={`${cls.grade}-${cls.medium}`}
                href={`/attendance?grade=${cls.grade}&medium=${cls.medium}&date=${sessionDate}`}
                className={`group flex flex-col justify-between rounded-xl border p-4 transition ${
                  cls.isMarked
                    ? "border-emerald-200/80 bg-emerald-50/30 hover:border-emerald-400 hover:bg-emerald-50/60"
                    : "border-amber-200 bg-amber-50/40 hover:border-amber-400 hover:bg-amber-50"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Grade {cls.grade}
                    </p>
                    <div className="mt-1">
                      <MediumBadge medium={cls.medium} size="xs" />
                    </div>
                  </div>
                  {cls.isMarked ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" />
                      Marked
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                      <Clock className="h-3 w-3" />
                      Pending
                    </span>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                  {cls.isMarked ? (
                    <span>
                      <strong className="text-emerald-800">{cls.present}</strong>{" "}
                      present &middot;{" "}
                      <strong className="text-rose-700">{cls.absent}</strong>{" "}
                      absent
                    </span>
                  ) : (
                    <span>{cls.totalStudents} students enrolled</span>
                  )}
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-emerald-800" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
