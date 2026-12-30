"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  BookOpenCheck,
  CalendarOff,
  CheckCircle2,
  CheckSquare,
  CloudUpload,
  FileSpreadsheet,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import type { SessionUser } from "@/lib/auth";
import { SCHOOL_INFO } from "@/lib/constants";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
  mobilePrimary?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Dashboard",
    shortLabel: "Home",
    icon: LayoutDashboard,
    mobilePrimary: true,
  },
  {
    href: "/attendance",
    label: "Mark Attendance",
    shortLabel: "Mark",
    icon: CheckSquare,
    mobilePrimary: true,
  },
  {
    href: "/alerts",
    label: "Absentee Alerts",
    shortLabel: "Alerts",
    icon: AlertTriangle,
    mobilePrimary: true,
  },
  {
    href: "/reports",
    label: "Reports & Export",
    shortLabel: "Reports",
    icon: BarChart3,
    mobilePrimary: true,
  },
  {
    href: "/students",
    label: "Students",
    shortLabel: "Students",
    icon: Users,
  },
  {
    href: "/import",
    label: "Import CSV / Sheets",
    shortLabel: "Import",
    icon: FileSpreadsheet,
    adminOnly: true,
  },
  {
    href: "/holidays",
    label: "Sunday Holidays",
    shortLabel: "Holidays",
    icon: CalendarOff,
    adminOnly: true,
  },
  {
    href: "/sync",
    label: "Google Sheets Backup",
    shortLabel: "Backup",
    icon: CloudUpload,
    adminOnly: true,
  },
  {
    href: "/teachers",
    label: "Teachers & Access",
    shortLabel: "Teachers",
    icon: UserCog,
    adminOnly: true,
  },
];

export function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Change Password modal state
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState(false);
  const [dismissedDefaultBanner, setDismissedDefaultBanner] = useState(false);

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.adminOnly || user.role === "ADMIN"
  );
  const mobileBottomNav = visibleNav.filter((item) => item.mobilePrimary);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  function openChangePassword() {
    setDrawerOpen(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPwError(null);
    setPwSuccess(false);
    setPwOpen(true);
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError(null);
    if (newPassword.length < 6) {
      setPwError("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("New password and confirmation do not match.");
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwError(data.error || "Could not change password.");
        return;
      }
      setPwSuccess(true);
      setDismissedDefaultBanner(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      router.refresh();
    } catch {
      setPwError("Network error while changing password.");
    } finally {
      setPwSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f5f7f4] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-emerald-950/10 bg-[#0f5132] text-white lg:flex">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-amber-200 ring-1 ring-amber-300/30">
            <BookOpenCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-white">
              {SCHOOL_INFO.shortName}
            </p>
            <p className="truncate text-xs text-emerald-200/90">
              {SCHOOL_INFO.location}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-white text-emerald-950 shadow-xs"
                    : "text-emerald-100/90 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-white/10 p-4">
          <div className="rounded-xl bg-black/15 px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-white">{user.name}</p>
            <p className="truncate text-xs text-emerald-200/80">
              {user.role === "ADMIN"
                ? "Administrator"
                : `${user.assignments.length} Assigned Class${
                    user.assignments.length === 1 ? "" : "es"
                  }`}
            </p>
          </div>
          <button
            type="button"
            onClick={openChangePassword}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-emerald-100 transition hover:bg-white/15 hover:text-white"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Change Password</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20 disabled:opacity-60"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{loggingOut ? "Signing out..." : "Sign Out"}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-emerald-950/10 bg-[#0f5132] px-4 py-3 text-white shadow-xs lg:hidden">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-amber-200">
            <BookOpenCheck className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-bold leading-tight">{SCHOOL_INFO.shortName}</p>
            <p className="text-[11px] text-emerald-200">{SCHOOL_INFO.location}</p>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
      </header>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="fixed inset-y-0 right-0 flex w-72 max-w-[85vw] flex-col bg-[#0f5132] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
              <div>
                <p className="text-sm font-bold">{SCHOOL_INFO.name}</p>
                <p className="text-xs text-emerald-200">{user.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium ${
                      active
                        ? "bg-white text-emerald-950"
                        : "text-emerald-100 hover:bg-white/10"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="space-y-2 border-t border-white/10 p-4">
              <button
                type="button"
                onClick={openChangePassword}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white"
              >
                <KeyRound className="h-4 w-4" />
                <span>Change Password</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white"
              >
                <LogOut className="h-4 w-4" />
                <span>{loggingOut ? "Signing out..." : "Sign Out"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="pb-24 lg:pb-10 lg:pl-64">
        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8">
          {/* Gentle Default Password Reminder Banner */}
          {user.mustChangePassword && !dismissedDefaultBanner && (
            <div className="mb-5 flex flex-col gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5 text-xs sm:text-sm">
                <KeyRound className="h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  You are currently using a <strong>default password</strong>. You can set your own personal password anytime.
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={openChangePassword}
                  className="rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
                >
                  Change Password
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedDefaultBanner(true)}
                  className="rounded-lg p-1 text-amber-700 hover:bg-amber-100"
                  aria-label="Dismiss"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {children}
        </div>
      </main>

      {/* Change Password Modal */}
      {pwOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-emerald-700" />
                <h2 className="text-lg font-bold text-slate-900">Change Password</h2>
              </div>
              <button
                type="button"
                onClick={() => setPwOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {pwError && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {pwError}
              </div>
            )}

            {pwSuccess ? (
              <div className="space-y-4 py-2 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                <div>
                  <p className="text-base font-bold text-slate-900">
                    Password Updated!
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Use your new password the next time you sign in.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPwOpen(false)}
                  className="w-full rounded-xl bg-[#0f5132] py-2.5 text-sm font-bold text-white hover:bg-[#0b3d25]"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleChangePassword} className="space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Current Password *
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    New Password * (at least 6 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Confirm New Password *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPwOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={pwSaving}
                    className="rounded-xl bg-[#0f5132] px-5 py-2 text-sm font-bold text-white hover:bg-[#0b3d25] disabled:opacity-60"
                  >
                    {pwSaving ? "Saving..." : "Update Password"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden">
        <div className="grid grid-cols-4">
          {mobileBottomNav.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold transition ${
                  active ? "text-emerald-800" : "text-slate-500"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${active ? "text-emerald-700" : "text-slate-400"}`}
                />
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
