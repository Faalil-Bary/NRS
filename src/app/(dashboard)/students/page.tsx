"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  CheckCircle2,
  FileSpreadsheet,
  GraduationCap,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Search,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { MediumBadge } from "@/components/MediumBadge";
import {
  GRADES,
  MEDIUM_LABELS,
  MEDIUMS,
  SCHOOL_INFO,
  formatClassLabel,
  formatWhatsAppNumber,
  type Medium,
} from "@/lib/constants";
import { calculateAge, getTodayColombo } from "@/lib/dates";
import type { SessionUser } from "@/lib/auth";

interface StudentRecord {
  id: string;
  admissionNo: string;
  fullName: string;
  grade: number;
  medium: Medium;
  parentName: string;
  parentPhone: string;
  dateOfBirth: string | null;
  address: string | null;
  enrolledDate: string;
  active: boolean;
}

const EMPTY_FORM = {
  admissionNo: "",
  fullName: "",
  grade: 1,
  medium: "ENGLISH" as Medium,
  parentName: "",
  parentPhone: "",
  dateOfBirth: "",
  address: "",
  enrolledDate: "",
};

function buildParentPortalWhatsAppUrl(student: {
  admissionNo: string;
  fullName: string;
  grade: number;
  medium: string;
  parentName: string;
  parentPhone: string;
  dateOfBirth?: string | null;
}) {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "";
  const portalUrl = `${origin}/parent`;
  const msg = `Assalamu Alaikum ${student.parentName}, ${student.fullName} is registered at ${SCHOOL_INFO.name}, ${SCHOOL_INFO.location} (${formatClassLabel(
    student.grade,
    student.medium
  )}). You can view Sunday attendance anytime at: ${portalUrl}\n\nIndex / Admission No: ${
    student.admissionNo
  }\nDate of Birth: ${student.dateOfBirth || "(as registered)"}`;
  return `https://wa.me/${formatWhatsAppNumber(student.parentPhone)}?text=${encodeURIComponent(
    msg
  )}`;
}

