import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  createParentSessionToken,
  setParentSessionCookie,
} from "@/lib/parent-auth";

const parentLoginSchema = z.object({
  admissionNo: z.string().trim().min(1, "Please enter the student's Index / Admission Number"),
  dateOfBirth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Please select the student's Date of Birth"),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = parentLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid details" },
        { status: 400 }
      );
    }

    const inputAdm = parsed.data.admissionNo.trim().toUpperCase();
    const inputDob = parsed.data.dateOfBirth.trim();

    // Case-insensitive lookup by Admission / Index Number
    const allStudents = await prisma.student.findMany({
      select: {
        id: true,
        admissionNo: true,
        fullName: true,
        dateOfBirth: true,
      },
    });

    const student = allStudents.find(
      (s) => s.admissionNo.trim().toUpperCase() === inputAdm
    );

    if (!student) {
      return NextResponse.json(
        {
          error:
            "Index / Admission Number not found. Please check the number (e.g. E26995) and try again.",
        },
        { status: 401 }
      );
    }

    if (!student.dateOfBirth) {
      return NextResponse.json(
        {
          error:
            "Date of Birth is not yet recorded for this student. Please ask the school admin to update it.",
        },
        { status: 401 }
      );
    }

    if (student.dateOfBirth.trim() !== inputDob) {
      return NextResponse.json(
        { error: "Date of Birth does not match this Index / Admission Number." },
        { status: 401 }
      );
    }

    const token = await createParentSessionToken(student.id);
    await setParentSessionCookie(token);

    return NextResponse.json({
      ok: true,
      studentName: student.fullName,
      admissionNo: student.admissionNo,
    });
  } catch (error) {
    console.error("Parent login error:", error);
    return NextResponse.json(
      { error: "Unable to verify details right now." },
      { status: 500 }
    );
  }
}
