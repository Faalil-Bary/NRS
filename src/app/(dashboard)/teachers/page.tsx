"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Mail,
  Pencil,
  Phone,
  Plus,
  Shield,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { MediumBadge } from "@/components/MediumBadge";
import {
  GRADES,
  MEDIUM_LABELS,
  MEDIUMS,
  type Medium,
  type UserRole,
} from "@/lib/constants";

interface Assignment {
  grade: number;
  medium: Medium;
}

interface TeacherRecord {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  active: boolean;
  assignments: Assignment[];
}

export default function TeachersPage() {
  const [users, setUsers] = useState<TeacherRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("TEACHER");
  const [active, setActive] = useState(true);
  const [assignments, setAssignments] = useState<Assignment[]>([]);

  async function loadUsers() {
    setLoading(true);
    try {
      const res = await fetch("/api/teachers");
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  function openAdd() {
    setEditingId(null);
    setName("");
    setEmail("");
    setPhone("");
    setPassword("nrs12345");
    setRole("TEACHER");
    setActive(true);
    setAssignments([]);
    setError(null);
    setModalOpen(true);
  }

  function openEdit(u: TeacherRecord) {
    setEditingId(u.id);
    setName(u.name);
    setEmail(u.email);
    setPhone(u.phone ?? "");
    setPassword("");
    setRole(u.role);
    setActive(u.active);
    setAssignments(u.assignments);
    setError(null);
    setModalOpen(true);
  }

  function toggleAssignment(grade: number, medium: Medium) {
    setAssignments((prev) => {
      const exists = prev.some((a) => a.grade === grade && a.medium === medium);
      if (exists) {
        return prev.filter((a) => !(a.grade === grade && a.medium === medium));
      }
      return [...prev, { grade, medium }];
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const url = editingId ? `/api/teachers/${editingId}` : "/api/teachers";
      const method = editingId ? "PATCH" : "POST";
      const payload: Record<string, unknown> = {
        name,
        email,
        phone: phone || null,
        role,
        active,
        assignments: role === "ADMIN" ? [] : assignments,
      };
      if (password.trim()) {
        payload.password = password.trim();
      } else if (!editingId) {
        setError("Password (min 6 characters) is required for new accounts.");
        setSaving(false);
        return;
      }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save account.");
        return;
      }
      setModalOpen(false);
      loadUsers();
    } catch {
      setError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(u: TeacherRecord) {
    if (!window.confirm(`Remove or deactivate ${u.name}?`)) return;
    const res = await fetch(`/api/teachers/${u.id}`, { method: "DELETE" });
    if (res.ok) loadUsers();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Teachers & Class Access
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create teacher accounts and assign their Sunday classes (Grade 1–11 &times; Medium).
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0f5132] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0b3d25]"
        >
          <Plus className="h-4 w-4" />
          <span>Add Teacher / Admin</span>
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {users.map((u) => (
            <div
              key={u.id}
              className={`rounded-2xl border bg-white p-5 shadow-xs ${
                u.active ? "border-slate-200/80" : "border-slate-200 opacity-60"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">{u.name}</h3>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        u.role === "ADMIN"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {u.role === "ADMIN" ? (
                        <Shield className="h-3 w-3" />
                      ) : (
                        <UserCheck className="h-3 w-3" />
                      )}
                      {u.role}
                    </span>
                    {!u.active && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                        Inactive
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3.5 w-3.5" />
                      {u.email}
                    </span>
                    {u.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5" />
                        {u.phone}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(u)}
                    className="rounded-lg p-2 text-slate-500 hover:bg-emerald-50 hover:text-emerald-800"
                    title="Edit"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(u)}
                    className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                    title="Remove"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3">
                {u.role === "ADMIN" ? (
                  <p className="text-xs font-medium text-emerald-800">
                    Full access to all Grades (1–11), all Mediums, imports, reports, and user management.
                  </p>
                ) : u.assignments.length === 0 ? (
                  <p className="text-xs text-amber-700">No classes assigned yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {u.assignments.map((a) => (
                      <span
                        key={`${a.grade}-${a.medium}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700"
                      >
                        <span>Grade {a.grade}</span>
                        <MediumBadge medium={a.medium} size="xs" />
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingId ? "Edit Teacher / Admin" : "Add Teacher / Admin"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Full Name *
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Usthadh M.R. Fareed"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Role *
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="TEACHER">Class Teacher</option>
                    <option value="ADMIN">Administrator / Principal</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="teacher@nrsdadalla.lk"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Phone Number (can also be used to sign in)
                  </label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0771234567"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {editingId
                      ? "Reset Password (leave blank to keep current)"
                      : "Default Password * (teacher can change after login)"}
                  </label>
                  <input
                    type={editingId ? "password" : "text"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={editingId ? "••••••••" : "e.g. nrs12345"}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                {editingId && (
                  <div className="flex items-end pb-2">
                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={(e) => setActive(e.target.checked)}
                        className="h-4 w-4 rounded accent-emerald-700"
                      />
                      Account Active
                    </label>
                  </div>
                )}
              </div>

              {/* Interactive Grade × Medium Assignment Matrix */}
              {role === "TEACHER" && (
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
                    Assigned Classes ({assignments.length} selected)
                  </p>
                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    <table className="w-full text-center text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 text-left font-bold">Grade</th>
                          {MEDIUMS.map((m) => (
                            <th key={m} className="px-2 py-2 font-bold">
                              {MEDIUM_LABELS[m]}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {GRADES.map((g) => (
                          <tr key={g}>
                            <td className="px-3 py-1.5 text-left font-semibold text-slate-800">
                              Grade {g}
                            </td>
                            {MEDIUMS.map((m) => {
                              const selected = assignments.some(
                                (a) => a.grade === g && a.medium === m
                              );
                              return (
                                <td key={m} className="px-2 py-1.5">
                                  <button
                                    type="button"
                                    onClick={() => toggleAssignment(g, m)}
                                    className={`inline-flex h-7 w-full max-w-24 items-center justify-center gap-1 rounded-lg border text-[11px] font-bold transition ${
                                      selected
                                        ? "border-emerald-700 bg-emerald-700 text-white"
                                        : "border-slate-200 bg-white text-slate-400 hover:border-emerald-400 hover:text-emerald-700"
                                    }`}
                                  >
                                    {selected ? (
                                      <>
                                        <Check className="h-3 w-3" /> Assigned
                                      </>
                                    ) : (
                                      "Assign"
                                    )}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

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
                  {saving ? "Saving..." : editingId ? "Save Changes" : "Create Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
