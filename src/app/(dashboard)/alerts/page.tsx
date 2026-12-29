"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarX2,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Phone,
  User,
} from "lucide-react";
import { MediumBadge } from "@/components/MediumBadge";
import {
  GRADES,
  MEDIUM_LABELS,
  SCHOOL_INFO,
  formatClassLabel,
  formatWhatsAppNumber,
} from "@/lib/constants";
import { formatShortDate } from "@/lib/dates";

interface AlertItem {
  studentId: string;
  admissionNo: string;
  fullName: string;
  grade: number;
  medium: string;
  parentName: string;
  parentPhone: string;
  address: string | null;
  consecutiveAbsences: number;
  missedDates: string[];
  lastPresentDate: string | null;
}

export default function AlertsPage() {
  const [minConsecutive, setMinConsecutive] = useState(2);
  const [grade, setGrade] = useState("ALL");
  const [medium, setMedium] = useState("ALL");
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          minConsecutive: String(minConsecutive),
          grade,
          medium,
        });
        const res = await fetch(`/api/alerts?${params.toString()}`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          setAlerts(data.alerts ?? []);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [minConsecutive, grade, medium]);

  function buildWhatsAppLink(item: AlertItem) {
    const waPhone = formatWhatsAppNumber(item.parentPhone);
    const msg = `Assalamu Alaikum ${item.parentName}, this is from ${SCHOOL_INFO.name}, ${SCHOOL_INFO.location}. We noticed ${item.fullName} (${formatClassLabel(
      item.grade,
      item.medium
    )}) was absent for the last ${item.consecutiveAbsences} consecutive Sundays. We hope everything is well at home and look forward to seeing ${item.fullName} this coming Sunday, Insha Allah.`;
    return `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Consecutive Absentee Alerts
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Students who missed consecutive Sundays so teachers and admins can check in with families.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Missed at least:
          </span>
          {[2, 3, 4].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => setMinConsecutive(num)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                minConsecutive === num
                  ? "border-amber-600 bg-amber-600 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:border-amber-300"
              }`}
            >
              {num}+ Sundays
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">All Grades</option>
            {GRADES.map((g) => (
              <option key={g} value={String(g)}>
                Grade {g}
              </option>
            ))}
          </select>

          <select
            value={medium}
            onChange={(e) => setMedium(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">All Mediums</option>
            <option value="ENGLISH">{MEDIUM_LABELS.ENGLISH}</option>
            <option value="SINHALA">{MEDIUM_LABELS.SINHALA}</option>
            <option value="TAMIL">{MEDIUM_LABELS.TAMIL}</option>
          </select>
        </div>
      </div>

      {/* Alerts List */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : alerts.length === 0 ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 px-6 py-12 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <h2 className="mt-3 text-base font-bold text-emerald-950">
            Alhamdulillah — No Absentee Alerts!
          </h2>
          <p className="mt-1 text-sm text-emerald-800/80">
            No students match {minConsecutive}+ consecutive Sunday absences for this filter.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Showing {alerts.length} student{alerts.length === 1 ? "" : "s"} needing follow-up
          </p>

          {alerts.map((item) => {
            const severe = item.consecutiveAbsences >= 3;
            return (
              <div
                key={item.studentId}
                className={`rounded-2xl border bg-white p-4 shadow-xs sm:p-5 ${
                  severe ? "border-rose-200" : "border-amber-200"
                }`}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                          severe
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {item.consecutiveAbsences} Consecutive Sundays
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                        {item.admissionNo}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        Grade {item.grade}
                      </span>
                      <MediumBadge medium={item.medium} size="xs" />
                    </div>

                    <Link
                      href={`/students/${item.studentId}`}
                      className="inline-block text-lg font-bold text-slate-900 transition hover:text-emerald-800 hover:underline"
                    >
                      {item.fullName}
                    </Link>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5 text-slate-400" />
                        Parent: <strong className="text-slate-800">{item.parentName}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        {item.parentPhone}
                      </span>
                      {item.address && (
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          {item.address}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                        <CalendarX2 className="h-3.5 w-3.5 text-rose-500" />
                        Missed:
                      </span>
                      {item.missedDates.map((d) => (
                        <span
                          key={d}
                          className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700"
                        >
                          {formatShortDate(d)}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Contact Actions */}
                  <div className="flex shrink-0 gap-2 sm:flex-col">
                    <a
                      href={`tel:${item.parentPhone.replace(/\s+/g, "")}`}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-800 transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-900"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>Call Parent</span>
                    </a>
                    <a
                      href={buildWhatsAppLink(item)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
