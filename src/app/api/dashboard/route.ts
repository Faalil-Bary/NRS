import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getMostRecentSunday, getRecentSundays } from "@/lib/dates";
import { GRADES, MEDIUMS } from "@/lib/constants";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const sessionDate = searchParams.get("date") || getMostRecentSunday();

  const isAdmin = user.role === "ADMIN";
  const allowedClasses = isAdmin
    ? GRADES.flatMap((grade) => MEDIUMS.map((medium) => ({ grade, medium })))
    : user.assignments;

  const holiday = await prisma.schoolHoliday.findUnique({
    where: { date: sessionDate },
    include: { createdBy: { select: { name: true } } },
  });

  // Fetch active students enrolled on or before the selected Sunday
  const students = await prisma.student.findMany({
    where: isAdmin
      ? { active: true, enrolledDate: { lte: sessionDate } }
      : {
          active: true,
          enrolledDate: { lte: sessionDate },
          OR:
            allowedClasses.length > 0
              ? allowedClasses.map((c) => ({ grade: c.grade, medium: c.medium }))
              : [{ id: "__none__" }],
        },
    select: {
      id: true,
      grade: true,
      medium: true,
    },
  });

  // Fetch records for the selected Sunday
  const sundayRecords = await prisma.attendanceRecord.findMany({
    where: {
      sessionDate,
      ...(isAdmin
        ? {}
        : {
            OR:
              allowedClasses.length > 0
                ? allowedClasses.map((c) => ({ grade: c.grade, medium: c.medium }))
                : [{ id: "__none__" }],
          }),
    },
    select: {
      studentId: true,
      status: true,
      grade: true,
      medium: true,
      markedAt: true,
      markedBy: { select: { name: true } },
    },
  });

  const studentCountsByClass = new Map<string, number>();
  for (const s of students) {
    const key = `${s.grade}-${s.medium}`;
    studentCountsByClass.set(key, (studentCountsByClass.get(key) ?? 0) + 1);
  }

  const recordsByClass = new Map<
    string,
    { present: number; absent: number; markedByName: string | null }
  >();
  for (const r of sundayRecords) {
    const key = `${r.grade}-${r.medium}`;
    const current = recordsByClass.get(key) ?? {
      present: 0,
      absent: 0,
      markedByName: r.markedBy.name,
    };
    if (r.status === "PRESENT") current.present++;
    else current.absent++;
    current.markedByName = r.markedBy.name;
    recordsByClass.set(key, current);
  }

  const classesStatus = allowedClasses
    .map(({ grade, medium }) => {
      const key = `${grade}-${medium}`;
      const totalStudents = studentCountsByClass.get(key) ?? 0;
      const rec = recordsByClass.get(key);
      const present = rec?.present ?? 0;
      const absent = rec?.absent ?? 0;
      const markedCount = present + absent;
      const isMarked = markedCount > 0;
      return {
        grade,
        medium,
        totalStudents,
        present,
        absent,
        markedCount,
        isMarked,
        markedByName: rec?.markedByName ?? null,
      };
    })
    .filter((c) => c.totalStudents > 0 || !isAdmin);

  const totalPresent = sundayRecords.filter((r) => r.status === "PRESENT").length;
  const totalAbsent = sundayRecords.filter((r) => r.status === "ABSENT").length;
  const totalMarked = totalPresent + totalAbsent;
  const classesMarkedCount = classesStatus.filter((c) => c.isMarked).length;

  // Medium breakdown for the selected Sunday
  const mediumSummary = MEDIUMS.map((medium) => {
    const medStudents = students.filter((s) => s.medium === medium).length;
    const medRecords = sundayRecords.filter((r) => r.medium === medium);
    const present = medRecords.filter((r) => r.status === "PRESENT").length;
    const absent = medRecords.filter((r) => r.status === "ABSENT").length;
    return {
      medium,
      totalStudents: medStudents,
      present,
      absent,
      rate: present + absent > 0 ? Math.round((present / (present + absent)) * 100) : null,
    };
  });

  // Recent 6 Sundays trend
  const recentSundays = getRecentSundays(6, sessionDate).reverse();
  const trendRecords = await prisma.attendanceRecord.findMany({
    where: {
      sessionDate: { in: recentSundays },
      ...(isAdmin
        ? {}
        : {
            OR:
              allowedClasses.length > 0
                ? allowedClasses.map((c) => ({ grade: c.grade, medium: c.medium }))
                : [{ id: "__none__" }],
          }),
    },
    select: { sessionDate: true, status: true },
  });

  const trend = recentSundays.map((d) => {
    const recs = trendRecords.filter((r) => r.sessionDate === d);
    const present = recs.filter((r) => r.status === "PRESENT").length;
    const absent = recs.filter((r) => r.status === "ABSENT").length;
    const total = present + absent;
    return {
      date: d,
      present,
      absent,
      rate: total > 0 ? Math.round((present / total) * 100) : 0,
    };
  });

  // Count consecutive absentee alerts (>= 2 consecutive Sundays absent)
  const studentIds = students.map((s) => s.id);
  const allRecentForAlerts =
    studentIds.length > 0
      ? await prisma.attendanceRecord.findMany({
          where: { studentId: { in: studentIds } },
          orderBy: { sessionDate: "desc" },
          select: { studentId: true, status: true },
        })
      : [];

  const recordsByStudent = new Map<string, string[]>();
  for (const r of allRecentForAlerts) {
    const list = recordsByStudent.get(r.studentId) ?? [];
    if (list.length < 6) {
      list.push(r.status);
      recordsByStudent.set(r.studentId, list);
    }
  }

  let alertCount = 0;
  for (const statuses of recordsByStudent.values()) {
    let consecutive = 0;
    for (const st of statuses) {
      if (st === "ABSENT") consecutive++;
      else break;
    }
    if (consecutive >= 2) alertCount++;
  }

  return NextResponse.json({
    sessionDate,
    holiday: holiday
      ? {
          id: holiday.id,
          date: holiday.date,
          reason: holiday.reason,
          createdBy: holiday.createdBy.name,
        }
      : null,
    summary: {
      totalStudents: students.length,
      totalPresent,
      totalAbsent,
      totalMarked,
      attendanceRate: totalMarked > 0 ? Math.round((totalPresent / totalMarked) * 100) : null,
      classesMarkedCount,
      totalClassesCount: classesStatus.length,
      alertCount,
    },
    mediumSummary,
    classesStatus,
    trend,
  });
}
