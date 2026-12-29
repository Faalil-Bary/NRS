import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const PARENT_COOKIE_NAME = "nrs_parent_session";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET || "nrs-dadalla-galle-fallback-dev-secret-key-32";
  return new TextEncoder().encode(secret);
}

/**
 * Normalizes Sri Lankan phone numbers to local 10-digit form (e.g. 0771234567)
 * so formats like "+94 77 123 4567", "94771234567", "077-123-4567" all match cleanly.
 */
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("94") && digits.length === 11) {
    return `0${digits.slice(2)}`;
  }
  if (digits.length === 9 && digits.startsWith("7")) {
    return `0${digits}`;
  }
  return digits;
}

export async function createParentSessionToken(normalizedPhone: string): Promise<string> {
  return new SignJWT({ sub: normalizedPhone, kind: "parent" })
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

export async function getParentSessionPhone(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(PARENT_COOKIE_NAME)?.value;
    if (!token) return null;

    const { payload } = await jwtVerify(token, getJwtSecret());
    if (payload.kind !== "parent" || typeof payload.sub !== "string") return null;
    return payload.sub;
  } catch {
    return null;
  }
}
