import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { GRADES, MEDIUMS } from "@/lib/constants";
import { addDays, getTodayColombo } from "@/lib/dates";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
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

  if (mediumStr && mediumStr !== "ALL" && MEDIUMS.includes(mediumStr as (typeof MEDIUMS)[number])) {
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

  const [records, students, holidaysInRange] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: recordWhere,
      orderBy: [{ sessionDate: "asc" }],
      select: {
        studentId: true,
        sessionDate: true,
        status: true,
        grade: true,
        medium: true,
      },
    }),
    prisma.student.findMany({
      where: studentWhere,
      orderBy: [{ grade: "asc" }, { medium: "asc" }, { fullName: "asc" }],
      select: {
        id: true,
        admissionNo: true,
        fullName: true,
        grade: true,
        medium: true,
        parentName: true,
        parentPhone: true,
        enrolledDate: true,
      },
    }),
    prisma.schoolHoliday.findMany({
      where: { date: { gte: from, lte: to } },
      orderBy: { date: "asc" },
      select: { id: true, date: true, reason: true },
    }),
  ]);

  const distinctSundays = Array.from(new Set(records.map((r) => r.sessionDate))).sort();

  const totalPresent = records.filter((r) => r.status === "PRESENT").length;
  const totalAbsent = records.filter((r) => r.status === "ABSENT").length;
  const totalRecords = totalPresent + totalAbsent;

  // By Medium
  const byMedium = MEDIUMS.map((medium) => {
    const medRecords = records.filter((r) => r.medium === medium);
    const present = medRecords.filter((r) => r.status === "PRESENT").length;
    const absent = medRecords.filter((r) => r.status === "ABSENT").length;
    const total = present + absent;
    const studentCount = students.filter((s) => s.medium === medium).length;
    return {
      medium,
      studentCount,
      present,
      absent,
      total,
      rate: total > 0 ? Math.round((present / total) * 100) : 0,
    };
  });

  // By Grade
  const byGrade = GRADES.map((grade) => {
    const gradeRecords = records.filter((r) => r.grade === grade);
    const present = gradeRecords.filter((r) => r.status === "PRESENT").length;
    const absent = gradeRecords.filter((r) => r.status === "ABSENT").length;
    const total = present + absent;
    const studentCount = students.filter((s) => s.grade === grade).length;
    return {
      grade,
      studentCount,
      present,
      absent,
      total,
      rate: total > 0 ? Math.round((present / total) * 100) : 0,
    };
  }).filter((g) => g.studentCount > 0 || g.total > 0);

  // Fetch assigned teachers for classwise summary
  const teacherAssignments = await prisma.teacherAssignment.findMany({
    where: { user: { active: true } },
    include: { user: { select: { name: true } } },
  });
  const teachersByClass = new Map<string, string[]>();
  for (const ta of teacherAssignments) {
    const key = `${ta.grade}-${ta.medium}`;
    const list = teachersByClass.get(key) ?? [];
    list.push(ta.user.name);
    teachersByClass.set(key, list);
  }

  // By Class (Grade + Medium)
  const byClass = GRADES.flatMap((grade) =>
    MEDIUMS.map((medium) => {
      const clsStudents = students.filter((s) => s.grade === grade && s.medium === medium);
      const clsRecords = records.filter((r) => r.grade === grade && r.medium === medium);
      const present = clsRecords.filter((r) => r.status === "PRESENT").length;
      const absent = clsRecords.filter((r) => r.status === "ABSENT").length;
      const total = present + absent;
      const sessionsMarked = new Set(clsRecords.map((r) => r.sessionDate)).size;
      return {
        grade,
        medium,
        studentCount: clsStudents.length,
        sessionsMarked,
        present,
        absent,
        total,
        rate: total > 0 ? Math.round((present / total) * 100) : 0,
        teachers: teachersByClass.get(`${grade}-${medium}`) ?? [],
      };
    })
  ).filter((c) => c.studentCount > 0 || c.total > 0);

  // By Sunday
  const bySunday = distinctSundays.map((date) => {
    const dayRecs = records.filter((r) => r.sessionDate === date);
    const present = dayRecs.filter((r) => r.status === "PRESENT").length;
    const absent = dayRecs.filter((r) => r.status === "ABSENT").length;
    const total = present + absent;
    return {
      date,
      present,
      absent,
      total,
      rate: total > 0 ? Math.round((present / total) * 100) : 0,
    };
  });

  // By Student
  const recsByStudent = new Map<string, { sessionDate: string; status: string }[]>();
  for (const r of records) {
    const arr = recsByStudent.get(r.studentId) ?? [];
    arr.push({ sessionDate: r.sessionDate, status: r.status });
    recsByStudent.set(r.studentId, arr);
  }

  const byStudent = students.map((s) => {
    // Only count Sundays on or after the student's enrollment date
    const sRecs = (recsByStudent.get(s.id) ?? []).filter(
      (r) => r.sessionDate >= s.enrolledDate
    );
    const present = sRecs.filter((r) => r.status === "PRESENT").length;
    const absent = sRecs.filter((r) => r.status === "ABSENT").length;
    const total = present + absent;

    // Count trailing consecutive absences in range
    let consecutiveAbsences = 0;
    for (let i = sRecs.length - 1; i >= 0; i--) {
      if (sRecs[i].status === "ABSENT") consecutiveAbsences++;
      else break;
    }

    return {
      id: s.id,
      admissionNo: s.admissionNo,
      fullName: s.fullName,
      grade: s.grade,
      medium: s.medium,
      parentName: s.parentName,
      parentPhone: s.parentPhone,
      enrolledDate: s.enrolledDate,
      present,
      absent,
      total,
      rate: total > 0 ? Math.round((present / total) * 100) : 0,
      consecutiveAbsences,
    };
  });

  return NextResponse.json({
    range: { from, to },
    holidaysInRange,
    overall: {
      totalSundays: distinctSundays.length,
      totalStudents: students.length,
      totalRecords,
      totalPresent,
      totalAbsent,
      attendanceRate: totalRecords > 0 ? Math.round((totalPresent / totalRecords) * 100) : 0,
    },
    byMedium,
    byGrade,
    byClass,
    bySunday,
    byStudent,
  });
}
