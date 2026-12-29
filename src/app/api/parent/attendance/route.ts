import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getParentSessionPhone, normalizePhone } from "@/lib/parent-auth";

export async function GET() {
  const sessionPhone = await getParentSessionPhone();
  if (!sessionPhone) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const allActive = await prisma.student.findMany({
    where: { active: true },
    orderBy: [{ grade: "asc" }, { fullName: "asc" }],
    include: {
      attendanceRecords: {
        orderBy: { sessionDate: "desc" },
        include: {
          markedBy: { select: { name: true } },
        },
      },
    },
  });

  const children = allActive.filter(
    (s) => normalizePhone(s.parentPhone) === sessionPhone
  );

  if (children.length === 0) {
    return NextResponse.json({ error: "No active students found" }, { status: 404 });
  }

  // Fetch assigned teachers for the children's classes
  const classPairs = Array.from(
    new Map(
      children.map((c) => [`${c.grade}-${c.medium}`, { grade: c.grade, medium: c.medium }])
    ).values()
  );

  const teacherAssignments = await prisma.teacherAssignment.findMany({
    where: {
      OR: classPairs,
      user: { active: true },
    },
    include: {
      user: { select: { name: true, phone: true } },
    },
  });

  const teachersByClass = new Map<string, { name: string; phone: string | null }[]>();
  for (const ta of teacherAssignments) {
    const key = `${ta.grade}-${ta.medium}`;
    const list = teachersByClass.get(key) ?? [];
    list.push({ name: ta.user.name, phone: ta.user.phone });
    teachersByClass.set(key, list);
  }

  const holidays = await prisma.schoolHoliday.findMany({
    orderBy: { date: "desc" },
    take: 10,
    select: { id: true, date: true, reason: true },
  });

  const formattedChildren = children.map((child) => {
    // Only count Sundays on or after the child's enrollment date
    const records = child.attendanceRecords.filter(
      (r) => r.sessionDate >= child.enrolledDate
    );
    const presentCount = records.filter((r) => r.status === "PRESENT").length;
    const absentCount = records.filter((r) => r.status === "ABSENT").length;
    const totalSessions = presentCount + absentCount;
    const attendanceRate =
      totalSessions > 0 ? Math.round((presentCount / totalSessions) * 100) : null;

    // Count trailing consecutive absences
    let consecutiveAbsences = 0;
    for (const r of records) {
      if (r.status === "ABSENT") consecutiveAbsences++;
      else break;
    }

    // Group by YYYY-MM for monthly summary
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

    return {
      id: child.id,
      admissionNo: child.admissionNo,
      fullName: child.fullName,
      grade: child.grade,
      medium: child.medium,
      dateOfBirth: child.dateOfBirth,
      address: child.address,
      enrolledDate: child.enrolledDate,
      teachers: teachersByClass.get(`${child.grade}-${child.medium}`) ?? [],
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
        markedBy: r.markedBy.name,
      })),
    };
  });

  return NextResponse.json({
    parentName: children[0].parentName,
    parentPhone: children[0].parentPhone,
    holidays,
    children: formattedChildren,
  });
}
