import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date");

  if (date) {
    const holiday = await prisma.schoolHoliday.findUnique({
      where: { date },
      include: { createdBy: { select: { name: true } } },
    });
    return NextResponse.json({ holiday });
  }

  const holidays = await prisma.schoolHoliday.findMany({
    orderBy: { date: "desc" },
    include: { createdBy: { select: { name: true } } },
  });

  return NextResponse.json({
    holidays: holidays.map((h) => ({
      id: h.id,
      date: h.date,
      reason: h.reason,
      createdBy: h.createdBy.name,
      createdAt: h.createdAt,
    })),
  });
}

const createHolidaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid date (YYYY-MM-DD) is required"),
  reason: z.string().trim().min(2, "Please provide a holiday reason"),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Only administrators can add school holidays." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = createHolidaySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid holiday details" },
        { status: 400 }
      );
    }

    const holiday = await prisma.schoolHoliday.upsert({
      where: { date: parsed.data.date },
      update: {
        reason: parsed.data.reason,
        createdById: user.id,
      },
      create: {
        date: parsed.data.date,
        reason: parsed.data.reason,
        createdById: user.id,
      },
      include: { createdBy: { select: { name: true } } },
    });

    return NextResponse.json(
      {
        holiday: {
          id: holiday.id,
          date: holiday.date,
          reason: holiday.reason,
          createdBy: holiday.createdBy.name,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create holiday error:", error);
    return NextResponse.json({ error: "Failed to save holiday." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Only administrators can remove school holidays." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const date = searchParams.get("date");

  if (!id && !date) {
    return NextResponse.json({ error: "Holiday id or date is required." }, { status: 400 });
  }

  try {
    if (id) {
      await prisma.schoolHoliday.delete({ where: { id } });
    } else if (date) {
      await prisma.schoolHoliday.delete({ where: { date } });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete holiday error:", error);
    return NextResponse.json({ error: "Failed to remove holiday." }, { status: 500 });
  }
}
