import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import type { Medium, UserRole } from "@/lib/constants";

const COOKIE_NAME = "nrs_session";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET || "nrs-dadalla-galle-fallback-dev-secret-key-32";
  return new TextEncoder().encode(secret);
}

export interface SessionAssignment {
  grade: number;
  medium: Medium;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  mustChangePassword: boolean;
  assignments: SessionAssignment[];
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(userId: string, role: string): Promise<string> {
  return new SignJWT({ sub: userId, role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("14d")
    .sign(getJwtSecret());
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14, // 14 days
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return null;

    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.sub) return null;

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        assignments: {
          orderBy: [{ grade: "asc" }, { medium: "asc" }],
        },
      },
    });

    if (!user || !user.active) return null;

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role as UserRole,
      mustChangePassword: user.mustChangePassword,
      assignments: user.assignments.map((a) => ({
        grade: a.grade,
        medium: a.medium as Medium,
      })),
    };
  } catch {
    return null;
  }
}

export function canAccessClass(user: SessionUser, grade: number, medium: string): boolean {
  if (user.role === "ADMIN") return true;
  return user.assignments.some((a) => a.grade === grade && a.medium === medium);
}
