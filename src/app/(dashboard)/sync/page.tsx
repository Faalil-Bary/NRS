"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CloudUpload,
  Copy,
  KeyRound,
  RefreshCw,
  Save,
  ShieldCheck,
} from "lucide-react";

interface SyncConfigState {
  webhookUrl: string;
  syncSecret: string;
  autoSyncOnAttendance: boolean;
  lastSyncedAt: string | null;
  lastSyncStatus: string | null;
  lastSyncMessage: string | null;
}

function generateAppsScriptSnippet(secret: string): string {
  const safeSecret = (secret || "CHANGE_ME_TO_MATCH_APP_SECRET").replace(/"/g, '\\"');
  return `const SYNC_SECRET = "${safeSecret}";

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || "{}");

    if (SYNC_SECRET && payload.secret !== SYNC_SECRET) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: "Invalid sync secret." })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheetsData = payload.sheets || {};
    const sheetNames = Object.keys(sheetsData);

    for (let i = 0; i < sheetNames.length; i++) {
      const name = sheetNames[i];
      const rows = sheetsData[name];
      if (!Array.isArray(rows) || rows.length === 0) continue;

      let sheet = ss.getSheetByName(name);
      if (!sheet) {
        sheet = ss.insertSheet(name);
      } else {
        sheet.clearContents();
      }

      sheet.getRange(1, 1, rows.length, rows[0].length).setValues(rows);

      const header = sheet.getRange(1, 1, 1, rows[0].length);
      header.setBackground("#0f5132");
      header.setFontColor("#ffffff");
      header.setFontWeight("bold");
      sheet.setFrozenRows(1);
    }

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, updatedAt: new Date().toISOString() })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}`;
}

export default function GoogleSheetsSyncPage() {
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<SyncConfigState>({
    webhookUrl: "",
    syncSecret: "",
    autoSyncOnAttendance: true,
    lastSyncedAt: null,
    lastSyncStatus: null,
    lastSyncMessage: null,
  });
  const [stats, setStats] = useState({ studentCount: 0, recordCount: 0 });
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  async function loadConfig() {
    setLoading(true);
    try {
      const res = await fetch("/api/sync");
      if (res.ok) {
        const data = await res.json();
        setConfig(data.config);
        setStats(data.stats);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadConfig();
  }, []);

  function generateRandomSecret() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
    let out = "NRS-";
    for (let i = 0; i < 20; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    setConfig((prev) => ({ ...prev, syncSecret: out }));
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      const res = await fetch("/api/sync", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          webhookUrl: config.webhookUrl,
          syncSecret: config.syncSecret,
          autoSyncOnAttendance: config.autoSyncOnAttendance,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || "Could not save settings." });
        return;
      }
      setBanner({
        type: "success",
        text: "Google Sheets backup settings saved.",
      });
    } catch {
      setBanner({ type: "error", text: "Network error saving settings." });
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncNow() {
    setSyncing(true);
    setBanner(null);
    try {
      // Save latest inputs first so user doesn't have to click two buttons
      const saveRes = await fetch("/api/sync", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          webhookUrl: config.webhookUrl,
          syncSecret: config.syncSecret,
          autoSyncOnAttendance: config.autoSyncOnAttendance,
        }),
      });
      if (!saveRes.ok) {
        const d = await saveRes.json();
        setBanner({ type: "error", text: d.error || "Please enter a valid Webhook URL first." });
        return;
      }

      const res = await fetch("/api/sync", { method: "POST" });
      const data = await res.json();
      setBanner({
        type: data.ok ? "success" : "error",
        text: data.message || (data.ok ? "Backup synced!" : "Sync failed."),
      });
      await loadConfig();
    } catch {
      setBanner({ type: "error", text: "Network error while syncing to Google Sheets." });
    } finally {
      setSyncing(false);
    }
  }

  const scriptCode = useMemo(
    () => generateAppsScriptSnippet(config.syncSecret),
    [config.syncSecret]
  );

  async function copyScript() {
    await navigator.clipboard.writeText(scriptCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Google Sheets Backup &amp; Sync
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Automatically keep a live backup of all students, class summaries, and Sunday attendance in your school&apos;s Google Sheet.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSyncNow}
          disabled={syncing || !config.webhookUrl.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0f5132] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0b3d25] disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
          <span>{syncing ? "Syncing to Google Sheets..." : "Sync All Data Now"}</span>
        </button>
      </div>

      {/* Status Card */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Backup Status
          </p>
          <p className="mt-1.5 flex items-center gap-2 text-base font-bold">
            {config.webhookUrl.trim() ? (
              config.lastSyncStatus === "ERROR" ? (
                <span className="text-rose-700">Last Sync Failed</span>
              ) : (
                <span className="text-emerald-700">Connected</span>
              )
            ) : (
              <span className="text-amber-700">Not Configured Yet</span>
            )}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {config.lastSyncedAt
              ? `Last backup: ${new Date(config.lastSyncedAt).toLocaleString()}`
              : "No backup pushed yet"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Data Included in Backup
          </p>
          <p className="mt-1.5 text-base font-bold text-slate-900">
            {loading ? "–" : `${stats.studentCount} Students · ${stats.recordCount} Marks`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            4 tabs: Students, Classwise, Matrix &amp; Log
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Auto-Sync Mode
          </p>
          <p className="mt-1.5 text-base font-bold text-slate-900">
            {config.autoSyncOnAttendance ? "Automatic" : "Manual Only"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {config.autoSyncOnAttendance
              ? "Updates Google Sheet after every attendance save"
              : "Syncs only when you click Sync Now"}
          </p>
        </div>
      </div>

      {banner && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
            banner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {banner.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {config.lastSyncMessage && !banner && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
          <strong>Last Sync Note:</strong> {config.lastSyncMessage}
        </div>
      )}

      {/* Configuration Form */}
      <form
        onSubmit={handleSaveSettings}
        className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
      >
        <div className="flex items-center gap-2">
          <CloudUpload className="h-5 w-5 text-emerald-700" />
          <h2 className="text-base font-bold text-slate-900">
            Google Sheets Connection Settings
          </h2>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Google Apps Script Web App URL
          </label>
          <input
            type="url"
            placeholder="https://script.google.com/macros/s/AKfycb.../exec"
            value={config.webhookUrl}
            onChange={(e) => setConfig({ ...config, webhookUrl: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Sync Secret Key (protects your Google Sheet from unauthorized writes)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="e.g. NRS-SecretKey2026"
              value={config.syncSecret}
              onChange={(e) => setConfig({ ...config, syncSecret: e.target.value })}
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600"
            />
            <button
              type="button"
              onClick={generateRandomSecret}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Generate</span>
            </button>
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={config.autoSyncOnAttendance}
            onChange={(e) =>
              setConfig({ ...config, autoSyncOnAttendance: e.target.checked })
            }
            className="h-4 w-4 rounded accent-emerald-700"
          />
          <span>
            Automatically sync backup to Google Sheets whenever a teacher saves attendance or an admin adds/imports students
          </span>
        </label>

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-700/20 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "Saving..." : "Save Settings"}</span>
          </button>
        </div>
      </form>

      {/* 2-Minute Setup Guide + Copyable Apps Script */}
      <div className="space-y-4 rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900">
              2-Minute Setup Guide (100% Free — No Google Cloud Billing Needed)
            </h2>
          </div>
          <button
            type="button"
            onClick={copyScript}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>Copied Script!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Apps Script</span>
              </>
            )}
          </button>
        </div>

        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-600">
          <li>
            Click <strong>Generate</strong> above to create a Sync Secret (it automatically fills into the script below).
          </li>
          <li>
            Open your Nabaviyyah Religious School Google Sheet and click{" "}
            <strong>Extensions &rarr; Apps Script</strong>.
          </li>
          <li>
            Delete any default code, paste the script below, and click <strong>Save</strong>.
          </li>
          <li>
            Click <strong>Deploy &rarr; New deployment &rarr; Select type: Web app</strong>.
            Set <strong>Execute as: Me</strong> and <strong>Who has access: Anyone</strong>, then click <strong>Deploy</strong>.
          </li>
          <li>
            Copy the generated <strong>Web app URL</strong> (ends with <code>/exec</code>), paste it above, and click{" "}
            <strong>Sync All Data Now</strong>!
          </li>
        </ol>

        <pre className="max-h-80 overflow-auto rounded-xl bg-slate-950 p-4 text-xs leading-relaxed text-emerald-200">
          <code>{scriptCode}</code>
        </pre>
      </div>
    </div>
  );
}
