import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { MEDIUM_LABELS, MEDIUMS, type Medium } from "@/lib/constants";
import { addDays, getTodayColombo } from "@/lib/dates";

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = val == null ? "" : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const format = (searchParams.get("format") || "csv").toLowerCase();
  const today = getTodayColombo();
  const from = searchParams.get("from") || addDays(today, -60);
  const to = searchParams.get("to") || today;
  const gradeStr = searchParams.get("grade");
  const mediumStr = searchParams.get("medium")?.toUpperCase();

  const isAdmin = user.role === "ADMIN";
  const recordWhere: Record<string, unknown> = {
    sessionDate: { gte: from, lte: to },
  };
  const studentWhere: Record<string, unknown> = { active: true };

  if (gradeStr && gradeStr !== "ALL") {
    const g = Number(gradeStr);
    if (Number.isInteger(g) && g >= 1 && g <= 11) {
      recordWhere.grade = g;
      studentWhere.grade = g;
    }
  }

  if (mediumStr && mediumStr !== "ALL" && MEDIUMS.includes(mediumStr as Medium)) {
    recordWhere.medium = mediumStr;
    studentWhere.medium = mediumStr;
  }

  if (!isAdmin) {
    const scope =
      user.assignments.length > 0
        ? user.assignments.map((a) => ({ grade: a.grade, medium: a.medium }))
        : [{ id: "__none__" }];
    recordWhere.AND = [{ OR: scope }];
    studentWhere.AND = [{ OR: scope }];
  }

  const [students, records] = await Promise.all([
    prisma.student.findMany({
      where: studentWhere,
      orderBy: [{ grade: "asc" }, { medium: "asc" }, { fullName: "asc" }],
    }),
    prisma.attendanceRecord.findMany({
      where: recordWhere,
      orderBy: [{ sessionDate: "asc" }],
      include: {
        student: { select: { admissionNo: true, fullName: true } },
        markedBy: { select: { name: true } },
      },
    }),
  ]);

  const distinctSundays = Array.from(new Set(records.map((r) => r.sessionDate))).sort();

  const recMap = new Map<string, string>();
  for (const r of records) {
    recMap.set(`${r.studentId}_${r.sessionDate}`, r.status);
  }

  // Matrix rows: Student info + Present/Absent counts + Rate + each Sunday column (P/A)
  const summaryRows = students.map((s) => {
    let present = 0;
    let absent = 0;
    const sundayCols: Record<string, string> = {};
    for (const d of distinctSundays) {
      const st = recMap.get(`${s.id}_${d}`);
      if (st === "PRESENT") {
        present++;
        sundayCols[d] = "P";
      } else if (st === "ABSENT") {
        absent++;
        sundayCols[d] = "A";
      } else {
        sundayCols[d] = "-";
      }
    }
    const total = present + absent;
    return {
      "Admission No": s.admissionNo,
      "Student Name": s.fullName,
      Grade: `Grade ${s.grade}`,
      Medium: MEDIUM_LABELS[s.medium as Medium] ?? s.medium,
      "Parent / Guardian": s.parentName,
      "Parent Phone": s.parentPhone,
      Address: s.address ?? "",
      Present: present,
      Absent: absent,
      "Total Sundays": total,
      "Attendance %": total > 0 ? `${Math.round((present / total) * 100)}%` : "0%",
      ...sundayCols,
    };
  });

  const filenameBase = `NRS_Attendance_${from}_to_${to}`;

  if (format === "xlsx") {
    const wb = XLSX.utils.book_new();

    // Sheet 1: Classwise Summary (Grade + Medium)
    const classMap = new Map<
      string,
      { grade: number; medium: string; students: number; present: number; absent: number }
    >();
    for (const s of students) {
      const key = `${s.grade}-${s.medium}`;
      const curr = classMap.get(key) ?? {
        grade: s.grade,
        medium: s.medium,
        students: 0,
        present: 0,
        absent: 0,
      };
      curr.students++;
      classMap.set(key, curr);
    }
    for (const r of records) {
      const key = `${r.grade}-${r.medium}`;
      const curr = classMap.get(key) ?? {
        grade: r.grade,
        medium: r.medium,
        students: 0,
        present: 0,
        absent: 0,
      };
      if (r.status === "PRESENT") curr.present++;
      else curr.absent++;
      classMap.set(key, curr);
    }
    const classRows = Array.from(classMap.values())
      .sort((a, b) => a.grade - b.grade || a.medium.localeCompare(b.medium))
      .map((c) => {
        const total = c.present + c.absent;
        return {
          Grade: `Grade ${c.grade}`,
          Medium: MEDIUM_LABELS[c.medium as Medium] ?? c.medium,
          "Enrolled Students": c.students,
          Present: c.present,
          Absent: c.absent,
          "Attendance %": total > 0 ? `${Math.round((c.present / total) * 100)}%` : "0%",
        };
      });
    const classSheet = XLSX.utils.json_to_sheet(classRows);
    XLSX.utils.book_append_sheet(wb, classSheet, "Classwise Summary");

    // Sheet 2: Per-Student Attendance Summary
    const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(wb, summarySheet, "Student Summary");

    // Sheet 3: Detailed Attendance Log
    const logRows = records.map((r) => ({
      Date: r.sessionDate,
      "Admission No": r.student.admissionNo,
      "Student Name": r.student.fullName,
      Grade: `Grade ${r.grade}`,
      Medium: MEDIUM_LABELS[r.medium as Medium] ?? r.medium,
      Status: r.status,
      "Marked By": r.markedBy.name,
    }));
    const logSheet = XLSX.utils.json_to_sheet(logRows);
    XLSX.utils.book_append_sheet(wb, logSheet, "Detailed Log");

    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filenameBase}.xlsx"`,
      },
    });
  }

  // Default: CSV
  const headers =
    summaryRows.length > 0
      ? Object.keys(summaryRows[0])
      : [
          "Admission No",
          "Student Name",
          "Grade",
          "Medium",
          "Parent / Guardian",
          "Parent Phone",
          "Address",
          "Present",
          "Absent",
          "Total Sundays",
          "Attendance %",
        ];

  const csvLines = [
    headers.map(escapeCsvCell).join(","),
    ...summaryRows.map((row) =>
      headers
        .map((h) => escapeCsvCell((row as Record<string, string | number>)[h]))
        .join(",")
    ),
  ];

  return new NextResponse(csvLines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filenameBase}.csv"`,
    },
  });
}
