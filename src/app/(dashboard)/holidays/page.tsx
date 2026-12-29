"use client";

import { useEffect, useState } from "react";
import {
  CalendarOff,
  CheckCircle2,
  Plus,
  Trash2,
} from "lucide-react";
import { formatDisplayDate, getMostRecentSunday, addDays, getTodayColombo } from "@/lib/dates";

interface HolidayItem {
  id: string;
  date: string;
  reason: string;
  createdBy: string;
}

const PRESET_REASONS = [
  "Eid-ul-Fitr (Ramazan) Holiday",
  "Eid-ul-Adha (Hajj) Holiday",
  "Milad-un-Nabi Holiday",
  "School Term Vacation",
  "Public / Weather Holiday",
];

function getNextOrCurrentSunday(): string {
  const today = getTodayColombo();
  const recent = getMostRecentSunday(today);
  return recent === today ? recent : addDays(recent, 7);
}

export default function HolidaysPage() {
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(getNextOrCurrentSunday);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  async function loadHolidays() {
    setLoading(true);
    try {
      const res = await fetch("/api/holidays");
      if (res.ok) {
        const data = await res.json();
        setHolidays(data.holidays ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadHolidays();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!date || !reason.trim()) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/holidays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, reason: reason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "error", text: data.error || "Could not add holiday." });
        return;
      }
      setReason("");
      setMessage({
        type: "success",
        text: `Declared ${formatDisplayDate(date)} as a School Holiday (${data.holiday.reason}).`,
      });
      loadHolidays();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: HolidayItem) {
    if (!window.confirm(`Remove holiday "${item.reason}" on ${item.date}?`)) return;
    const res = await fetch(`/api/holidays?id=${encodeURIComponent(item.id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setMessage({ type: "success", text: `Removed holiday on ${formatDisplayDate(item.date)}.` });
      loadHolidays();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Sunday School Holidays
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Declare holidays so teachers are not asked to mark attendance, parents see the holiday notice, and student attendance percentages remain unaffected.
        </p>
      </div>

      {message && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
            message.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message.text}</span>
        </div>
      )}

      {/* Add Holiday Form */}
      <form
        onSubmit={handleAdd}
        className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
      >
        <h2 className="text-base font-bold text-slate-900">
          Add a School Holiday
        </h2>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Sunday Date *
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Holiday Reason / Occasion *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Eid-ul-Fitr Holiday"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-500">Quick fill:</span>
          {PRESET_REASONS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setReason(preset)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-emerald-400 hover:bg-emerald-50"
            >
              {preset}
            </button>
          ))}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0f5132] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0b3d25] disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          <span>{saving ? "Saving..." : "Declare School Holiday"}</span>
        </button>
      </form>

      {/* Declared Holidays List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">
            Declared Holidays ({holidays.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-6 text-center text-sm text-slate-400">
            Loading holidays...
          </div>
        ) : holidays.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            <CalendarOff className="mx-auto mb-2 h-8 w-8 text-slate-300" />
            No Sunday holidays declared yet.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {holidays.map((h) => (
              <li
                key={h.id}
                className="flex items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                    <CalendarOff className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">{h.reason}</p>
                    <p className="text-xs text-slate-500">
                      {formatDisplayDate(h.date)} &middot; Added by {h.createdBy}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDelete(h)}
                  className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-700"
                  title="Remove holiday"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
