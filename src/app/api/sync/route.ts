import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  getSyncConfig,
  syncFullBackupToGoogleSheets,
} from "@/lib/google-sheets-sync";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const [config, studentCount, recordCount] = await Promise.all([
    getSyncConfig(),
    prisma.student.count({ where: { active: true } }),
    prisma.attendanceRecord.count(),
  ]);

  return NextResponse.json({
    config,
    stats: {
      studentCount,
      recordCount,
    },
  });
}

const updateConfigSchema = z.object({
  webhookUrl: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || v.startsWith("https://") || v.startsWith("http://"),
      "Webhook URL must start with https://"
    ),
  syncSecret: z.string().trim().max(120),
  mainSheetName: z.string().trim().max(100).optional().default(""),
  autoSyncOnAttendance: z.boolean(),
});

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = updateConfigSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid sync settings" },
        { status: 400 }
      );
    }

    const updated = await prisma.syncConfig.upsert({
      where: { id: "default" },
      update: parsed.data,
      create: {
        id: "default",
        ...parsed.data,
      },
    });

    return NextResponse.json({ ok: true, config: updated });
  } catch (error) {
    console.error("Save sync config error:", error);
    return NextResponse.json(
      { error: "Failed to save Google Sheets settings." },
      { status: 500 }
    );
  }
}

export async function POST() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const result = await syncFullBackupToGoogleSheets();
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
