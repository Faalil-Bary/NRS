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

export interface LiveAttendanceSyncResult {
  attempted: boolean;
  ok: boolean;
  message: string;
  updatedRows?: number;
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
    mainSheetName:
      dbConfig?.mainSheetName || process.env.GOOGLE_SHEETS_MAIN_TAB || "",
    autoSyncOnAttendance: dbConfig?.autoSyncOnAttendance ?? true,
    lastSyncedAt: dbConfig?.lastSyncedAt ?? null,
    lastSyncStatus: dbConfig?.lastSyncStatus ?? null,
    lastSyncMessage: dbConfig?.lastSyncMessage ?? null,
  };
}

/**
 * Surgically updates ONLY the saved class's Present/Absent checkboxes (TRUE/FALSE)
 * in the school's existing Google Sheet tab for that Sunday, preserving all existing formulas!
 * Awaited during POST /api/attendance so it completes reliably on Vercel serverless functions.
 */
export async function syncAttendanceSaveToGoogleSheets(params: {
  sessionDate: string;
  grade: number;
  medium: string;
  records: { admissionNo: string; fullName: string; status: "PRESENT" | "ABSENT" }[];
}): Promise<LiveAttendanceSyncResult> {
  const config = await getSyncConfig();

  if (!config.webhookUrl.trim() || !config.autoSyncOnAttendance) {
    return {
      attempted: false,
      ok: true,
      message: "Google Sheets auto-sync not enabled.",
    };
  }

  try {
    const payload = {
      action: "updateAttendance",
      secret: config.syncSecret,
      mainSheetName: config.mainSheetName.trim(),
      sessionDate: params.sessionDate,
      grade: params.grade,
      medium: params.medium,
      records: params.records,
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    const response = await fetch(config.webhookUrl.trim(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const rawText = await response.text();
    let parsedJson: { ok?: boolean; error?: string; updatedRows?: number; columnHeader?: string } | null = null;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      parsedJson = null;
    }

    if (!response.ok || (parsedJson && parsedJson.ok === false)) {
      const errMsg =
        parsedJson?.error || `Google Sheets sync returned HTTP ${response.status}.`;
      await prisma.syncConfig.upsert({
        where: { id: "default" },
        update: { lastSyncStatus: "ERROR", lastSyncMessage: errMsg },
        create: {
          id: "default",
          webhookUrl: config.webhookUrl,
          syncSecret: config.syncSecret,
          mainSheetName: config.mainSheetName,
          autoSyncOnAttendance: config.autoSyncOnAttendance,
          lastSyncStatus: "ERROR",
          lastSyncMessage: errMsg,
        },
      });
      return { attempted: true, ok: false, message: errMsg };
    }

    const updatedRows = parsedJson?.updatedRows ?? params.records.length;
    const now = new Date();
    const msg = `Synced ${updatedRows} attendance mark${updatedRows === 1 ? "" : "s"} for ${params.sessionDate} (Grade ${params.grade} ${MEDIUM_LABELS[params.medium as Medium] ?? params.medium}) to Google Sheets.`;

    await prisma.syncConfig.upsert({
      where: { id: "default" },
      update: {
        lastSyncedAt: now,
        lastSyncStatus: "SUCCESS",
        lastSyncMessage: msg,
      },
      create: {
        id: "default",
        webhookUrl: config.webhookUrl,
        syncSecret: config.syncSecret,
        mainSheetName: config.mainSheetName,
        autoSyncOnAttendance: config.autoSyncOnAttendance,
        lastSyncedAt: now,
        lastSyncStatus: "SUCCESS",
        lastSyncMessage: msg,
      },
    });

    return { attempted: true, ok: true, message: msg, updatedRows };
  } catch (err) {
    const errMsg =
      err instanceof Error
        ? `Google Sheets sync error: ${err.message}`
        : "Google Sheets sync failed.";
    await prisma.syncConfig.upsert({
      where: { id: "default" },
      update: { lastSyncStatus: "ERROR", lastSyncMessage: errMsg },
      create: {
        id: "default",
        webhookUrl: config.webhookUrl,
        syncSecret: config.syncSecret,
        mainSheetName: config.mainSheetName,
        autoSyncOnAttendance: config.autoSyncOnAttendance,
        lastSyncStatus: "ERROR",
        lastSyncMessage: errMsg,
      },
    });
    return { attempted: true, ok: false, message: errMsg };
  }
}

/**
 * Builds the 4 backup sheets (NRS Backup - Students, Classwise, Matrix, Log)
 * and pushes them to the configured Google Apps Script Web App URL without overwriting the main tab.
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

    // 1. Students backup sheet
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

    // 3. Attendance Matrix sheet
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
      action: "fullBackup",
      secret: config.syncSecret,
      school: "Nabaviyyah Religious School, Dadalla, Galle",
      exportedAt: new Date().toISOString(),
      sheets: {
        "NRS Backup - Students": studentsSheet,
        "NRS Backup - Classwise": classwiseSheet,
        "NRS Backup - Matrix": matrixSheet,
        "NRS Backup - Log": logSheet,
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
          mainSheetName: config.mainSheetName,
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
        mainSheetName: config.mainSheetName,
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
        mainSheetName: config.mainSheetName,
        autoSyncOnAttendance: config.autoSyncOnAttendance,
        lastSyncStatus: "ERROR",
        lastSyncMessage: errMsg,
      },
    });
    return { ok: false, message: errMsg };
  }
}

/**
 * Non-blocking full backup trigger used after registering/importing/promoting students.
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
