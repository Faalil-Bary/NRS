import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

const updateStudentSchema = z.object({
  admissionNo: z.string().trim().min(1).optional(),
  fullName: z.string().trim().min(2).optional(),
  grade: z.coerce.number().int().min(1).max(11).optional(),
  medium: z.enum(["ENGLISH", "SINHALA", "TAMIL"]).optional(),
  parentName: z.string().trim().min(2).optional(),
  parentPhone: z.string().trim().min(7).optional(),
  dateOfBirth: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
  address: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
  enrolledDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enrolled date must be YYYY-MM-DD")
    .optional(),
  active: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Only administrators can edit students." }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateStudentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid student update data" },
        { status: 400 }
      );
    }

    if (parsed.data.admissionNo) {
      const conflict = await prisma.student.findFirst({
        where: { admissionNo: parsed.data.admissionNo, NOT: { id } },
      });
      if (conflict) {
        return NextResponse.json(
          { error: `Admission number ${parsed.data.admissionNo} is already assigned.` },
          { status: 409 }
        );
      }
    }

    const student = await prisma.student.update({
      where: { id },
      data: parsed.data,
    });

    return NextResponse.json({ student });
  } catch (error) {
    console.error("Update student error:", error);
    return NextResponse.json({ error: "Failed to update student." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Only administrators can remove students." }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    await prisma.student.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete student error:", error);
    return NextResponse.json({ error: "Failed to delete student." }, { status: 500 });
  }
}
