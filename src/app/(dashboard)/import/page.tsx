"use client";

import { useMemo, useState } from "react";
import Papa from "papaparse";
import {
  AlertCircle,
  CalendarCheck2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  Users,
} from "lucide-react";
import { GRADES, normalizeGrade, normalizeMedium } from "@/lib/constants";

type FieldKey =
  | "admissionNo"
  | "fullName"
  | "grade"
  | "medium"
  | "parentName"
  | "parentPhone"
  | "dateOfBirth"
  | "address"
  | "enrolledDate";

const FIELDS: { key: FieldKey; label: string; required: boolean; aliases: string[] }[] = [
  {
    key: "admissionNo",
    label: "Admission / Index No",
    required: true,
    aliases: ["admission", "index", "adm", "reg", "student id", "id"],
  },
  {
    key: "fullName",
    label: "Student Full Name",
    required: true,
    aliases: ["full name", "student name", "name", "student"],
  },
  {
    key: "grade",
    label: "Grade (1–11)",
    required: true,
    aliases: ["grade", "class", "year", "std"],
  },
  {
    key: "medium",
    label: "Medium (English/Sinhala/Tamil)",
    required: true,
    aliases: ["medium", "language", "lang"],
  },
  {
    key: "parentName",
    label: "Parent / Guardian Name",
    required: false,
    aliases: ["parent name", "guardian", "father", "mother", "parent"],
  },
  {
    key: "parentPhone",
    label: "Parent Phone",
    required: false,
    aliases: ["phone", "mobile", "contact", "tel", "whatsapp"],
  },
  {
    key: "dateOfBirth",
    label: "Date of Birth",
    required: false,
    aliases: ["dob", "date of birth", "birth", "birthday"],
  },
  {
    key: "address",
    label: "Address / Village",
    required: false,
    aliases: ["address", "village", "area", "residence", "home"],
  },
  {
    key: "enrolledDate",
    label: "Enrollment Date (YYYY-MM-DD)",
    required: false,
    aliases: ["enrolled", "enrollment", "join", "joined", "admission date"],
  },
];

function guessMapping(headers: string[]): Record<FieldKey, string> {
  const result = {} as Record<FieldKey, string>;
  const used = new Set<string>();
  for (const field of FIELDS) {
    let matched = "";
    for (const h of headers) {
      if (used.has(h)) continue;
      const lower = h.toLowerCase().trim();
      if (field.aliases.some((alias) => lower.includes(alias))) {
        matched = h;
        used.add(h);
        break;
      }
    }
    result[field.key] = matched;
  }
  return result;
}

/**
 * Parses common Google Sheets date headers into YYYY-MM-DD:
 * - 2025-01-05
 * - 05/01/2025 or 5/1/2025 (DD/MM/YYYY — Sri Lanka standard)
 * - 05-01-2025
 * - 05 Jan 2025 / Jan 05 2025
 */
