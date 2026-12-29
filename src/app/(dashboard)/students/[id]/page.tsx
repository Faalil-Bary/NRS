"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Flame,
  MapPin,
  MessageCircle,
  Phone,
  User,
  XCircle,
} from "lucide-react";
import { MediumBadge } from "@/components/MediumBadge";
import { AttendanceCalendar } from "@/components/AttendanceCalendar";
import { formatWhatsAppNumber } from "@/lib/constants";
import { calculateAge, formatDisplayDate } from "@/lib/dates";

interface AttendanceItem {
  id: string;
  sessionDate: string;
  status: "PRESENT" | "ABSENT";
  grade: number;
  medium: string;
  markedBy: string;
}

interface HolidayItem {
  id: string;
  date: string;
  reason: string;
}

interface StudentDetailResponse {
  student: {
    id: string;
    admissionNo: string;
    fullName: string;
    grade: number;
    medium: string;
    parentName: string;
    parentPhone: string;
    dateOfBirth: string | null;
    address: string | null;
    enrolledDate: string;
    active: boolean;
  };
  summary: {
    presentCount: number;
    absentCount: number;
    totalSessions: number;
    attendanceRate: number | null;
    currentConsecutiveAbsences: number;
    longestPresentStreak: number;
  };
  years: number[];
  monthlySummary: {
    month: string;
    present: number;
    absent: number;
    total: number;
    rate: number;
  }[];
  holidays: HolidayItem[];
  records: AttendanceItem[];
}

