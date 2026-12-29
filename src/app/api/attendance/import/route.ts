import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { triggerAutoSyncIfEnabled } from "@/lib/google-sheets-sync";

const importAttendanceRecordSchema = z.object({
  admissionNo: z.string().trim().min(1),
  sessionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  status: z.enum(["PRESENT", "ABSENT"]),
  gradeOverride: z.number().int().min(1).max(11).optional(),
});

const importAttendancePayloadSchema = z.object({
  records: z
    .array(importAttendanceRecordSchema)
    .min(1, "At least one attendance record is required"),
  adjustEnrolledDate: z.boolean().optional().default(true),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Only administrators can import historical attendance." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = importAttendancePayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid attendance import data" },
        { status: 400 }
      );
    }

    const { records, adjustEnrolledDate } = parsed.data;

    // Fetch all students (including inactive, in case importing past records for graduated students)
    const allStudents = await prisma.student.findMany({
      select: {
        id: true,
        admissionNo: true,
        grade: true,
        medium: true,
        enrolledDate: true,
      },
    });

    const studentByAdm = new Map(
      allStudents.map((s) => [s.admissionNo.trim().toUpperCase(), s])
    );

    const unmatchedAdmissions = new Set<string>();
    const validOps: {
      studentId: string;
      sessionDate: string;
      status: "PRESENT" | "ABSENT";
      grade: number;
      medium: string;
    }[] = [];

    const earliestDateByStudent = new Map<string, string>();

    // Deduplicate by (studentId, sessionDate) keeping latest occurrence
    const dedupMap = new Map<string, (typeof validOps)[number]>();

    for (const rec of records) {
      const student = studentByAdm.get(rec.admissionNo.trim().toUpperCase());
      if (!student) {
        unmatchedAdmissions.add(rec.admissionNo);
        continue;
      }

      const key = `${student.id}_${rec.sessionDate}`;
      dedupMap.set(key, {
        studentId: student.id,
        sessionDate: rec.sessionDate,
        status: rec.status,
        grade: rec.gradeOverride ?? student.grade,
        medium: student.medium,
      });

      const currEarliest = earliestDateByStudent.get(student.id);
      if (!currEarliest || rec.sessionDate < currEarliest) {
        earliestDateByStudent.set(student.id, rec.sessionDate);
      }
    }

    const ops = Array.from(dedupMap.values());

    // Process upserts in chunks of 100 inside transactions for speed and SQLite safety
    const CHUNK = 100;
    for (let i = 0; i < ops.length; i += CHUNK) {
      const batch = ops.slice(i, i + CHUNK);
      await prisma.$transaction(
        batch.map((item) =>
          prisma.attendanceRecord.upsert({
            where: {
              studentId_sessionDate: {
                studentId: item.studentId,
                sessionDate: item.sessionDate,
              },
            },
            update: {
              status: item.status,
              grade: item.grade,
              medium: item.medium,
              markedById: user.id,
            },
            create: {
              studentId: item.studentId,
              sessionDate: item.sessionDate,
              status: item.status,
              grade: item.grade,
              medium: item.medium,
              markedById: user.id,
            },
          })
        )
      );
    }

    // If imported attendance is earlier than a student's enrolledDate, pull enrolledDate back
    // so historical reports include their imported last-year records!
    if (adjustEnrolledDate && earliestDateByStudent.size > 0) {
      const updates = [];
      for (const s of allStudents) {
        const earliest = earliestDateByStudent.get(s.id);
        if (earliest && earliest < s.enrolledDate) {
          updates.push(
            prisma.student.update({
              where: { id: s.id },
              data: { enrolledDate: earliest },
            })
          );
        }
      }
      if (updates.length > 0) {
        await prisma.$transaction(updates);
      }
    }

    const presentCount = ops.filter((o) => o.status === "PRESENT").length;
    const absentCount = ops.length - presentCount;
    const distinctSundays = new Set(ops.map((o) => o.sessionDate)).size;
    const distinctStudents = new Set(ops.map((o) => o.studentId)).size;

    if (ops.length > 0) {
      triggerAutoSyncIfEnabled();
    }

    return NextResponse.json({
      ok: true,
      importedRecords: ops.length,
      presentCount,
      absentCount,
      distinctSundays,
      distinctStudents,
      unmatchedCount: unmatchedAdmissions.size,
      unmatchedAdmissions: Array.from(unmatchedAdmissions).slice(0, 50),
    });
  } catch (error) {
    console.error("Import attendance error:", error);
    return NextResponse.json(
      { error: "Failed to import historical attendance." },
      { status: 500 }
    );
  }
}
