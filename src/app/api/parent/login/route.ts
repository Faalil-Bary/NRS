import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  createParentSessionToken,
  normalizePhone,
  setParentSessionCookie,
} from "@/lib/parent-auth";

const parentLoginSchema = z.object({
  parentPhone: z.string().trim().min(7, "Please enter your registered phone number"),
  admissionNo: z.string().trim().optional(),
  dateOfBirth: z.string().trim().optional(),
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

    const inputPhone = normalizePhone(parsed.data.parentPhone);
    const inputAdm = parsed.data.admissionNo?.trim().toUpperCase() || "";
    const inputDob = parsed.data.dateOfBirth?.trim() || "";

    if (!inputAdm && !inputDob) {
      return NextResponse.json(
        { error: "Please enter your child's Admission Number or Date of Birth." },
        { status: 400 }
      );
    }

    // Load active students and match normalized phone + (admissionNo or dateOfBirth)
    const activeStudents = await prisma.student.findMany({
      where: { active: true },
      select: {
        id: true,
        admissionNo: true,
        fullName: true,
        parentName: true,
        parentPhone: true,
        dateOfBirth: true,
      },
    });

    const phoneMatched = activeStudents.filter(
      (s) => normalizePhone(s.parentPhone) === inputPhone
    );

    if (phoneMatched.length === 0) {
      return NextResponse.json(
        {
          error:
            "We could not find a student registered with that parent phone number. Please check with the school office.",
        },
        { status: 401 }
      );
    }

    const verified = phoneMatched.some((s) => {
      if (inputAdm && s.admissionNo.trim().toUpperCase() === inputAdm) return true;
      if (inputDob && s.dateOfBirth && s.dateOfBirth.trim() === inputDob) return true;
      return false;
    });

    if (!verified) {
      return NextResponse.json(
        {
          error: inputAdm
            ? "The Admission Number does not match this phone number."
            : "The Date of Birth does not match this phone number.",
        },
        { status: 401 }
      );
    }

    const token = await createParentSessionToken(inputPhone);
    await setParentSessionCookie(token);

    return NextResponse.json({
      ok: true,
      parentName: phoneMatched[0].parentName,
      childrenCount: phoneMatched.length,
    });
  } catch (error) {
    console.error("Parent login error:", error);
    return NextResponse.json(
      { error: "Unable to verify details right now." },
      { status: 500 }
    );
  }
}
