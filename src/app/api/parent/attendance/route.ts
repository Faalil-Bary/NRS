import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getParentSessionStudentId } from "@/lib/parent-auth";

export async function GET() {
  const studentId = await getParentSessionStudentId();
  if (!studentId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const child = await prisma.student.findUnique({
    where: { id: studentId },
    include: {
      attendanceRecords: {
        orderBy: { sessionDate: "desc" },
        include: {
          markedBy: { select: { name: true } },
        },
      },
    },
  });

  if (!child) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }

  const [teacherAssignments, holidays] = await Promise.all([
    prisma.teacherAssignment.findMany({
      where: {
        grade: child.grade,
        medium: child.medium,
        user: { active: true },
      },
      include: {
        user: { select: { name: true, phone: true } },
      },
    }),
    prisma.schoolHoliday.findMany({
      orderBy: { date: "desc" },
      take: 15,
      select: { id: true, date: true, reason: true },
    }),
  ]);

  const records = child.attendanceRecords.filter(
    (r) => r.sessionDate >= child.enrolledDate
  );
  const presentCount = records.filter((r) => r.status === "PRESENT").length;
  const absentCount = records.filter((r) => r.status === "ABSENT").length;
  const totalSessions = presentCount + absentCount;
  const attendanceRate =
    totalSessions > 0 ? Math.round((presentCount / totalSessions) * 100) : null;

  let consecutiveAbsences = 0;
  for (const r of records) {
    if (r.status === "ABSENT") consecutiveAbsences++;
    else break;
  }

  const monthMap = new Map<string, { month: string; present: number; absent: number }>();
  for (const r of records) {
    const ym = r.sessionDate.slice(0, 7);
    const curr = monthMap.get(ym) ?? { month: ym, present: 0, absent: 0 };
    if (r.status === "PRESENT") curr.present++;
    else curr.absent++;
    monthMap.set(ym, curr);
  }

  const monthlySummary = Array.from(monthMap.values())
    .sort((a, b) => b.month.localeCompare(a.month))
    .map((m) => ({
      ...m,
      total: m.present + m.absent,
      rate:
        m.present + m.absent > 0
          ? Math.round((m.present / (m.present + m.absent)) * 100)
          : 0,
    }));

  return NextResponse.json({
    holidays,
    child: {
      id: child.id,
      admissionNo: child.admissionNo,
      fullName: child.fullName,
      grade: child.grade,
      medium: child.medium,
      dateOfBirth: child.dateOfBirth,
      address: child.address,
      enrolledDate: child.enrolledDate,
      active: child.active,
      teachers: teacherAssignments.map((ta) => ({
        name: ta.user.name,
        phone: ta.user.phone,
      })),
      summary: {
        presentCount,
        absentCount,
        totalSessions,
        attendanceRate,
        consecutiveAbsences,
      },
      monthlySummary,
      history: records.map((r) => ({
        id: r.id,
        sessionDate: r.sessionDate,
        status: r.status as "PRESENT" | "ABSENT",
        grade: r.grade,
        markedBy: r.markedBy.name,
      })),
    },
  });
}
