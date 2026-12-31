import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canAccessClass, getCurrentUser } from "@/lib/auth";
import { getMostRecentSunday } from "@/lib/dates";
import { MEDIUMS } from "@/lib/constants";
import { syncAttendanceSaveToGoogleSheets } from "@/lib/google-sheets-sync";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const currentWeekSunday = getMostRecentSunday();
  const { searchParams } = new URL(request.url);
  const gradeParam = Number(searchParams.get("grade"));
  const mediumParam = (searchParams.get("medium") || "").toUpperCase();
  const sessionDate = searchParams.get("date") || currentWeekSunday;

  if (!Number.isInteger(gradeParam) || gradeParam < 1 || gradeParam > 11) {
    return NextResponse.json({ error: "Invalid grade (1–11)." }, { status: 400 });
  }
  if (!MEDIUMS.includes(mediumParam as (typeof MEDIUMS)[number])) {
    return NextResponse.json({ error: "Invalid medium." }, { status: 400 });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate)) {
    return NextResponse.json({ error: "Invalid date format (YYYY-MM-DD)." }, { status: 400 });
  }

  if (!canAccessClass(user, gradeParam, mediumParam)) {
    return NextResponse.json(
      { error: "You are not assigned to this class." },
      { status: 403 }
    );
  }

  const isTeacher = user.role === "TEACHER";
  const isFutureBlocked = isTeacher && sessionDate > currentWeekSunday;
  const isPreviousWeek = isTeacher && sessionDate < currentWeekSunday;
  const isReadOnly = isTeacher && sessionDate !== currentWeekSunday;

  const readOnlyReason = isFutureBlocked
    ? "Next week and future dates cannot be marked in advance. Teachers can only mark attendance for this week's Sunday."
    : isPreviousWeek
    ? "Previous weeks' attendance is read-only for teachers. Please contact an Admin if a correction is needed."
    : null;

  if (isFutureBlocked) {
    return NextResponse.json({
      grade: gradeParam,
      medium: mediumParam,
      sessionDate,
      currentWeekSunday,
      isReadOnly: true,
      isFutureBlocked: true,
      readOnlyReason,
      holiday: null,
      alreadyMarked: false,
      lastMarkedBy: null,
      lastMarkedAt: null,
      students: [],
    });
  }

  const holiday = await prisma.schoolHoliday.findUnique({
    where: { date: sessionDate },
    include: { createdBy: { select: { name: true } } },
  });

  const students = await prisma.student.findMany({
    where: {
      grade: gradeParam,
      medium: mediumParam,
      active: true,
      enrolledDate: { lte: sessionDate },
    },
    orderBy: [{ fullName: "asc" }, { admissionNo: "asc" }],
    include: {
      attendanceRecords: {
        where: { sessionDate },
        take: 1,
        include: { markedBy: { select: { name: true } } },
      },
    },
  });

  // Also fetch previous 3 Sundays for quick consecutive-absence context on the roll sheet
  const studentIds = students.map((s) => s.id);
  const priorRecords =
    studentIds.length > 0
      ? await prisma.attendanceRecord.findMany({
          where: {
            studentId: { in: studentIds },
            sessionDate: { lt: sessionDate },
          },
          orderBy: { sessionDate: "desc" },
          select: { studentId: true, status: true, sessionDate: true },
        })
      : [];

  const priorConsecutiveMap = new Map<string, number>();
  const groupedPrior = new Map<string, string[]>();
  for (const r of priorRecords) {
    const arr = groupedPrior.get(r.studentId) ?? [];
    if (arr.length < 5) {
      arr.push(r.status);
      groupedPrior.set(r.studentId, arr);
    }
  }
  for (const [sid, statuses] of groupedPrior.entries()) {
    let count = 0;
    for (const st of statuses) {
      if (st === "ABSENT") count++;
      else break;
    }
    priorConsecutiveMap.set(sid, count);
  }

  const existingRecords = students
    .map((s) => s.attendanceRecords[0])
    .filter(Boolean);

  const alreadyMarked = existingRecords.length > 0;
  const lastMarkedBy = existingRecords[0]?.markedBy.name ?? null;
  const lastMarkedAt = existingRecords[0]?.updatedAt ?? null;

  return NextResponse.json({
    grade: gradeParam,
    medium: mediumParam,
    sessionDate,
    currentWeekSunday,
    isReadOnly,
    isFutureBlocked: false,
    readOnlyReason,
    holiday: holiday
      ? {
          id: holiday.id,
          date: holiday.date,
          reason: holiday.reason,
          createdBy: holiday.createdBy.name,
        }
      : null,
    alreadyMarked,
    lastMarkedBy,
    lastMarkedAt,
    students: students.map((s) => ({
      id: s.id,
      admissionNo: s.admissionNo,
      fullName: s.fullName,
      parentName: s.parentName,
      parentPhone: s.parentPhone,
      address: s.address,
      enrolledDate: s.enrolledDate,
      status: (s.attendanceRecords[0]?.status as "PRESENT" | "ABSENT" | undefined) ?? null,
      priorConsecutiveAbsences: priorConsecutiveMap.get(s.id) ?? 0,
    })),
  });
}

