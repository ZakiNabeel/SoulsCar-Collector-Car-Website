import { createHash, createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

// Password login for /admin. One shared password (ADMIN_PASSWORD) set in the
// hosting env; the session cookie is signed with it, so changing the password
// signs everyone out.
export const ADMIN_COOKIE = "sc_admin";
const SESSION_SECONDS = 7 * 24 * 60 * 60;

export function adminConfigured(): boolean {
  return (process.env.ADMIN_PASSWORD?.trim().length ?? 0) >= 8;
}

function signature(expires: number): string {
  return createHmac("sha256", process.env.ADMIN_PASSWORD!.trim())
    .update(`soulcars-admin.${expires}`)
    .digest("base64url");
}

export function passwordMatches(input: string): boolean {
  if (!adminConfigured()) return false;
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(process.env.ADMIN_PASSWORD!.trim()).digest();
  return timingSafeEqual(a, b);
}

export function newSessionCookie() {
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  return {
    name: ADMIN_COOKIE,
    value: `${expires}.${signature(expires)}`,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_SECONDS,
  };
}

export function validSession(value: string | undefined): boolean {
  if (!value || !adminConfigured()) return false;
  const [exp, sig] = value.split(".");
  const expires = Number(exp);
  if (!expires || expires < Date.now() / 1000 || !sig) return false;
  const expected = Buffer.from(signature(expires));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function isAdmin(): Promise<boolean> {
  const store = await cookies();
  return validSession(store.get(ADMIN_COOKIE)?.value);
}

// Admin API calls must come from this site's own pages.
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
