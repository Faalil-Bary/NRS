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
  mainSheetName: string;
  autoSyncOnAttendance: boolean;
  lastSyncedAt: string | null;
  lastSyncStatus: string | null;
  lastSyncMessage: string | null;
}

function generateAppsScriptSnippet(secret: string): string {
  const safeSecret = (secret || "CHANGE_ME_TO_MATCH_APP_SECRET").replace(/"/g, '\\"');
  return `const SYNC_SECRET = "${safeSecret}";

function headerMatchesDate(cellValue, isoDate) {
  const parts = isoDate.split("-");
  const y = Number(parts[0]), m = Number(parts[1]), d = Number(parts[2]);
  if (cellValue instanceof Date && !isNaN(cellValue.getTime())) {
    return cellValue.getFullYear() === y && cellValue.getMonth() + 1 === m && cellValue.getDate() === d;
  }
  const s = String(cellValue || "").trim();
  if (!s) return false;
  return s === isoDate || s === m + "/" + d || s === (m < 10 ? "0" + m : m) + "/" + (d < 10 ? "0" + d : d) || s === d + "/" + m + "/" + y;
}

function handleLiveAttendanceUpdate(ss, payload) {
  const sheetName = (payload.mainSheetName || "").trim();
  const sheet = sheetName ? ss.getSheetByName(sheetName) : ss.getSheets()[0];
  if (!sheet) return { ok: false, error: "Could not find sheet tab: " + sheetName };

  const sessionDate = payload.sessionDate;
  const records = payload.records || [];
  if (!sessionDate || !records.length) return { ok: true, updatedRows: 0 };

  const lastRow = sheet.getLastRow();
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

  let admColIdx = 1;
  for (let c = 0; c < headers.length; c++) {
    const h = String(headers[c] || "").trim().toUpperCase();
    if (h.indexOf("ADMISSION") !== -1 || h.indexOf("INDEX") !== -1) { admColIdx = c; break; }
  }

  let dateColIdx = -1, parentsMeetingColIdx = -1;
  for (let c = 0; c < headers.length; c++) {
    if (headerMatchesDate(headers[c], sessionDate)) { dateColIdx = c; break; }
    const h = String(headers[c] || "").trim().toUpperCase();
    if (h.indexOf("PARENTS") !== -1 && h.indexOf("MEETING") !== -1) parentsMeetingColIdx = c;
  }

  const p = sessionDate.split("-");
  const shortHeader = Number(p[1]) + "/" + Number(p[2]);
  if (dateColIdx === -1) {
    if (parentsMeetingColIdx !== -1) { sheet.insertColumnBefore(parentsMeetingColIdx + 1); dateColIdx = parentsMeetingColIdx; }
    else { dateColIdx = lastCol; }
    sheet.getRange(1, dateColIdx + 1).setValue(shortHeader);
    if (lastRow >= 2 && sheet.getRange(2, admColIdx + 1).getValue() === "") {
      sheet.getRange(2, dateColIdx + 1).insertCheckboxes().setValue(true);
    }
  }

  const admVals = sheet.getRange(1, admColIdx + 1, lastRow, 1).getValues();
  const rowByAdm = {};
  for (let r = 1; r < admVals.length; r++) {
    const adm = String(admVals[r][0] || "").trim().toUpperCase();
    if (adm) rowByAdm[adm] = r + 1;
  }

  let updatedRows = 0;
  for (let i = 0; i < records.length; i++) {
    const rowNum = rowByAdm[String(records[i].admissionNo || "").trim().toUpperCase()];
    if (!rowNum) continue;
    const cell = sheet.getRange(rowNum, dateColIdx + 1);
    cell.insertCheckboxes();
    cell.setValue(records[i].status === "PRESENT");
    updatedRows++;
  }
  return { ok: true, updatedRows: updatedRows, columnHeader: shortHeader, sheetName: sheet.getName() };
}

function handleFullBackup(ss, payload) {
  const sheetsData = payload.sheets || {};
  const names = Object.keys(sheetsData);
  for (let i = 0; i < names.length; i++) {
    const rows = sheetsData[names[i]];
    if (!Array.isArray(rows) || rows.length === 0) continue;
    let sheet = ss.getSheetByName(names[i]) || ss.insertSheet(names[i]);
    sheet.clearContents();
    sheet.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
    sheet.getRange(1, 1, 1, rows[0].length).setBackground("#0f5132").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return { ok: true, sheetsUpdated: names.length };
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || "{}");
    if (SYNC_SECRET && payload.secret !== SYNC_SECRET) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: "Invalid sync secret." })).setMimeType(ContentService.MimeType.JSON);
    }
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const res = payload.action === "updateAttendance" ? handleLiveAttendanceUpdate(ss, payload) : handleFullBackup(ss, payload);
    return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) })).setMimeType(ContentService.MimeType.JSON);
  }
}`;
}

export default function GoogleSheetsSyncPage() {
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<SyncConfigState>({
    webhookUrl: "",
    syncSecret: "",
    mainSheetName: "",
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
          mainSheetName: config.mainSheetName,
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
        text: "Google Sheets live sync settings saved.",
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
      const saveRes = await fetch("/api/sync", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          webhookUrl: config.webhookUrl,
          syncSecret: config.syncSecret,
          mainSheetName: config.mainSheetName,
          autoSyncOnAttendance: config.autoSyncOnAttendance,
        }),
      });
      if (!saveRes.ok) {
        const d = await saveRes.json();
        setBanner({
          type: "error",
          text: d.error || "Please enter a valid Webhook URL first.",
        });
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
      setBanner({
        type: "error",
        text: "Network error while syncing to Google Sheets.",
      });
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
            Google Sheets Live Sync &amp; Backup
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Updates TRUE/FALSE checkboxes directly in your existing Google Sheet whenever attendance is saved (preserving all formulas!), plus one-click 4-tab full backups.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSyncNow}
          disabled={syncing || !config.webhookUrl.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0f5132] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0b3d25] disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
          <span>{syncing ? "Syncing..." : "Run Full Backup Now"}</span>
        </button>
      </div>

      {/* Status Cards */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Sync Status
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
              ? `Last synced: ${new Date(config.lastSyncedAt).toLocaleString()}`
              : "No sync completed yet"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Live Checkbox Sync
          </p>
          <p className="mt-1.5 text-base font-bold text-slate-900">
            {config.autoSyncOnAttendance ? "Enabled" : "Disabled"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Matches Admission No + Sunday column in{" "}
            <strong>{config.mainSheetName || "first sheet tab"}</strong>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Database Records
          </p>
          <p className="mt-1.5 text-base font-bold text-slate-900">
            {loading ? "–" : `${stats.studentCount} Students · ${stats.recordCount} Marks`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Full backup writes to 4 separate backup tabs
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

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Existing Attendance Sheet Tab Name (optional)
            </label>
            <input
              type="text"
              placeholder="Leave blank to use the 1st tab (e.g. Sheet1)"
              value={config.mainSheetName}
              onChange={(e) => setConfig({ ...config, mainSheetName: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Sync Secret Key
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
            Update my existing Google Sheet live whenever a teacher or admin saves Sunday attendance (TRUE/FALSE checkboxes — keeps all formulas intact!)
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
              2-Minute Setup Guide (Works Directly With Your Existing Google Sheet)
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
            Open your existing Nabaviyyah Religious School Google Sheet and click{" "}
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
            Copy the generated <strong>Web app URL</strong> (ends with <code>/exec</code>), paste it above, and click <strong>Save Settings</strong>. Now whenever a teacher saves Sunday attendance, your Google Sheet checkboxes update automatically!
          </li>
        </ol>

        <pre className="max-h-80 overflow-auto rounded-xl bg-slate-950 p-4 text-xs leading-relaxed text-emerald-200">
          <code>{scriptCode}</code>
        </pre>
      </div>
    </div>
  );
}