const saveAttendanceSchema = z.object({
  grade: z.number().int().min(1).max(11),
  medium: z.enum(["ENGLISH", "SINHALA", "TAMIL"]),
  sessionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  records: z
    .array(
      z.object({
        studentId: z.string().min(1),
        status: z.enum(["PRESENT", "ABSENT"]),
      })
    )
    .min(1, "At least one attendance record is required"),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = saveAttendanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid attendance payload" },
        { status: 400 }
      );
    }

    const { grade, medium, sessionDate, records } = parsed.data;

    if (!canAccessClass(user, grade, medium)) {
      return NextResponse.json(
        { error: "You do not have permission to mark attendance for this class." },
        { status: 403 }
      );
    }

    // Teachers can ONLY mark/update the current week's Sunday (previous weeks are read-only, future weeks blocked)
    const currentWeekSunday = getMostRecentSunday();
    if (user.role === "TEACHER" && sessionDate !== currentWeekSunday) {
      return NextResponse.json(
        {
          error:
            sessionDate < currentWeekSunday
              ? "Previous weeks' attendance is read-only for teachers. Please contact an Admin to update past records."
              : "Future weeks cannot be marked in advance. Teachers can only mark attendance for this week's Sunday.",
        },
        { status: 403 }
      );
    }

    const holiday = await prisma.schoolHoliday.findUnique({
      where: { date: sessionDate },
    });
    if (holiday) {
      return NextResponse.json(
        {
          error: `Cannot mark attendance on ${sessionDate} — declared a School Holiday (${holiday.reason}).`,
        },
        { status: 400 }
      );
    }

    // Verify students belong to this grade & medium and were enrolled on or before this Sunday
    const validStudents = await prisma.student.findMany({
      where: {
        id: { in: records.map((r) => r.studentId) },
        grade,
        medium,
        active: true,
        enrolledDate: { lte: sessionDate },
      },
      select: { id: true, admissionNo: true, fullName: true },
    });
    const studentMap = new Map(validStudents.map((s) => [s.id, s]));
    const filteredRecords = records.filter((r) => studentMap.has(r.studentId));

    await prisma.$transaction(
      filteredRecords.map((rec) =>
        prisma.attendanceRecord.upsert({
          where: {
            studentId_sessionDate: {
              studentId: rec.studentId,
              sessionDate,
            },
          },
          update: {
            status: rec.status,
            grade,
            medium,
            markedById: user.id,
          },
          create: {
            studentId: rec.studentId,
            sessionDate,
            status: rec.status,
            grade,
            medium,
            markedById: user.id,
          },
        })
      )
    );

    const presentCount = filteredRecords.filter((r) => r.status === "PRESENT").length;
    const absentCount = filteredRecords.length - presentCount;

    // Await live surgical Google Sheets update so it reliably completes on Vercel serverless functions
    const sheetsSync = await syncAttendanceSaveToGoogleSheets({
      sessionDate,
      grade,
      medium,
      records: filteredRecords.map((rec) => {
        const s = studentMap.get(rec.studentId)!;
        return {
          admissionNo: s.admissionNo,
          fullName: s.fullName,
          status: rec.status,
        };
      }),
    });

    return NextResponse.json({
      ok: true,
      savedCount: filteredRecords.length,
      presentCount,
      absentCount,
      sessionDate,
      sheetsSync,
    });
  } catch (error) {
    console.error("Save attendance error:", error);
    return NextResponse.json({ error: "Failed to save attendance." }, { status: 500 });
  }
}
