import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { MEDIUMS } from "@/lib/constants";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const minConsecutive = Math.max(
    1,
    Math.min(10, Number(searchParams.get("minConsecutive") || "2") || 2)
  );
  const gradeStr = searchParams.get("grade");
  const mediumStr = searchParams.get("medium")?.toUpperCase();

  const isAdmin = user.role === "ADMIN";
  const where: Record<string, unknown> = { active: true };

  if (gradeStr && gradeStr !== "ALL") {
    const g = Number(gradeStr);
    if (Number.isInteger(g) && g >= 1 && g <= 11) {
      where.grade = g;
    }
  }

  if (mediumStr && mediumStr !== "ALL" && MEDIUMS.includes(mediumStr as (typeof MEDIUMS)[number])) {
    where.medium = mediumStr;
  }

  if (!isAdmin) {
    where.AND = [
      {
        OR:
          user.assignments.length > 0
            ? user.assignments.map((a) => ({ grade: a.grade, medium: a.medium }))
            : [{ id: "__none__" }],
      },
    ];
  }

  const students = await prisma.student.findMany({
    where,
    include: {
      attendanceRecords: {
        orderBy: { sessionDate: "desc" },
        take: 12,
        select: {
          sessionDate: true,
          status: true,
        },
      },
    },
    orderBy: [{ grade: "asc" }, { medium: "asc" }, { fullName: "asc" }],
  });

  const alerts = [];

  for (const student of students) {
    let consecutiveAbsences = 0;
    const missedDates: string[] = [];
    let lastPresentDate: string | null = null;

    for (const rec of student.attendanceRecords) {
      if (rec.status === "ABSENT") {
        consecutiveAbsences++;
        missedDates.push(rec.sessionDate);
      } else {
        lastPresentDate = rec.sessionDate;
        break;
      }
    }

    if (consecutiveAbsences >= minConsecutive) {
      alerts.push({
        studentId: student.id,
        admissionNo: student.admissionNo,
        fullName: student.fullName,
        grade: student.grade,
        medium: student.medium,
        parentName: student.parentName,
        parentPhone: student.parentPhone,
        address: student.address,
        consecutiveAbsences,
        missedDates,
        lastPresentDate,
      });
    }
  }

  // Sort most severe absences first
  alerts.sort((a, b) => {
    if (b.consecutiveAbsences !== a.consecutiveAbsences) {
      return b.consecutiveAbsences - a.consecutiveAbsences;
    }
    if (a.grade !== b.grade) return a.grade - b.grade;
    return a.fullName.localeCompare(b.fullName);
  });

  return NextResponse.json({
    minConsecutive,
    totalAlerts: alerts.length,
    alerts,
  });
}
