import { prisma } from "@/lib/prisma";
import { MEDIUM_LABELS, type Medium } from "@/lib/constants";

export interface SyncResult {
  ok: boolean;
  message: string;
  syncedAt?: string;
  counts?: {
    students: number;
    classes: number;
    attendanceRecords: number;
    sundays: number;
  };
}

export async function getSyncConfig() {
  const dbConfig = await prisma.syncConfig.findUnique({
    where: { id: "default" },
  });

  return {
    webhookUrl:
      dbConfig?.webhookUrl || process.env.GOOGLE_SHEETS_WEBHOOK_URL || "",
    syncSecret:
      dbConfig?.syncSecret || process.env.GOOGLE_SHEETS_SYNC_SECRET || "",
    autoSyncOnAttendance: dbConfig?.autoSyncOnAttendance ?? true,
    lastSyncedAt: dbConfig?.lastSyncedAt ?? null,
    lastSyncStatus: dbConfig?.lastSyncStatus ?? null,
    lastSyncMessage: dbConfig?.lastSyncMessage ?? null,
  };
}

/**
 * Builds the 4 backup sheets (Students, Classwise Summary, Attendance Matrix, Attendance Log)
 * and pushes them to the configured Google Apps Script Web App URL.
 */
export async function syncFullBackupToGoogleSheets(): Promise<SyncResult> {
  const config = await getSyncConfig();

  if (!config.webhookUrl.trim()) {
    return {
      ok: false,
      message: "Google Sheets Webhook URL is not configured yet.",
    };
  }

  try {
    const [students, records, assignments] = await Promise.all([
      prisma.student.findMany({
        where: { active: true },
        orderBy: [{ grade: "asc" }, { medium: "asc" }, { fullName: "asc" }],
      }),
      prisma.attendanceRecord.findMany({
        orderBy: [{ sessionDate: "asc" }],
        include: {
          student: { select: { admissionNo: true, fullName: true } },
          markedBy: { select: { name: true } },
        },
      }),
      prisma.teacherAssignment.findMany({
        where: { user: { active: true } },
        include: { user: { select: { name: true } } },
      }),
    ]);

    const teachersByClass = new Map<string, string[]>();
    for (const a of assignments) {
      const key = `${a.grade}-${a.medium}`;
      const list = teachersByClass.get(key) ?? [];
      list.push(a.user.name);
      teachersByClass.set(key, list);
    }

    const distinctSundays = Array.from(
      new Set(records.map((r) => r.sessionDate))
    ).sort();

    // 1. Students sheet
    const studentsSheet: (string | number)[][] = [
      [
        "Admission No",
        "Student Name",
        "Grade",
        "Medium",
        "Parent Name",
        "Parent Phone",
        "Date of Birth",
        "Address",
        "Enrolled Date",
      ],
      ...students.map((s) => [
        s.admissionNo,
        s.fullName,
        `Grade ${s.grade}`,
        MEDIUM_LABELS[s.medium as Medium] ?? s.medium,
        s.parentName,
        s.parentPhone,
        s.dateOfBirth ?? "",
        s.address ?? "",
        s.enrolledDate,
      ]),
    ];

    // 2. Classwise Summary sheet
    const classStats = new Map<
      string,
      { grade: number; medium: string; students: number; present: number; absent: number }
    >();
    for (const s of students) {
      const key = `${s.grade}-${s.medium}`;
      const curr = classStats.get(key) ?? {
        grade: s.grade,
        medium: s.medium,
        students: 0,
        present: 0,
        absent: 0,
      };
      curr.students++;
      classStats.set(key, curr);
    }
    for (const r of records) {
      const key = `${r.grade}-${r.medium}`;
      const curr = classStats.get(key) ?? {
        grade: r.grade,
        medium: r.medium,
        students: 0,
        present: 0,
        absent: 0,
      };
      if (r.status === "PRESENT") curr.present++;
      else curr.absent++;
      classStats.set(key, curr);
    }

    const sortedClasses = Array.from(classStats.values()).sort(
      (a, b) => a.grade - b.grade || a.medium.localeCompare(b.medium)
    );

    const classwiseSheet: (string | number)[][] = [
      [
        "Grade",
        "Medium",
        "Assigned Teacher(s)",
        "Enrolled Students",
        "Total Present",
        "Total Absent",
        "Attendance %",
      ],
      ...sortedClasses.map((c) => {
        const total = c.present + c.absent;
        return [
          `Grade ${c.grade}`,
          MEDIUM_LABELS[c.medium as Medium] ?? c.medium,
          (teachersByClass.get(`${c.grade}-${c.medium}`) ?? []).join(", "),
          c.students,
          c.present,
          c.absent,
          total > 0 ? `${Math.round((c.present / total) * 100)}%` : "0%",
        ];
      }),
    ];

    // 3. Attendance Matrix sheet (matches traditional Google Sheets attendance register!)
    const statusMap = new Map<string, string>();
    for (const r of records) {
      statusMap.set(`${r.studentId}_${r.sessionDate}`, r.status);
    }

    const matrixSheet: (string | number)[][] = [
      [
        "Admission No",
        "Student Name",
        "Grade",
        "Medium",
        "Present",
        "Absent",
        "Attendance %",
        ...distinctSundays,
      ],
      ...students.map((s) => {
        let present = 0;
        let absent = 0;
        const cols = distinctSundays.map((d) => {
          const st = statusMap.get(`${s.id}_${d}`);
          if (st === "PRESENT") {
            present++;
            return "P";
          }
          if (st === "ABSENT") {
            absent++;
            return "A";
          }
          return "-";
        });
        const total = present + absent;
        return [
          s.admissionNo,
          s.fullName,
          `Grade ${s.grade}`,
          MEDIUM_LABELS[s.medium as Medium] ?? s.medium,
          present,
          absent,
          total > 0 ? `${Math.round((present / total) * 100)}%` : "0%",
          ...cols,
        ];
      }),
    ];

    // 4. Attendance Log sheet
    const logSheet: (string | number)[][] = [
      [
        "Sunday Date",
        "Admission No",
        "Student Name",
        "Grade",
        "Medium",
        "Status",
        "Marked By",
      ],
      ...records.map((r) => [
        r.sessionDate,
        r.student.admissionNo,
        r.student.fullName,
        `Grade ${r.grade}`,
        MEDIUM_LABELS[r.medium as Medium] ?? r.medium,
        r.status,
        r.markedBy.name,
      ]),
    ];

    const payload = {
      secret: config.syncSecret,
      school: "Nabaviyyah Religious School, Dadalla, Galle",
      exportedAt: new Date().toISOString(),
      sheets: {
        Students: studentsSheet,
        "Classwise Summary": classwiseSheet,
        "Attendance Matrix": matrixSheet,
        "Attendance Log": logSheet,
      },
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);

    const response = await fetch(config.webhookUrl.trim(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const rawText = await response.text();
    let parsedJson: { ok?: boolean; error?: string } | null = null;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      parsedJson = null;
    }

    if (!response.ok || (parsedJson && parsedJson.ok === false)) {
      const errMsg =
        parsedJson?.error ||
        `Google Sheets returned HTTP ${response.status}. Check your Apps Script deployment URL & Sync Secret.`;
      await prisma.syncConfig.upsert({
        where: { id: "default" },
        update: {
          lastSyncStatus: "ERROR",
          lastSyncMessage: errMsg,
        },
        create: {
          id: "default",
          webhookUrl: config.webhookUrl,
          syncSecret: config.syncSecret,
          autoSyncOnAttendance: config.autoSyncOnAttendance,
          lastSyncStatus: "ERROR",
          lastSyncMessage: errMsg,
        },
      });
      return { ok: false, message: errMsg };
    }

    const now = new Date();
    const successMsg = `Backed up ${students.length} students, ${sortedClasses.length} classes, and ${records.length} attendance marks across ${distinctSundays.length} Sundays.`;

    await prisma.syncConfig.upsert({
      where: { id: "default" },
      update: {
        lastSyncedAt: now,
        lastSyncStatus: "SUCCESS",
        lastSyncMessage: successMsg,
      },
      create: {
        id: "default",
        webhookUrl: config.webhookUrl,
        syncSecret: config.syncSecret,
        autoSyncOnAttendance: config.autoSyncOnAttendance,
        lastSyncedAt: now,
        lastSyncStatus: "SUCCESS",
        lastSyncMessage: successMsg,
      },
    });

    return {
      ok: true,
      message: successMsg,
      syncedAt: now.toISOString(),
      counts: {
        students: students.length,
        classes: sortedClasses.length,
        attendanceRecords: records.length,
        sundays: distinctSundays.length,
      },
    };
  } catch (err) {
    const errMsg =
      err instanceof Error
        ? `Sync failed: ${err.message}`
        : "Sync failed due to a network error.";
    await prisma.syncConfig.upsert({
      where: { id: "default" },
      update: {
        lastSyncStatus: "ERROR",
        lastSyncMessage: errMsg,
      },
      create: {
        id: "default",
        webhookUrl: config.webhookUrl,
        syncSecret: config.syncSecret,
        autoSyncOnAttendance: config.autoSyncOnAttendance,
        lastSyncStatus: "ERROR",
        lastSyncMessage: errMsg,
      },
    });
    return { ok: false, message: errMsg };
  }
}

/**
 * Non-blocking auto-sync triggered after marking attendance or registering/importing students.
 * Never throws or blocks the main user request.
 */
export function triggerAutoSyncIfEnabled() {
  getSyncConfig()
    .then((cfg) => {
      if (cfg.webhookUrl.trim() && cfg.autoSyncOnAttendance) {
        return syncFullBackupToGoogleSheets();
      }
    })
    .catch((err) => {
      console.error("Background Google Sheets auto-sync error:", err);
    });
}

export function buildAppsScriptCode(secret: string): string {
  const safeSecret = (secret || "CHANGE_ME_TO_MATCH_APP_SECRET").replace(/"/g, '\\"');
  return `/**
 * Nabaviyyah Religious School, Dadalla, Galle
 * Google Sheets Automatic Backup Receiver (Apps Script)
 *
 * Setup:
 * 1. Open your Google Sheet -> Extensions -> Apps Script
 * 2. Paste this entire script and click Save
 * 3. Click Deploy -> New deployment -> Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Copy the Web App URL and paste it in the NRS App -> Google Sheets Backup page
 */

const SYNC_SECRET = "${safeSecret}";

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

      const numRows = rows.length;
      const numCols = rows[0].length;
      sheet.getRange(1, 1, numRows, numCols).setValues(rows);

      // Style header row cleanly
      const headerRange = sheet.getRange(1, 1, 1, numCols);
      headerRange.setBackground("#0f5132");
      headerRange.setFontColor("#ffffff");
      headerRange.setFontWeight("bold");
      sheet.setFrozenRows(1);
    }

    return ContentService.createTextOutput(
      JSON.stringify({
        ok: true,
        updatedAt: new Date().toISOString(),
        sheetsUpdated: sheetNames.length,
      })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
`;
}
