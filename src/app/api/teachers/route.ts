import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, hashPassword } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const users = await prisma.user.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
    include: {
      assignments: {
        orderBy: [{ grade: "asc" }, { medium: "asc" }],
      },
    },
  });

  return NextResponse.json({
    users: users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      active: u.active,
      assignments: u.assignments.map((a) => ({
        grade: a.grade,
        medium: a.medium,
      })),
      createdAt: u.createdAt,
    })),
  });
}

const createTeacherSchema = z.object({
  name: z.string().trim().min(2, "Full name is required"),
  email: z.string().trim().email("Valid email is required"),
  phone: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v.replace(/[\s-]/g, "") : null)),
  password: z
    .string()
    .optional()
    .transform((v) => (v && v.trim().length > 0 ? v.trim() : "nrs12345"))
    .refine((v) => v.length >= 6, "Password must be at least 6 characters"),
  role: z.enum(["ADMIN", "TEACHER"]).default("TEACHER"),
  assignments: z
    .array(
      z.object({
        grade: z.number().int().min(1).max(11),
        medium: z.enum(["ENGLISH", "SINHALA", "TAMIL"]),
      })
    )
    .optional()
    .default([]),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = createTeacherSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid user details" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const phone = parsed.data.phone;

    const existingEmail = await prisma.user.findUnique({ where: { email } });
    if (existingEmail) {
      return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    }
    if (phone) {
      const existingPhone = await prisma.user.findUnique({ where: { phone } });
      if (existingPhone) {
        return NextResponse.json({ error: "An account with this phone number already exists." }, { status: 409 });
      }
    }

    const passwordHash = await hashPassword(parsed.data.password);

    // Deduplicate assignments
    const uniqueAssignments = Array.from(
      new Map(parsed.data.assignments.map((a) => [`${a.grade}-${a.medium}`, a])).values()
    );

    const created = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email,
        phone,
        passwordHash,
        role: parsed.data.role,
        active: true,
        mustChangePassword: true,
        assignments: {
          create: uniqueAssignments,
        },
      },
      include: {
        assignments: { orderBy: [{ grade: "asc" }, { medium: "asc" }] },
      },
    });

    return NextResponse.json(
      {
        user: {
          id: created.id,
          name: created.name,
          email: created.email,
          phone: created.phone,
          role: created.role,
          active: created.active,
          assignments: created.assignments.map((a) => ({ grade: a.grade, medium: a.medium })),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create teacher error:", error);
    return NextResponse.json({ error: "Failed to create account." }, { status: 500 });
  }
}
