"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  BookOpenCheck,
  CalendarOff,
  CheckSquare,
  CloudUpload,
  FileSpreadsheet,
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

        <div className="border-t border-white/10 p-4">
          <div className="mb-3 rounded-xl bg-black/15 px-3 py-2.5">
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
            <nav className="flex-1 space-y-1 p-3">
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
            <div className="border-t border-white/10 p-4">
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
          {children}
        </div>
      </main>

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
