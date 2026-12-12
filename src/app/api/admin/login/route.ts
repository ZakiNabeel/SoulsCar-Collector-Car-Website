import { NextResponse } from "next/server";
import { adminConfigured, newSessionCookie, passwordMatches, sameOrigin } from "@/lib/admin-auth";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false }, { status: 403 });
  if (!adminConfigured()) {
    return NextResponse.json({ ok: false, error: "Admin login is not set up." }, { status: 503 });
  }
  const body = await req.json().catch(() => ({}));
  const password = typeof body?.password === "string" ? body.password : "";
  if (!passwordMatches(password)) {
    // Slow down guessing a little.
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ ok: false, error: "Wrong password." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(newSessionCookie());
  return res;
}
