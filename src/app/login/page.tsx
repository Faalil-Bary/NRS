"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpenCheck, Lock, Mail, ShieldCheck, Users } from "lucide-react";
import { SCHOOL_INFO } from "@/lib/constants";

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
        return;
      }
      router.push(data.user.role === "TEACHER" ? "/attendance" : "/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(id: string, pass: string) {
    setIdentifier(id);
    setPassword(pass);
    setError(null);
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-[#0f5132] via-[#135d3b] to-[#f5f7f4] px-4 py-10">
      <div className="w-full max-w-md">
        {/* School Branding */}
        <div className="mb-6 text-center text-white">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 text-amber-200 shadow-lg ring-1 ring-amber-300/40 backdrop-blur-xs">
            <BookOpenCheck className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            {SCHOOL_INFO.name}
          </h1>
          <p className="mt-1 text-sm font-medium text-emerald-100">
            {SCHOOL_INFO.location} &middot; Grades 1–11 (English, Sinhala, Tamil)
          </p>
        </div>

        {/* Login Card */}
        <div className="rounded-2xl border border-emerald-950/10 bg-white p-6 shadow-xl sm:p-8">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-slate-900">
              Teacher & Admin Sign In
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Sign in with your email address or phone number to mark Sunday attendance.
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="identifier"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Email or Phone Number
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="identifier"
                  type="text"
                  required
                  autoComplete="username"
                  placeholder="admin@nrsdadalla.lk or 0771000001"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#0f5132] py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0b3d25] active:scale-[0.99] disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          {/* Quick Demo Accounts */}
          <div className="mt-6 rounded-xl border border-emerald-900/10 bg-emerald-50/60 p-3.5">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Demo Accounts (click to autofill)</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillDemo("admin@nrsdadalla.lk", "admin123")}
                className="rounded-lg border border-emerald-800/15 bg-white px-2.5 py-2 text-left text-xs transition hover:border-emerald-600"
              >
                <p className="font-bold text-emerald-950">Admin / Principal</p>
                <p className="truncate text-slate-500">admin@nrsdadalla.lk</p>
              </button>
              <button
                type="button"
                onClick={() => fillDemo("farook@nrsdadalla.lk", "teacher123")}
                className="rounded-lg border border-emerald-800/15 bg-white px-2.5 py-2 text-left text-xs transition hover:border-emerald-600"
              >
                <p className="font-bold text-emerald-950">Class Teacher</p>
                <p className="truncate text-slate-500">farook@nrsdadalla.lk</p>
              </button>
            </div>
          </div>
        </div>

        {/* Parent Portal Card */}
        <Link
          href="/parent"
          className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-emerald-900/15 bg-white p-4 shadow-md transition hover:border-emerald-600 hover:bg-emerald-50/40"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">
                Parent Attendance Portal
              </p>
              <p className="text-xs text-slate-500">
                Parents can view their children&apos;s Sunday attendance here
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-emerald-800" />
        </Link>
      </div>
    </div>
  );
}
