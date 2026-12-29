import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAccessClass, getCurrentUser } from "@/lib/auth";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  const student = await prisma.student.findUnique({
    where: { id },
    include: {
      attendanceRecords: {
        orderBy: { sessionDate: "desc" },
        include: {
          markedBy: { select: { name: true } },
        },
      },
    },
  });

  if (!student) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }

  if (!canAccessClass(user, student.grade, student.medium)) {
    return NextResponse.json(
      { error: "You do not have permission to view this student's attendance." },
      { status: 403 }
    );
  }

  const holidays = await prisma.schoolHoliday.findMany({
    orderBy: { date: "asc" },
    select: { id: true, date: true, reason: true },
  });

  // Records on or after enrolledDate count toward official attendance percentage
  const eligibleRecords = student.attendanceRecords.filter(
    (r) => r.sessionDate >= student.enrolledDate
  );

  const presentCount = eligibleRecords.filter((r) => r.status === "PRESENT").length;
  const absentCount = eligibleRecords.filter((r) => r.status === "ABSENT").length;
  const totalSessions = presentCount + absentCount;
  const attendanceRate =
    totalSessions > 0 ? Math.round((presentCount / totalSessions) * 100) : null;

  // Current consecutive absences (most recent downward)
  let currentConsecutiveAbsences = 0;
  for (const r of eligibleRecords) {
    if (r.status === "ABSENT") currentConsecutiveAbsences++;
    else break;
  }

  // Longest present streak (chronological oldest -> newest)
  let longestPresentStreak = 0;
  let runningStreak = 0;
  for (let i = eligibleRecords.length - 1; i >= 0; i--) {
    if (eligibleRecords[i].status === "PRESENT") {
      runningStreak++;
      if (runningStreak > longestPresentStreak) longestPresentStreak = runningStreak;
    } else {
      runningStreak = 0;
    }
  }

  // Monthly breakdown
  const monthMap = new Map<string, { month: string; present: number; absent: number }>();
  for (const r of eligibleRecords) {
    const ym = r.sessionDate.slice(0, 7);
    const curr = monthMap.get(ym) ?? { month: ym, present: 0, absent: 0 };
    if (r.status === "PRESENT") curr.present++;
    else curr.absent++;
    monthMap.set(ym, curr);
  }

  const monthlySummary = Array.from(monthMap.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({
      ...m,
      total: m.present + m.absent,
      rate:
        m.present + m.absent > 0
          ? Math.round((m.present / (m.present + m.absent)) * 100)
          : 0,
    }));

  // Available years from records
  const years = Array.from(
    new Set(student.attendanceRecords.map((r) => Number(r.sessionDate.slice(0, 4))))
  ).sort((a, b) => b - a);

  return NextResponse.json({
    student: {
      id: student.id,
      admissionNo: student.admissionNo,
      fullName: student.fullName,
      grade: student.grade,
      medium: student.medium,
      parentName: student.parentName,
      parentPhone: student.parentPhone,
      dateOfBirth: student.dateOfBirth,
      address: student.address,
      enrolledDate: student.enrolledDate,
      active: student.active,
    },
    summary: {
      presentCount,
      absentCount,
      totalSessions,
      attendanceRate,
      currentConsecutiveAbsences,
      longestPresentStreak,
    },
    years,
    monthlySummary,
    holidays,
    records: student.attendanceRecords.map((r) => ({
      id: r.id,
      sessionDate: r.sessionDate,
      status: r.status as "PRESENT" | "ABSENT",
      grade: r.grade,
      medium: r.medium,
      markedBy: r.markedBy.name,
    })),
  });
}
