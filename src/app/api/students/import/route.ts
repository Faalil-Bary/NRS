import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { normalizeGrade, normalizeMedium } from "@/lib/constants";
import { triggerAutoSyncIfEnabled } from "@/lib/google-sheets-sync";

const importRowSchema = z.object({
  admissionNo: z.string().trim().min(1),
  fullName: z.string().trim().min(1),
  grade: z.union([z.string(), z.number()]),
  medium: z.string().trim().min(1),
  parentName: z.string().trim().optional().default(""),
  parentPhone: z.string().trim().optional().default(""),
  dateOfBirth: z.string().trim().optional().nullable(),
  address: z.string().trim().optional().nullable(),
  enrolledDate: z.string().trim().optional().nullable(),
});

const importPayloadSchema = z.object({
  rows: z.array(importRowSchema).min(1, "No student rows provided"),
  updateExisting: z.boolean().optional().default(true),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Only administrators can import students." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = importPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid import data" },
        { status: 400 }
      );
    }

    const { rows, updateExisting } = parsed.data;
    let created = 0;
    let updated = 0;
    let skipped = 0;
    const errors: { row: number; admissionNo: string; reason: string }[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const grade = normalizeGrade(row.grade);
      const medium = normalizeMedium(row.medium);

      if (!grade) {
        errors.push({
          row: i + 1,
          admissionNo: row.admissionNo,
          reason: `Invalid grade "${row.grade}" (must be 1–11)`,
        });
        skipped++;
        continue;
      }

      if (!medium) {
        errors.push({
          row: i + 1,
          admissionNo: row.admissionNo,
          reason: `Invalid medium "${row.medium}" (must be English, Sinhala, or Tamil)`,
        });
        skipped++;
        continue;
      }

      const existing = await prisma.student.findUnique({
        where: { admissionNo: row.admissionNo },
      });

      const data = {
        admissionNo: row.admissionNo,
        fullName: row.fullName,
        grade,
        medium,
        parentName: row.parentName || "Not provided",
        parentPhone: row.parentPhone || "Not provided",
        dateOfBirth: row.dateOfBirth && row.dateOfBirth.length > 0 ? row.dateOfBirth : null,
        address: row.address && row.address.length > 0 ? row.address : null,
        ...(row.enrolledDate && /^\d{4}-\d{2}-\d{2}$/.test(row.enrolledDate)
          ? { enrolledDate: row.enrolledDate }
          : {}),
        active: true,
      };

      if (existing) {
        if (updateExisting) {
          await prisma.student.update({
            where: { id: existing.id },
            data,
          });
          updated++;
        } else {
          skipped++;
        }
      } else {
        await prisma.student.create({ data });
        created++;
      }
    }

    if (created > 0 || updated > 0) {
      triggerAutoSyncIfEnabled();
    }

    return NextResponse.json({
      ok: true,
      created,
      updated,
      skipped,
      totalProcessed: rows.length,
      errors,
    });
  } catch (error) {
    console.error("Import students error:", error);
    return NextResponse.json({ error: "Failed to import students." }, { status: 500 });
  }
}