function parseDateHeader(header: string, defaultYear = 2026): string | null {
  const h = header.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(h)) return h;

  // Short M/D format used in NRS Google Sheets (e.g., 1/11, 2/1, 12/6)
  const md = h.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (md) {
    const month = Number(md[1]);
    const day = Number(md[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${defaultYear}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = h.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const first = Number(dmy[1]);
    const second = Number(dmy[2]);
    const year = Number(dmy[3]);
    // If second > 12, assume MM/DD/YYYY; otherwise DD/MM/YYYY (Sri Lanka default)
    const day = second > 12 ? second : first;
    const month = second > 12 ? first : second;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // Fallback for textual dates like "05 Jan 2025" or "Jan 5, 2025"
  if (/[a-zA-Z]{3}/.test(h) && /\d{4}/.test(h)) {
    const parsed = new Date(h);
    if (!Number.isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, "0");
      const d = String(parsed.getDate()).padStart(2, "0");
      if (y >= 2000 && y <= 2100) return `${y}-${m}-${d}`;
    }
  }

  return null;
}

function parseAttendanceMark(val: string | undefined): "PRESENT" | "ABSENT" | null {
  const cleaned = (val ?? "").trim().toUpperCase();
  if (!cleaned || cleaned === "-" || cleaned === "N/A" || cleaned === "HOLIDAY") return null;
  if (["P", "PRESENT", "1", "YES", "Y", "TRUE", "✓", "✔"].includes(cleaned)) return "PRESENT";
  if (["A", "ABSENT", "0", "NO", "N", "FALSE", "X", "✗", "✘"].includes(cleaned)) return "ABSENT";
  return null;
}

export default function ImportStudentsPage() {
  const [activeTab, setActiveTab] = useState<"students" | "attendance">("students");

  // --- Tab 1: Students Import state ---
  const [fileName, setFileName] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<Record<FieldKey, string>>({
    admissionNo: "",
    fullName: "",
    grade: "",
    medium: "",
    parentName: "",
    parentPhone: "",
    dateOfBirth: "",
    address: "",
    enrolledDate: "",
  });
  const [updateExisting, setUpdateExisting] = useState(true);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{
    created: number;
    updated: number;
    skipped: number;
    errors: { row: number; admissionNo: string; reason: string }[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // --- Tab 2: Historical Attendance Import state ---
  const [attFileName, setAttFileName] = useState<string | null>(null);
  const [attHeaders, setAttHeaders] = useState<string[]>([]);
  const [attRows, setAttRows] = useState<Record<string, string>[]>([]);
  const [attAdmCol, setAttAdmCol] = useState<string>("");
  const [gradeOverride, setGradeOverride] = useState<string>("AUTO");
  const [adjustEnrolled, setAdjustEnrolled] = useState(true);
  const [attImporting, setAttImporting] = useState(false);
  const [attError, setAttError] = useState<string | null>(null);
  const [attResult, setAttResult] = useState<{
    importedRecords: number;
    presentCount: number;
    absentCount: number;
    distinctSundays: number;
    distinctStudents: number;
    unmatchedCount: number;
    unmatchedAdmissions: string[];
  } | null>(null);

  function downloadTemplate() {
    const template = [
      "Admission No,Student Name,Grade,Medium,Parent Name,Parent Phone,Date of Birth,Address,Enrolled Date",
      "NRS-0501,Ahamad Firas,Grade 4,English,M.N. Firas,0771234567,2016-05-14,Dadalla West Galle,2026-01-04",
      "NRS-0502,Fathima Aisha,Grade 6,Sinhala,A.R. Nizam,0719876543,2014-08-22,Mahamodara Galle,2026-01-04",
      "NRS-0503,Mohamed Zaid,Grade 9,Tamil,S.M. Kaleel,0765554321,2011-02-10,Wakwella Road Galle,2026-01-04",
    ].join("\n");

    const blob = new Blob([template], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "NRS_Student_Import_Template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadAttendanceTemplate() {
    const template = [
      "Admission No,Student Name,2025-01-05,2025-01-12,2025-01-19,2025-01-26",
      "NRS-0001,Umar Saeed,P,P,A,P",
      "NRS-0002,Fatima Nizam,P,P,P,P",
      "NRS-0013,Danish Ameen,P,A,A,P",
    ].join("\n");

    const blob = new Blob([template], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "NRS_Past_Attendance_Template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleFileChange(file: File | null) {
    if (!file) return;
    setError(null);
    setResult(null);
    setFileName(file.name);

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (parsed) => {
        if (parsed.errors.length > 0 && parsed.data.length === 0) {
          setError(`CSV parse error: ${parsed.errors[0].message}`);
          return;
        }
        const cols = parsed.meta.fields ?? [];
        setHeaders(cols);
        setRawRows(parsed.data);
        setMapping(guessMapping(cols));
      },
      error: (err) => {
        setError(`Unable to read file: ${err.message}`);
      },
    });
  }

  function handleAttendanceFileChange(file: File | null) {
    if (!file) return;
    setAttError(null);
    setAttResult(null);
    setAttFileName(file.name);

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (parsed) => {
        if (parsed.errors.length > 0 && parsed.data.length === 0) {
          setAttError(`CSV parse error: ${parsed.errors[0].message}`);
          return;
        }
        const cols = parsed.meta.fields ?? [];
        setAttHeaders(cols);
        setAttRows(parsed.data);
        const guessedAdm =
          cols.find((c) =>
            ["admission", "index", "adm", "reg", "id"].some((a) =>
              c.toLowerCase().includes(a)
            )
          ) ?? cols[0] ?? "";
        setAttAdmCol(guessedAdm);
      },
      error: (err) => {
        setAttError(`Unable to read file: ${err.message}`);
      },
    });
  }

  // --- Tab 1 computed preview ---
  const mappedPreview = useMemo(() => {
    return rawRows.map((row, idx) => {
      const admissionNo = (mapping.admissionNo ? row[mapping.admissionNo] : "")?.trim() ?? "";
      const fullName = (mapping.fullName ? row[mapping.fullName] : "")?.trim() ?? "";
      const rawGrade = (mapping.grade ? row[mapping.grade] : "")?.trim() ?? "";
      const rawMedium = (mapping.medium ? row[mapping.medium] : "")?.trim() ?? "";
      const parentName = (mapping.parentName ? row[mapping.parentName] : "")?.trim() ?? "";
      const parentPhone = (mapping.parentPhone ? row[mapping.parentPhone] : "")?.trim() ?? "";
      const dateOfBirth = (mapping.dateOfBirth ? row[mapping.dateOfBirth] : "")?.trim() ?? "";
      const address = (mapping.address ? row[mapping.address] : "")?.trim() ?? "";
      const enrolledDate = (mapping.enrolledDate ? row[mapping.enrolledDate] : "")?.trim() ?? "";

      const validGrade = normalizeGrade(rawGrade);
      const validMedium = normalizeMedium(rawMedium);
      const issues: string[] = [];
      if (!admissionNo) issues.push("Missing Admission No");
      if (!fullName) issues.push("Missing Name");
      if (!validGrade) issues.push(`Invalid Grade "${rawGrade}"`);
      if (!validMedium) issues.push(`Invalid Medium "${rawMedium}"`);

      return {
        rowNum: idx + 1,
        admissionNo,
        fullName,
        grade: rawGrade,
        medium: rawMedium,
        parentName,
        parentPhone,
        dateOfBirth,
        address,
        enrolledDate,
        valid: issues.length === 0,
        issues,
      };
    });
  }, [rawRows, mapping]);

  const validRows = useMemo(
    () => mappedPreview.filter((r) => r.valid),
    [mappedPreview]
  );

  // --- Tab 2 computed matrix records ---
  const detectedDateCols = useMemo(() => {
    return attHeaders
      .map((header) => ({ header, date: parseDateHeader(header) }))
      .filter((x): x is { header: string; date: string } => x.date !== null);
  }, [attHeaders]);

  const parsedAttendanceRecords = useMemo(() => {
    if (!attAdmCol || detectedDateCols.length === 0) return [];
    const list: {
      admissionNo: string;
      sessionDate: string;
      status: "PRESENT" | "ABSENT";
      gradeOverride?: number;
    }[] = [];
    const gOverride =
      gradeOverride !== "AUTO" ? Number.parseInt(gradeOverride, 10) : undefined;

    for (const row of attRows) {
      const adm = (row[attAdmCol] ?? "").trim();
      if (!adm) continue;
      for (const col of detectedDateCols) {
        const status = parseAttendanceMark(row[col.header]);
        if (status) {
          list.push({
            admissionNo: adm,
            sessionDate: col.date,
            status,
            ...(gOverride ? { gradeOverride: gOverride } : {}),
          });
        }
      }
    }
    return list;
  }, [attRows, attAdmCol, detectedDateCols, gradeOverride]);

  async function handleImport() {
    if (validRows.length === 0) return;
    setImporting(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/students/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          updateExisting,
          rows: validRows.map((r) => ({
            admissionNo: r.admissionNo,
            fullName: r.fullName,
            grade: r.grade,
            medium: r.medium,
            parentName: r.parentName,
            parentPhone: r.parentPhone,
            dateOfBirth: r.dateOfBirth || null,
            address: r.address || null,
            enrolledDate: r.enrolledDate || null,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Import failed.");
        return;
      }
      setResult(data);
    } catch {
      setError("Network error during import.");
    } finally {
      setImporting(false);
    }
  }

  async function handleAttendanceImport() {
    if (parsedAttendanceRecords.length === 0) return;
    setAttImporting(true);
    setAttError(null);
    setAttResult(null);
    try {
      const res = await fetch("/api/attendance/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          records: parsedAttendanceRecords,
          adjustEnrolledDate: adjustEnrolled,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAttError(data.error || "Historical attendance import failed.");
        return;
      }
      setAttResult(data);
    } catch {
      setAttError("Network error during attendance import.");
    } finally {
      setAttImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Import from Google Sheets / CSV
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Import your student register and last year&apos;s historical attendance directly from Google Sheets.
          </p>
        </div>

        <button
          type="button"
          onClick={activeTab === "students" ? downloadTemplate : downloadAttendanceTemplate}
          className="inline-flex items-center gap-2 rounded-xl border border-emerald-700/20 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100"
        >
          <Download className="h-4 w-4" />
          <span>
            {activeTab === "students"
              ? "Download Student CSV Template"
              : "Download Attendance Matrix Template"}
          </span>
        </button>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveTab("students")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            activeTab === "students"
              ? "bg-[#0f5132] text-white shadow-xs"
              : "text-slate-600 hover:text-emerald-900"
          }`}
        >
          <Users className="h-4 w-4" />
          <span>1. Import Students</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("attendance")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            activeTab === "attendance"
              ? "bg-[#0f5132] text-white shadow-xs"
              : "text-slate-600 hover:text-emerald-900"
          }`}
        >
          <CalendarCheck2 className="h-4 w-4" />
          <span>2. Import Past Attendance</span>
        </button>
      </div>

      {/* TAB 1: STUDENTS IMPORT */}
      {activeTab === "students" ? (
        <>
          <div className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Step 1: Export your student list from Google Sheets
            </h2>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-600">
              <li>
                Open your existing Nabaviyyah Religious School register in <strong>Google Sheets</strong>.
              </li>
              <li>
                Click <strong>File &rarr; Download &rarr; Comma Separated Values (.csv)</strong>.
              </li>
              <li>Upload the `.csv` file below and verify the auto-mapped columns.</li>
            </ol>

            <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-emerald-700/25 bg-emerald-50/40 px-6 py-8 text-center transition hover:border-emerald-600 hover:bg-emerald-50">
              <Upload className="h-8 w-8 text-emerald-700" />
              <p className="mt-2 text-sm font-bold text-emerald-950">
                {fileName ? `Selected: ${fileName}` : "Click to choose a Student Register CSV"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Supports Google Sheets CSV exports (.csv)
              </p>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
              <div className="flex items-center gap-2 text-base font-bold">
                <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                <span>Student Import Complete!</span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-white p-3 shadow-xs">
                  <p className="text-2xl font-bold text-emerald-700">{result.created}</p>
                  <p className="text-xs font-semibold text-slate-500">New Added</p>
                </div>
                <div className="rounded-xl bg-white p-3 shadow-xs">
                  <p className="text-2xl font-bold text-sky-700">{result.updated}</p>
                  <p className="text-xs font-semibold text-slate-500">Updated</p>
                </div>
                <div className="rounded-xl bg-white p-3 shadow-xs">
                  <p className="text-2xl font-bold text-amber-700">{result.skipped}</p>
                  <p className="text-xs font-semibold text-slate-500">Skipped</p>
                </div>
              </div>
            </div>
          )}

          {headers.length > 0 && (
            <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Map Your CSV Columns
                  </h2>
                  <p className="text-xs text-slate-500">
                    We auto-matched your headers — adjust any column if needed.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={updateExisting}
                    onChange={(e) => setUpdateExisting(e.target.checked)}
                    className="h-4 w-4 rounded accent-emerald-700"
                  />
                  Update existing students if Admission No matches
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {FIELDS.map((field) => (
                  <div key={field.key}>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      {field.label} {field.required && <span className="text-rose-600">*</span>}
                    </label>
                    <select
                      value={mapping[field.key]}
                      onChange={(e) =>
                        setMapping((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                    >
                      <option value="">-- Not Mapped --</option>
                      {headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="pt-2">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Preview ({validRows.length} valid / {mappedPreview.length} total rows)
                  </p>
                  <button
                    type="button"
                    onClick={handleImport}
                    disabled={importing || validRows.length === 0}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0f5132] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0b3d25] disabled:opacity-50"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    <span>
                      {importing
                        ? "Importing..."
                        : `Import ${validRows.length} Valid Student${
                            validRows.length === 1 ? "" : "s"
                          }`}
                    </span>
                  </button>
                </div>

                <div className="max-h-80 overflow-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Admission No</th>
                        <th className="px-3 py-2">Name</th>
                        <th className="px-3 py-2">Grade</th>
                        <th className="px-3 py-2">Medium</th>
                        <th className="px-3 py-2">Parent / Phone</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {mappedPreview.slice(0, 50).map((r) => (
                        <tr key={r.rowNum} className={r.valid ? "" : "bg-rose-50/70"}>
                          <td className="px-3 py-2 text-slate-400">{r.rowNum}</td>
                          <td className="px-3 py-2">
                            {r.valid ? (
                              <span className="font-bold text-emerald-700">Ready</span>
                            ) : (
                              <span className="font-semibold text-rose-700">
                                {r.issues.join(", ")}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 font-medium">{r.admissionNo}</td>
                          <td className="px-3 py-2 font-semibold">{r.fullName}</td>
                          <td className="px-3 py-2">{r.grade}</td>
                          <td className="px-3 py-2">{r.medium}</td>
                          <td className="px-3 py-2 text-slate-600">
                            {r.parentName} {r.parentPhone ? `(${r.parentPhone})` : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        /* TAB 2: HISTORICAL ATTENDANCE IMPORT */
        <>
          <div className="rounded-2xl border border-emerald-900/10 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Import Last Year&apos;s Google Sheets Attendance Matrix
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Upload a CSV where each row has an <strong>Admission No</strong> and date columns (e.g.{" "}
              <code>2025-01-05</code> or <code>05/01/2025</code>) containing{" "}
              <code>P</code> / <code>Present</code> / <code>1</code> or <code>A</code> /{" "}
              <code>Absent</code> / <code>0</code>. Import students first so every Admission No matches.
            </p>

            <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-emerald-700/25 bg-emerald-50/40 px-6 py-8 text-center transition hover:border-emerald-600 hover:bg-emerald-50">
              <Upload className="h-8 w-8 text-emerald-700" />
              <p className="mt-2 text-sm font-bold text-emerald-950">
                {attFileName
                  ? `Selected: ${attFileName}`
                  : "Click to choose Last Year's Attendance CSV"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Auto-detects Sunday date columns (YYYY-MM-DD or DD/MM/YYYY)
              </p>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => handleAttendanceFileChange(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          {attError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{attError}</span>
            </div>
          )}

          {attResult && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
              <div className="flex items-center gap-2 text-base font-bold">
                <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                <span>Historical Attendance Imported &amp; Ready for Verification!</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
                <div className="rounded-xl bg-white p-3 shadow-xs">
                  <p className="text-2xl font-bold text-slate-900">
                    {attResult.distinctStudents}
                  </p>
                  <p className="text-xs font-semibold text-slate-500">Students Matched</p>
                </div>
                <div className="rounded-xl bg-white p-3 shadow-xs">
                  <p className="text-2xl font-bold text-sky-700">
                    {attResult.distinctSundays}
                  </p>
                  <p className="text-xs font-semibold text-slate-500">Sundays Imported</p>
                </div>
                <div className="rounded-xl bg-white p-3 shadow-xs">
                  <p className="text-2xl font-bold text-emerald-700">
                    {attResult.presentCount}
                  </p>
                  <p className="text-xs font-semibold text-slate-500">Present Marks</p>
                </div>
                <div className="rounded-xl bg-white p-3 shadow-xs">
                  <p className="text-2xl font-bold text-rose-700">
                    {attResult.absentCount}
                  </p>
                  <p className="text-xs font-semibold text-slate-500">Absent Marks</p>
                </div>
              </div>
              {attResult.unmatchedCount > 0 && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <strong>{attResult.unmatchedCount} Admission No(s) not found in Student Directory:</strong>{" "}
                  {attResult.unmatchedAdmissions.join(", ")}
                </div>
              )}
            </div>
          )}

          {attHeaders.length > 0 && (
            <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Admission No Column *
                  </label>
                  <select
                    value={attAdmCol}
                    onChange={(e) => setAttAdmCol(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                  >
                    {attHeaders.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Historical Grade Tag (optional)
                  </label>
                  <select
                    value={gradeOverride}
                    onChange={(e) => setGradeOverride(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                  >
                    <option value="AUTO">Use each student&apos;s current Grade</option>
                    {GRADES.map((g) => (
                      <option key={g} value={String(g)}>
                        Record under Grade {g} (e.g. before promotion)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={adjustEnrolled}
                  onChange={(e) => setAdjustEnrolled(e.target.checked)}
                  className="h-4 w-4 rounded accent-emerald-700"
                />
                Automatically adjust student Enrollment Date earlier if imported Sundays predate it (ensures past records count in reports)
              </label>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                <p>
                  Detected <strong>{detectedDateCols.length}</strong> date columns and{" "}
                  <strong>{parsedAttendanceRecords.length}</strong> Present/Absent marks across{" "}
                  <strong>{attRows.length}</strong> rows.
                </p>
                {detectedDateCols.length > 0 && (
                  <p className="mt-1 text-slate-500">
                    Date range:{" "}
                    <strong>{detectedDateCols[0].date}</strong> to{" "}
                    <strong>{detectedDateCols[detectedDateCols.length - 1].date}</strong>
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={handleAttendanceImport}
                disabled={attImporting || parsedAttendanceRecords.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0f5132] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0b3d25] disabled:opacity-50"
              >
                <CalendarCheck2 className="h-4 w-4" />
                <span>
                  {attImporting
                    ? "Importing Past Attendance..."
                    : `Import ${parsedAttendanceRecords.length} Attendance Marks`}
                </span>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
