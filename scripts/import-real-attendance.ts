import fs from "node:fs";
import path from "node:path";
import Papa from "papaparse";
import { PrismaClient } from "@prisma/client";
import { normalizeGrade, normalizeMedium } from "../src/lib/constants";

const prisma = new PrismaClient();
const YEAR = 2026; // Verified: Jan 11, 2026 .. Dec 6, 2026 are all Sundays

function parseShortDate(header: string): string | null {
  const m = header.trim().match(/^(\d{1,2})\/(\d{1,2})$/);
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${YEAR}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

async function main() {
  const csvPath = path.join(process.cwd(), "data/nrs_2026_attendance.csv");
  const raw = fs.readFileSync(csvPath, "utf8");
  const parsed = Papa.parse<string[]>(raw, { skipEmptyLines: false });
  const rows = parsed.data;

  const headerRow = rows[0];
  const dateCols: { colIdx: number; header: string; isoDate: string }[] = [];
  for (let c = 0; c < headerRow.length; c++) {
    const iso = parseShortDate(headerRow[c] ?? "");
    if (iso) {
      dateCols.push({ colIdx: c, header: headerRow[c], isoDate: iso });
    }
  }

  // Verify every detected date is indeed a Sunday in 2026
  const nonSundays = dateCols.filter((d) => {
    const [y, m, day] = d.isoDate.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, day)).getUTCDay() !== 0;
  });
  console.log(`Detected ${dateCols.length} Sunday date columns (${dateCols[0].isoDate} to ${dateCols[dateCols.length - 1].isoDate}). Non-Sundays: ${nonSundays.length}`);

  // Parse student rows (where col 0 is numeric student NO and col 1 has an Admission No)
  interface ParsedStudent {
    rowNo: number;
    admissionNo: string;
    fullName: string;
    dateOfBirth: string | null;
    grade: number;
    medium: string;
    sheetPct: number;
    marks: { sessionDate: string; status: "PRESENT" | "ABSENT" }[];
  }

  const students: ParsedStudent[] = [];
  const seenAdm = new Set<string>();
  const duplicateAdms: string[] = [];

  for (let r = 2; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length < 10) continue;
    const noStr = (row[0] ?? "").trim();
    const adm = (row[1] ?? "").trim().toUpperCase();
    if (!/^\d+$/.test(noStr) || !adm) continue;

    const fullName = (row[3] ?? "").trim().replace(/\s+/g, " ");
    const dob = (row[4] ?? "").trim() || null;
    const grade = normalizeGrade(row[5] ?? "");
    const medium = normalizeMedium(row[6] ?? "");
    const sheetPct = Number.parseFloat((row[8] ?? "0").trim());

    if (!grade || !medium || !fullName) {
      console.warn(`Skipping malformed row ${r + 1}: ${adm}`);
      continue;
    }

    if (seenAdm.has(adm)) {
      duplicateAdms.push(adm);
      continue;
    }
    seenAdm.add(adm);

    const marks: { sessionDate: string; status: "PRESENT" | "ABSENT" }[] = [];
    for (const col of dateCols) {
      const val = (row[col.colIdx] ?? "").trim().toLowerCase();
      marks.push({
        sessionDate: col.isoDate,
        status: val === "true" ? "PRESENT" : "ABSENT",
      });
    }

    students.push({
      rowNo: Number(noStr),
      admissionNo: adm,
      fullName,
      dateOfBirth: dob,
      grade,
      medium,
      sheetPct,
      marks,
    });
  }

  console.log(`Parsed ${students.length} real students (duplicates: ${duplicateAdms.length}).`);

  // Find admin user to attribute imported historical records
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN" } });
  if (!admin) throw new Error("No ADMIN user found in database. Run db:seed first.");

  // Clear dummy/existing students & attendance records cleanly before importing real data
  await prisma.attendanceRecord.deleteMany({});
  await prisma.student.deleteMany({});

  // Insert all 313 real students
  const createdStudents: { id: string; parsed: ParsedStudent }[] = [];
  for (const s of students) {
    const created = await prisma.student.create({
      data: {
        admissionNo: s.admissionNo,
        fullName: s.fullName,
        grade: s.grade,
        medium: s.medium,
        parentName: "Pending Update",
        parentPhone: "Pending Update",
        dateOfBirth: s.dateOfBirth,
        address: "Dadalla, Galle",
        enrolledDate: dateCols[0].isoDate, // 2026-01-11
        active: true,
      },
    });
    createdStudents.push({ id: created.id, parsed: s });
  }

  // Insert all 313 * 36 = 11,268 attendance records in fast batches
  const allRecords = createdStudents.flatMap(({ id, parsed }) =>
    parsed.marks.map((m) => ({
      studentId: id,
      sessionDate: m.sessionDate,
      status: m.status,
      grade: parsed.grade,
      medium: parsed.medium,
      markedById: admin.id,
    }))
  );

  const BATCH = 500;
  for (let i = 0; i < allRecords.length; i += BATCH) {
    await prisma.attendanceRecord.createMany({
      data: allRecords.slice(i, i + BATCH),
    });
  }

  console.log(`Imported ${createdStudents.length} students and ${allRecords.length} attendance records into DB!\n`);

  // =========================================================================
  // VERIFICATION: Query back from SQLite DB & compare against Google Sheet!
  // =========================================================================
  const dbStudents = await prisma.student.findMany({
    where: { active: true },
    include: { attendanceRecords: true },
  });

  // 1. Verify each student's percentage vs sheet's PERCENTAGE column
  const pctMismatches: { adm: string; name: string; sheet: number; db: number }[] = [];
  const studentPctMap = new Map<string, number>();

  for (const s of dbStudents) {
    const present = s.attendanceRecords.filter((r) => r.status === "PRESENT").length;
    const total = s.attendanceRecords.length;
    const dbRounded2 = Number((present / total).toFixed(2));
    studentPctMap.set(s.admissionNo, dbRounded2);

    const orig = students.find((x) => x.admissionNo === s.admissionNo)!;
    if (Math.abs(dbRounded2 - orig.sheetPct) > 0.001) {
      pctMismatches.push({
        adm: s.admissionNo,
        name: s.fullName,
        sheet: orig.sheetPct,
        db: dbRounded2,
      });
    }
  }

  // 2. Verify all 36 Sunday totals vs TOTAL ATTENDANCE row in sheet
  const totalRow = rows.find((r) => (r[3] ?? "").trim() === "TOTAL ATTENDANCE");
  const sundayMismatches: { date: string; sheet: number; db: number }[] = [];
  for (const col of dateCols) {
    const dbCount = await prisma.attendanceRecord.count({
      where: { sessionDate: col.isoDate, status: "PRESENT" },
    });
    const sheetCount = Number(totalRow?.[col.colIdx] ?? 0);
    if (dbCount !== sheetCount) {
      sundayMismatches.push({ date: col.isoDate, sheet: sheetCount, db: dbCount });
    }
  }

  // 3. Verify Medium counts & average attendance %
  const mediums = ["ENGLISH", "SINHALA", "TAMIL"] as const;
  console.log("--- MEDIUM-WISE VERIFICATION (DB vs Google Sheet) ---");
  const expectedMedium = {
    ENGLISH: { count: 55, avg: 0.6931 },
    SINHALA: { count: 108, avg: 0.7246 },
    TAMIL: { count: 150, avg: 0.804 },
  };
  for (const m of mediums) {
    const list = dbStudents.filter((s) => s.medium === m);
    const avgRoundedPerStudent =
      list.reduce((acc, s) => acc + (studentPctMap.get(s.admissionNo) ?? 0), 0) /
      list.length;
    const totalP = list.reduce(
      (acc, s) => acc + s.attendanceRecords.filter((r) => r.status === "PRESENT").length,
      0
    );
    const totalAll = list.reduce((acc, s) => acc + s.attendanceRecords.length, 0);
    const exactAvg = totalP / totalAll;
    console.log(
      `${m.padEnd(8)} | Students: DB=${list.length} (Sheet=${expectedMedium[m].count}) | Avg: DB=${(
        avgRoundedPerStudent * 100
      ).toFixed(2)}% (Exact=${(exactAvg * 100).toFixed(2)}%, Sheet=${(
        expectedMedium[m].avg * 100
      ).toFixed(2)}%)`
    );
  }

  // 4. Verify Attendance Distribution Buckets (using exact sheet thresholds on rounded % or exact %)
  let b100 = 0,
    b80 = 0,
    b50 = 0,
    bLow = 0;
  for (const s of dbStudents) {
    const pct = studentPctMap.get(s.admissionNo) ?? 0;
    if (pct >= 1) b100++;
    else if (pct >= 0.8) b80++;
    else if (pct >= 0.5) b50++;
    else bLow++;
  }
  console.log("\n--- OVERALL DISTRIBUTION VERIFICATION ---");
  console.log(`100% Attendance:        DB=${b100} (Sheet=38)`);
  console.log(`80% <= x < 100%:        DB=${b80} (Sheet=150)`);
  console.log(`50% <= x < 80%:         DB=${b50} (Sheet=80)`);
  console.log(`< 50% Attendance:       DB=${bLow} (Sheet=45)`);
  console.log(`>= 50% Total Students:  DB=${b100 + b80 + b50} (Sheet=268)`);

  // 5. Print mismatch summary
  console.log("\n--- ACCURACY CHECK ---");
  console.log(`Student % mismatches (out of ${dbStudents.length}): ${pctMismatches.length}`);
  if (pctMismatches.length > 0) console.log(pctMismatches.slice(0, 10));
  console.log(`Sunday total mismatches (out of ${dateCols.length}): ${sundayMismatches.length}`);
  if (sundayMismatches.length > 0) console.log(sundayMismatches);

  // 6. Print grade distribution ready for promotion preview
  console.log("\n--- STUDENTS BY GRADE (CURRENT / BEFORE PROMOTION) ---");
  for (let g = 1; g <= 11; g++) {
    const inG = dbStudents.filter((s) => s.grade === g);
    const e = inG.filter((s) => s.medium === "ENGLISH").length;
    const si = inG.filter((s) => s.medium === "SINHALA").length;
    const t = inG.filter((s) => s.medium === "TAMIL").length;
    console.log(
      `Grade ${String(g).padStart(2)} | Total: ${String(inG.length).padStart(2)} (Eng: ${String(
        e
      ).padStart(2)}, Sin: ${String(si).padStart(2)}, Tam: ${String(t).padStart(2)})`
    );
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
