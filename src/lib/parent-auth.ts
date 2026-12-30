import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const PARENT_COOKIE_NAME = "nrs_parent_session";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET || "nrs-dadalla-galle-fallback-dev-secret-key-32";
  return new TextEncoder().encode(secret);
}

export async function createParentSessionToken(studentId: string): Promise<string> {
  return new SignJWT({ sub: studentId, kind: "parent_student" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getJwtSecret());
}

export async function setParentSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(PARENT_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
}

export async function clearParentSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(PARENT_COOKIE_NAME);
}

export async function getParentSessionStudentId(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(PARENT_COOKIE_NAME)?.value;
    if (!token) return null;

    const { payload } = await jwtVerify(token, getJwtSecret());
    if (payload.kind !== "parent_student" || typeof payload.sub !== "string") return null;
    return payload.sub;
  } catch {
    return null;
  }
}
