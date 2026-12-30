import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { MEDIUMS } from "@/lib/constants";
import { getTodayColombo } from "@/lib/dates";
import { triggerAutoSyncIfEnabled } from "@/lib/google-sheets-sync";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const gradeStr = searchParams.get("grade");
  const mediumStr = searchParams.get("medium")?.toUpperCase();
  const search = searchParams.get("q")?.trim();
  const includeInactive = searchParams.get("includeInactive") === "true";

  const isAdmin = user.role === "ADMIN";
  const where: Record<string, unknown> = {};

  if (!includeInactive) {
    where.active = true;
  }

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

  if (search) {
    const searchCondition = {
      OR: [
        { fullName: { contains: search } },
        { admissionNo: { contains: search } },
        { parentName: { contains: search } },
        { parentPhone: { contains: search } },
        { address: { contains: search } },
      ],
    };
    if (Array.isArray(where.AND)) {
      where.AND.push(searchCondition);
    } else {
      where.AND = [searchCondition];
    }
  }

  const students = await prisma.student.findMany({
    where,
    orderBy: [{ grade: "asc" }, { medium: "asc" }, { fullName: "asc" }],
  });

  // Compute next suggested Admission No for Admins registering new students
  let nextAdmissionNo = "NRS-0001";
  if (isAdmin) {
    const allAdm = await prisma.student.findMany({
      select: { admissionNo: true },
    });
    let maxNum = 0;
    for (const s of allAdm) {
      const m = s.admissionNo.match(/(\d+)$/);
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    nextAdmissionNo = `NRS-${String(maxNum + 1).padStart(4, "0")}`;
  }

  return NextResponse.json({ students, nextAdmissionNo });
}

const createStudentSchema = z.object({
  admissionNo: z.string().trim().min(1, "Admission number is required"),
  fullName: z.string().trim().min(2, "Student full name is required"),
  grade: z.coerce.number().int().min(1).max(11),
  medium: z.enum(["ENGLISH", "SINHALA", "TAMIL"]),
  parentName: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : "Not provided")),
  parentPhone: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : "Not provided")),
  dateOfBirth: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  address: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  enrolledDate: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : getTodayColombo())),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Only administrators can add students." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = createStudentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid student data" },
        { status: 400 }
      );
    }

    const existing = await prisma.student.findUnique({
      where: { admissionNo: parsed.data.admissionNo },
    });
    if (existing) {
      return NextResponse.json(
        { error: `Admission number ${parsed.data.admissionNo} already exists.` },
        { status: 409 }
      );
    }

    const student = await prisma.student.create({
      data: parsed.data,
    });

    triggerAutoSyncIfEnabled();

    return NextResponse.json({ student }, { status: 201 });
  } catch (error) {
    console.error("Create student error:", error);
    return NextResponse.json({ error: "Failed to create student." }, { status: 500 });
  }
}
