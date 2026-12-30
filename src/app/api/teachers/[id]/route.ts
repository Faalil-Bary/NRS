import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, hashPassword } from "@/lib/auth";

const updateTeacherSchema = z.object({
  name: z.string().trim().min(2).optional(),
  email: z.string().trim().email().optional(),
  phone: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) =>
      v === undefined ? undefined : v && v.length > 0 ? v.replace(/[\s-]/g, "") : null
    ),
  password: z
    .string()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  role: z.enum(["ADMIN", "TEACHER"]).optional(),
  active: z.boolean().optional(),
  assignments: z
    .array(
      z.object({
        grade: z.number().int().min(1).max(11),
        medium: z.enum(["ENGLISH", "SINHALA", "TAMIL"]),
      })
    )
    .optional(),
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
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateTeacherSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid update data" },
        { status: 400 }
      );
    }

    if (parsed.data.password && parsed.data.password.length < 6) {
      return NextResponse.json(
        { error: "New password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const updateData: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
    if (parsed.data.email !== undefined) updateData.email = parsed.data.email.toLowerCase();
    if (parsed.data.phone !== undefined) updateData.phone = parsed.data.phone;
    if (parsed.data.role !== undefined) updateData.role = parsed.data.role;
    if (parsed.data.active !== undefined) updateData.active = parsed.data.active;
    if (parsed.data.password) {
      updateData.passwordHash = await hashPassword(parsed.data.password);
      updateData.mustChangePassword = true;
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (parsed.data.assignments !== undefined) {
        await tx.teacherAssignment.deleteMany({ where: { userId: id } });
        const unique = Array.from(
          new Map(parsed.data.assignments.map((a) => [`${a.grade}-${a.medium}`, a])).values()
        );
        if (unique.length > 0) {
          await tx.teacherAssignment.createMany({
            data: unique.map((a) => ({ userId: id, grade: a.grade, medium: a.medium })),
          });
        }
      }

      return tx.user.update({
        where: { id },
        data: updateData,
        include: {
          assignments: { orderBy: [{ grade: "asc" }, { medium: "asc" }] },
        },
      });
    });

    return NextResponse.json({
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
        role: updated.role,
        active: updated.active,
        assignments: updated.assignments.map((a) => ({ grade: a.grade, medium: a.medium })),
      },
    });
  } catch (error) {
    console.error("Update teacher error:", error);
    return NextResponse.json({ error: "Failed to update account." }, { status: 500 });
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
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    if (id === user.id) {
      return NextResponse.json(
        { error: "You cannot delete your own account." },
        { status: 400 }
      );
    }

    const markedCount = await prisma.attendanceRecord.count({ where: { markedById: id } });
    if (markedCount > 0) {
      await prisma.user.update({ where: { id }, data: { active: false } });
      return NextResponse.json({
        ok: true,
        deactivated: true,
        message: "Account has attendance history, so it was deactivated instead of deleted.",
      });
    }

    await prisma.user.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete teacher error:", error);
    return NextResponse.json({ error: "Failed to delete account." }, { status: 500 });
  }
}
