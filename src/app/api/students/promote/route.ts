import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { GRADES, MEDIUMS } from "@/lib/constants";
import { triggerAutoSyncIfEnabled } from "@/lib/google-sheets-sync";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const activeStudents = await prisma.student.findMany({
    where: { active: true },
    select: { id: true, grade: true, medium: true },
  });

  const summary = GRADES.map((grade) => {
    const inGrade = activeStudents.filter((s) => s.grade === grade);
    return {
      grade,
      nextGrade: grade < 11 ? grade + 1 : null, // null = Graduate / Archive
      total: inGrade.length,
      byMedium: Object.fromEntries(
        MEDIUMS.map((m) => [m, inGrade.filter((s) => s.medium === m).length])
      ),
    };
  });

  return NextResponse.json({
    totalActive: activeStudents.length,
    summary,
  });
}

const promoteSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("ALL_SCHOOL"),
    graduateGrade11: z.boolean().default(true),
  }),
  z.object({
    mode: z.literal("SINGLE_GRADE"),
    fromGrade: z.number().int().min(1).max(11),
    medium: z.enum(["ALL", "ENGLISH", "SINHALA", "TAMIL"]).default("ALL"),
    graduateIfGrade11: z.boolean().default(true),
  }),
]);

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Only administrators can promote student grades." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = promoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid promotion options" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    let promotedCount = 0;
    let graduatedCount = 0;

    if (data.mode === "ALL_SCHOOL") {
      // Execute top-down (Grade 11 -> Graduate, 10 -> 11, ..., 1 -> 2) inside a single transaction
      // so no student is ever double-promoted.
      await prisma.$transaction(async (tx) => {
        if (data.graduateGrade11) {
          const grad = await tx.student.updateMany({
            where: { grade: 11, active: true },
            data: { active: false },
          });
          graduatedCount = grad.count;
        }

        for (let g = 10; g >= 1; g--) {
          const res = await tx.student.updateMany({
            where: { grade: g, active: true },
            data: { grade: g + 1 },
          });
          promotedCount += res.count;
        }
      });
    } else {
      const where: Record<string, unknown> = {
        grade: data.fromGrade,
        active: true,
      };
      if (data.medium !== "ALL") {
        where.medium = data.medium;
      }

      if (data.fromGrade === 11) {
        if (!data.graduateIfGrade11) {
          return NextResponse.json(
            { error: "Grade 11 is the final grade and can only be graduated/archived." },
            { status: 400 }
          );
        }
        const grad = await prisma.student.updateMany({
          where,
          data: { active: false },
        });
        graduatedCount = grad.count;
      } else {
        const res = await prisma.student.updateMany({
          where,
          data: { grade: data.fromGrade + 1 },
        });
        promotedCount = res.count;
      }
    }

    triggerAutoSyncIfEnabled();

    return NextResponse.json({
      ok: true,
      promotedCount,
      graduatedCount,
      message:
        data.mode === "ALL_SCHOOL"
          ? `Promoted ${promotedCount} student${promotedCount === 1 ? "" : "s"} to the next grade${
              graduatedCount > 0 ? ` and graduated ${graduatedCount} Grade 11 student${graduatedCount === 1 ? "" : "s"}` : ""
            }. All historical attendance records remain preserved under their original grades.`
          : data.fromGrade === 11
          ? `Graduated (archived) ${graduatedCount} Grade 11 student${graduatedCount === 1 ? "" : "s"}.`
          : `Promoted ${promotedCount} student${promotedCount === 1 ? "" : "s"} from Grade ${data.fromGrade} to Grade ${data.fromGrade + 1}.`,
    });
  } catch (error) {
    console.error("Promote students error:", error);
    return NextResponse.json(
      { error: "Failed to promote students." },
      { status: 500 }
    );
  }
}