function StudentsDirectoryInner() {
  const searchParams = useSearchParams();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [nextAdmissionNo, setNextAdmissionNo] = useState("NRS-0001");
  const [loading, setLoading] = useState(true);
  const [grade, setGrade] = useState("ALL");
  const [medium, setMedium] = useState("ALL");
  const [query, setQuery] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [autoOpened, setAutoOpened] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [recentlyRegistered, setRecentlyRegistered] = useState<StudentRecord | null>(
    null
  );

  // Grade Promotion modal state
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [promoteMode, setPromoteMode] = useState<"SINGLE_GRADE" | "ALL_SCHOOL">("SINGLE_GRADE");
  const [promoteFromGrade, setPromoteFromGrade] = useState(1);
  const [promoteMedium, setPromoteMedium] = useState<"ALL" | Medium>("ALL");
  const [graduateGrade11, setGraduateGrade11] = useState(true);
  const [promotePreview, setPromotePreview] = useState<
    { grade: number; nextGrade: number | null; total: number; byMedium: Record<string, number> }[]
  >([]);
  const [promoting, setPromoting] = useState(false);
  const [promoteFeedback, setPromoteFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) setUser(d.user);
      });
  }, []);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ grade, medium });
      if (query.trim()) params.set("q", query.trim());
      const res = await fetch(`/api/students?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setStudents(data.students ?? []);
        if (data.nextAdmissionNo) {
          setNextAdmissionNo(data.nextAdmissionNo);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [grade, medium, query]);

  useEffect(() => {
    const timer = setTimeout(loadStudents, 150);
    return () => clearTimeout(timer);
  }, [loadStudents]);

  const isAdmin = user?.role === "ADMIN";

  const openAdd = useCallback(
    (suggestedAdm?: string) => {
      setEditingId(null);
      setForm({
        ...EMPTY_FORM,
        admissionNo: suggestedAdm ?? nextAdmissionNo,
        enrolledDate: getTodayColombo(),
      });
      setFormError(null);
      setModalOpen(true);
    },
    [nextAdmissionNo]
  );

  // Auto-open Register New Student modal if linked via /students?register=1
  useEffect(() => {
    if (
      isAdmin &&
      !loading &&
      !autoOpened &&
      searchParams.get("register") === "1"
    ) {
      setAutoOpened(true);
      openAdd(nextAdmissionNo);
    }
  }, [isAdmin, loading, autoOpened, searchParams, nextAdmissionNo, openAdd]);

  function openEdit(s: StudentRecord) {
    setEditingId(s.id);
    setForm({
      admissionNo: s.admissionNo,
      fullName: s.fullName,
      grade: s.grade,
      medium: s.medium,
      parentName: s.parentName,
      parentPhone: s.parentPhone,
      dateOfBirth: s.dateOfBirth ?? "",
      address: s.address ?? "",
      enrolledDate: s.enrolledDate,
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function openPromote() {
    setPromoteFeedback(null);
    setPromoteOpen(true);
    const res = await fetch("/api/students/promote");
    if (res.ok) {
      const data = await res.json();
      setPromotePreview(data.summary ?? []);
    }
  }

  async function handlePromote() {
    const confirmMsg =
      promoteMode === "ALL_SCHOOL"
        ? "Promote ALL active students up by 1 grade (Grade 1→2 ... Grade 10→11" +
          (graduateGrade11 ? ", Grade 11→Graduated" : "") +
          ")? All past attendance history stays safely preserved under previous grades."
        : promoteFromGrade === 11
        ? `Archive (graduate) Grade 11${promoteMedium === "ALL" ? "" : ` (${promoteMedium})`} students?`
        : `Promote Grade ${promoteFromGrade}${
            promoteMedium === "ALL" ? " (All Mediums)" : ` (${promoteMedium})`
          } students to Grade ${promoteFromGrade + 1}?`;

    if (!window.confirm(confirmMsg)) return;

    setPromoting(true);
    setPromoteFeedback(null);
    try {
      const payload =
        promoteMode === "ALL_SCHOOL"
          ? { mode: "ALL_SCHOOL", graduateGrade11 }
          : {
              mode: "SINGLE_GRADE",
              fromGrade: promoteFromGrade,
              medium: promoteMedium,
              graduateIfGrade11: true,
            };
      const res = await fetch("/api/students/promote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setPromoteFeedback({ type: "error", text: data.error || "Promotion failed." });
        return;
      }
      setPromoteFeedback({ type: "success", text: data.message });
      loadStudents();
      const previewRes = await fetch("/api/students/promote");
      if (previewRes.ok) {
        const pd = await previewRes.json();
        setPromotePreview(pd.summary ?? []);
      }
    } catch {
      setPromoteFeedback({ type: "error", text: "Network error during promotion." });
    } finally {
      setPromoting(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const url = editingId ? `/api/students/${editingId}` : "/api/students";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Could not save student.");
        return;
      }
      setModalOpen(false);
      if (!editingId && data.student) {
        setRecentlyRegistered(data.student);
      }
      loadStudents();
    } catch {
      setFormError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(s: StudentRecord) {
    if (
      !window.confirm(
        `Delete ${s.fullName} (${s.admissionNo}) and all their attendance records?`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/students/${s.id}`, { method: "DELETE" });
    if (res.ok) loadStudents();
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Student Directory
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {students.length} active student{students.length === 1 ? "" : "s"} across Grades 1–11
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={openPromote}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-950 shadow-xs transition hover:bg-amber-100"
            >
              <GraduationCap className="h-4 w-4" />
              <span>Promote Grades</span>
            </button>
            <Link
              href="/import"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 shadow-xs transition hover:border-emerald-400 hover:text-emerald-900"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Import CSV / Sheets</span>
            </Link>
            <button
              type="button"
              onClick={() => openAdd()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0f5132] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0b3d25]"
            >
              <UserPlus className="h-4 w-4" />
              <span>Register New Student</span>
            </button>
          </div>
        )}
      </div>

      {/* Recently Registered Confirmation Banner */}
      {recentlyRegistered && (
        <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <div className="text-sm text-emerald-950">
              <p className="font-bold">
                Registered {recentlyRegistered.fullName} ({recentlyRegistered.admissionNo})
              </p>
              <p className="text-xs text-emerald-800">
                Assigned to {formatClassLabel(recentlyRegistered.grade, recentlyRegistered.medium)}.
                Parents can check attendance via the Parent Portal using Index No{" "}
                <strong>{recentlyRegistered.admissionNo}</strong> &amp; Date of Birth{" "}
                <strong>{recentlyRegistered.dateOfBirth || "(set DOB to enable)"}</strong>.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {recentlyRegistered.parentPhone &&
              !recentlyRegistered.parentPhone.toLowerCase().includes("not provided") &&
              !recentlyRegistered.parentPhone.toLowerCase().includes("pending") && (
                <a
                  href={buildParentPortalWhatsAppUrl(recentlyRegistered)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Send Portal Info via WhatsApp</span>
                </a>
              )}
            <button
              type="button"
              onClick={() => setRecentlyRegistered(null)}
              className="rounded-lg p-1.5 text-emerald-700 hover:bg-emerald-100"
              aria-label="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Name, Admission No, Parent, Village..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-600 focus:bg-white"
          />
        </div>
        <select
          value={grade}
          onChange={(e) => setGrade(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"
        >
          <option value="ALL">All Grades (1–11)</option>
          {GRADES.map((g) => (
            <option key={g} value={String(g)}>
              Grade {g}
            </option>
          ))}
        </select>
        <select
          value={medium}
          onChange={(e) => setMedium(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"
        >
          <option value="ALL">All Mediums</option>
          <option value="ENGLISH">{MEDIUM_LABELS.ENGLISH}</option>
          <option value="SINHALA">{MEDIUM_LABELS.SINHALA}</option>
          <option value="TAMIL">{MEDIUM_LABELS.TAMIL}</option>
        </select>
      </div>

      {/* Students Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Student</th>
                <th className="px-4 py-3 font-semibold">Class</th>
                <th className="px-4 py-3 font-semibold">Parent / Guardian</th>
                <th className="px-4 py-3 font-semibold">DOB & Village</th>
                {isAdmin && (
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 5 : 4}
                    className="px-4 py-10 text-center text-slate-400"
                  >
                    Loading students...
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 5 : 4}
                    className="px-4 py-10 text-center text-slate-400"
                  >
                    No students found.
                  </td>
                </tr>
              ) : (
                students.map((s) => {
                  const age = calculateAge(s.dateOfBirth);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <Link
                          href={`/students/${s.id}`}
                          className="group inline-block"
                        >
                          <p className="font-bold text-slate-900 transition group-hover:text-emerald-800 group-hover:underline">
                            {s.fullName}
                          </p>
                          <p className="text-xs font-medium text-slate-500">
                            {s.admissionNo} &middot;{" "}
                            <span className="text-emerald-700">View Calendar &rarr;</span>
                          </p>
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-800">
                            Grade {s.grade}
                          </span>
                          <MediumBadge medium={s.medium} size="xs" />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{s.parentName}</p>
                        <a
                          href={`tel:${s.parentPhone.replace(/\s+/g, "")}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                        >
                          <Phone className="h-3 w-3" />
                          {s.parentPhone}
                        </a>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {s.dateOfBirth ? (
                          <p>
                            {s.dateOfBirth}
                            {age != null ? ` (${age} yrs)` : ""}
                          </p>
                        ) : (
                          <p className="text-slate-400">DOB not set</p>
                        )}
                        {s.address && (
                          <p className="mt-0.5 inline-flex items-center gap-1 text-slate-500">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span>{s.address}</span>
                          </p>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <a
                              href={buildParentPortalWhatsAppUrl(s)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg p-2 text-emerald-600 transition hover:bg-emerald-50 hover:text-emerald-800"
                              title="Share Parent Portal info via WhatsApp"
                            >
                              <MessageCircle className="h-4 w-4" />
                            </a>
                            <button
                              type="button"
                              onClick={() => openEdit(s)}
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-emerald-50 hover:text-emerald-800"
                              title="Edit student"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(s)}
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-rose-50 hover:text-rose-700"
                              title="Delete student"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Register / Edit Student Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingId ? "Edit Student Details" : "Register New Student"}
                </h2>
                {!editingId && (
                  <p className="text-xs text-slate-500">
                    The student will immediately appear in their class teacher&apos;s roll and Parent Portal.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Admission / Index No *
                  </label>
                  <input
                    required
                    value={form.admissionNo}
                    onChange={(e) => setForm({ ...form, admissionNo: e.target.value })}
                    placeholder="e.g. NRS-0351"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={form.dateOfBirth}
                    onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Student Full Name *
                </label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Student's full name"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Grade (1–11) *
                  </label>
                  <select
                    value={form.grade}
                    onChange={(e) => setForm({ ...form, grade: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {GRADES.map((g) => (
                      <option key={g} value={g}>
                        Grade {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Medium *
                  </label>
                  <select
                    value={form.medium}
                    onChange={(e) =>
                      setForm({ ...form, medium: e.target.value as Medium })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {MEDIUMS.map((m) => (
                      <option key={m} value={m}>
                        {MEDIUM_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Parent / Guardian Name (optional)
                  </label>
                  <input
                    value={form.parentName}
                    onChange={(e) => setForm({ ...form, parentName: e.target.value })}
                    placeholder="e.g. M.H. Nizam"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Parent Phone (optional)
                  </label>
                  <input
                    value={form.parentPhone}
                    onChange={(e) => setForm({ ...form, parentPhone: e.target.value })}
                    placeholder="e.g. 0771234567"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Address / Village Area
                  </label>
                  <input
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="e.g. Dadalla West, Galle"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Enrollment Date * (attendance % starts here)
                  </label>
                  <input
                    type="date"
                    required
                    value={form.enrolledDate}
                    onChange={(e) => setForm({ ...form, enrolledDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#0f5132] px-5 py-2 text-sm font-bold text-white hover:bg-[#0b3d25] disabled:opacity-60"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Save Changes"
                    : "Register Student"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Year-End / Grade Promotion Modal */}
      {promoteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Promote Student Grades
                </h2>
                <p className="text-xs text-slate-500">
                  Move students up to the next grade for the new academic year. All past attendance remains saved under their previous grade.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPromoteOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {promoteFeedback && (
              <div
                className={`mb-4 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                  promoteFeedback.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                {promoteFeedback.text}
              </div>
            )}

            {/* Mode Switcher */}
            <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setPromoteMode("SINGLE_GRADE")}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  promoteMode === "SINGLE_GRADE"
                    ? "bg-white text-emerald-950 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Single Grade (e.g. Gr 1 &rarr; Gr 2)
              </button>
              <button
                type="button"
                onClick={() => setPromoteMode("ALL_SCHOOL")}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  promoteMode === "ALL_SCHOOL"
                    ? "bg-white text-emerald-950 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Entire School (Year-End)
              </button>
            </div>

            {promoteMode === "SINGLE_GRADE" ? (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Current Grade
                    </label>
                    <select
                      value={promoteFromGrade}
                      onChange={(e) => setPromoteFromGrade(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {GRADES.map((g) => (
                        <option key={g} value={g}>
                          Grade {g} {g < 11 ? `→ Grade ${g + 1}` : "→ Graduate / Archive"}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Medium
                    </label>
                    <select
                      value={promoteMedium}
                      onChange={(e) => setPromoteMedium(e.target.value as "ALL" | Medium)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="ALL">All Mediums</option>
                      {MEDIUMS.map((m) => (
                        <option key={m} value={m}>
                          {MEDIUM_LABELS[m]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {(() => {
                  const row = promotePreview.find((r) => r.grade === promoteFromGrade);
                  const count =
                    promoteMedium === "ALL"
                      ? row?.total ?? 0
                      : row?.byMedium?.[promoteMedium] ?? 0;
                  return (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-sm text-emerald-950">
                      <p className="flex items-center gap-1.5 font-bold">
                        <ArrowUpRight className="h-4 w-4 text-emerald-700" />
                        <span>
                          {count} student{count === 1 ? "" : "s"} will move{" "}
                          {promoteFromGrade < 11
                            ? `from Grade ${promoteFromGrade} to Grade ${promoteFromGrade + 1}`
                            : "from Grade 11 to Graduated (Inactive)"}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-emerald-800">
                        Note: To avoid mixing with current Grade {Math.min(11, promoteFromGrade + 1)} students, promote higher grades first or use <strong>Entire School (Year-End)</strong>.
                      </p>
                    </div>
                  );
                })()}
              </div>
            ) : (
              <div className="space-y-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={graduateGrade11}
                    onChange={(e) => setGraduateGrade11(e.target.checked)}
                    className="h-4 w-4 rounded accent-emerald-700"
                  />
                  Mark current Grade 11 students as Graduated (Archived) before moving Grade 10 &rarr; 11
                </label>

                <div className="max-h-60 overflow-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Current</th>
                        <th className="px-3 py-2">Students</th>
                        <th className="px-3 py-2">New Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {promotePreview.map((r) => (
                        <tr key={r.grade}>
                          <td className="px-3 py-2 font-bold">Grade {r.grade}</td>
                          <td className="px-3 py-2">{r.total}</td>
                          <td className="px-3 py-2 font-semibold text-emerald-800">
                            {r.nextGrade ? `Grade ${r.nextGrade}` : graduateGrade11 ? "Graduated (Archived)" : "Stays Grade 11"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPromoteOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handlePromote}
                disabled={promoting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f5132] px-5 py-2 text-sm font-bold text-white hover:bg-[#0b3d25] disabled:opacity-60"
              >
                <GraduationCap className="h-4 w-4" />
                <span>{promoting ? "Promoting..." : "Confirm Promotion"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function StudentsPage() {
  return (
    <Suspense fallback={<div className="h-48 animate-pulse rounded-2xl bg-white/60" />}>
      <StudentsDirectoryInner />
    </Suspense>
  );
}