export default function StudentAttendanceProfilePage() {
  const params = useParams<{ id: string }>();
  const studentId = params?.id;

  const [data, setData] = useState<StudentDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [logFilter, setLogFilter] = useState<"ALL" | "PRESENT" | "ABSENT">("ALL");

  useEffect(() => {
    if (!studentId) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/students/${studentId}/attendance`);
        const json = await res.json();
        if (!res.ok) {
          if (!cancelled) setError(json.error || "Unable to load student.");
          return;
        }
        if (!cancelled) {
          setData(json);
          if (json.years?.length > 0) {
            setSelectedYear(json.years[0]);
          }
        }
      } catch {
        if (!cancelled) setError("Network error loading student profile.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  const yearStats = useMemo(() => {
    const recs = (data?.records ?? []).filter(
      (r) =>
        r.sessionDate.startsWith(`${selectedYear}-`) &&
        r.sessionDate >= (data?.student.enrolledDate ?? "0000-00-00")
    );
    const present = recs.filter((r) => r.status === "PRESENT").length;
    const absent = recs.filter((r) => r.status === "ABSENT").length;
    const total = present + absent;
    return {
      present,
      absent,
      total,
      rate: total > 0 ? Math.round((present / total) * 100) : null,
    };
  }, [data, selectedYear]);

  const filteredLog = useMemo(() => {
    const list = (data?.records ?? []).filter((r) =>
      r.sessionDate.startsWith(`${selectedYear}-`)
    );
    if (logFilter === "ALL") return list;
    return list.filter((r) => r.status === logFilter);
  }, [data, selectedYear, logFilter]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-2xl bg-white" />
        <div className="h-72 animate-pulse rounded-2xl bg-white" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Link
          href="/students"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Students
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-semibold text-rose-800">
          {error || "Student not found."}
        </div>
      </div>
    );
  }

  const { student, summary } = data;
  const age = calculateAge(student.dateOfBirth);
  const hasRealPhone =
    student.parentPhone && !student.parentPhone.toLowerCase().includes("pending");

  return (
    <div className="space-y-6">
      {/* Back navigation */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/students"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-xs transition hover:border-emerald-400 hover:text-emerald-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Students</span>
        </Link>
        <Link
          href="/reports"
          className="text-xs font-semibold text-emerald-800 hover:underline"
        >
          View Class Reports &rarr;
        </Link>
      </div>

      {/* Student Profile Header Card */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                {student.admissionNo}
              </span>
              <span className="text-xs font-bold text-slate-800">
                Grade {student.grade}
              </span>
              <MediumBadge medium={student.medium} size="xs" />
              {!student.active && (
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                  Graduated / Archived
                </span>
              )}
            </div>

            <h1 className="mt-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {student.fullName}
            </h1>

            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-slate-400" />
                Parent: <strong className="text-slate-800">{student.parentName}</strong>
              </span>
              {student.dateOfBirth && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  DOB: {student.dateOfBirth}
                  {age != null ? ` (${age} yrs)` : ""}
                </span>
              )}
              <span>Enrolled: {student.enrolledDate}</span>
              {student.address && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {student.address}
                </span>
              )}
            </div>
          </div>

          {hasRealPhone && (
            <div className="flex shrink-0 gap-2">
              <a
                href={`tel:${student.parentPhone.replace(/\s+/g, "")}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 hover:border-emerald-400 hover:bg-emerald-50"
              >
                <Phone className="h-3.5 w-3.5" />
                <span>Call Parent</span>
              </a>
              <a
                href={`https://wa.me/${formatWhatsAppNumber(student.parentPhone)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>WhatsApp</span>
              </a>
            </div>
          )}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            {selectedYear} Attendance %
          </p>
          <p
            className={`mt-1.5 text-3xl font-extrabold ${
              (yearStats.rate ?? 0) >= 80
                ? "text-emerald-800"
                : (yearStats.rate ?? 0) >= 50
                ? "text-amber-700"
                : "text-rose-700"
            }`}
          >
            {yearStats.rate != null ? `${yearStats.rate}%` : "–"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Overall all-time: {summary.attendanceRate != null ? `${summary.attendanceRate}%` : "–"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Present ({selectedYear})
          </p>
          <p className="mt-1.5 text-3xl font-extrabold text-emerald-700">
            {yearStats.present}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            of {yearStats.total} Sundays
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Absent ({selectedYear})
          </p>
          <p className="mt-1.5 text-3xl font-extrabold text-rose-700">
            {yearStats.absent}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.currentConsecutiveAbsences >= 2 ? (
              <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                <AlertTriangle className="h-3 w-3" />
                {summary.currentConsecutiveAbsences} consecutive missed
              </span>
            ) : (
              "No consecutive absence alert"
            )}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Best Streak
          </p>
          <p className="mt-1.5 flex items-center gap-1.5 text-3xl font-extrabold text-amber-600">
            <Flame className="h-6 w-6" />
            <span>{summary.longestPresentStreak}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Consecutive Sundays present</p>
        </div>
      </div>

      {/* Shared Attendance Calendar View */}
      <AttendanceCalendar
        records={data.records}
        holidays={data.holidays}
        enrolledDate={student.enrolledDate}
        defaultView="year"
        selectedYear={selectedYear}
        onYearChange={setSelectedYear}
        showMarkedBy={true}
      />

      {/* Sunday-by-Sunday Attendance History List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Sunday Attendance History ({selectedYear})
            </h2>
            <p className="text-xs text-slate-500">
              Showing {filteredLog.length} record{filteredLog.length === 1 ? "" : "s"}
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold">
            {(["ALL", "PRESENT", "ABSENT"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setLogFilter(tab)}
                className={`rounded-lg px-3 py-1.5 transition ${
                  logFilter === tab
                    ? "bg-white text-emerald-950 shadow-xs"
                    : "text-slate-500"
                }`}
              >
                {tab === "ALL" ? "All" : tab === "PRESENT" ? "Present" : "Absent"}
              </button>
            ))}
          </div>
        </div>

        {filteredLog.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-400">
            No attendance records in {selectedYear} matching this filter.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filteredLog.map((r) => {
              const isPresent = r.status === "PRESENT";
              return (
                <li
                  key={r.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/70"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                        isPresent
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-600"
                      }`}
                    >
                      {isPresent ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <XCircle className="h-4 w-4" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {formatDisplayDate(r.sessionDate)}
                      </p>
                      <p className="text-xs text-slate-500">
                        Grade {r.grade} &middot; Marked by {r.markedBy}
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
    </div>
  );
}
