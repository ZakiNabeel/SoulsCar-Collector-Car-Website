import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { Resend } from "resend";
import { isAdmin, sameOrigin } from "@/lib/admin-auth";
import { callScript, listingsEnabled } from "@/lib/listings/script";
import { sanitizeCarRow } from "@/lib/listings/types";
import { escapeHtml, siteUrl } from "@/lib/listings/format";

const FROM_EMAIL = process.env.RESEND_FROM || "SoulCars <onboarding@resend.dev>";
const validEmail = (e: unknown) =>
  typeof e === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim()) ? e.trim() : "";

async function emailSeller(to: string, subject: string, html: string) {
  try {
    const result = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: FROM_EMAIL,
      to,
      subject,
      html,
    });
    if (result.error) {
      console.error("Seller email failed:", result.error);
      return false;
    }
    return true;
  } catch (err) {
    console.error("Seller email failed:", err);
    return false;
  }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false }, { status: 403 });
  if (!(await isAdmin())) {
    return NextResponse.json({ ok: false, error: "Please log in again." }, { status: 401 });
  }
  if (!listingsEnabled()) {
    return NextResponse.json(
      { ok: false, error: "Listings script is not set up." },
      { status: 503 },
    );
  }

  const body = await req.json().catch(() => null);
  const action = body?.action;
  const id = typeof body?.id === "string" ? body.id : "";

  try {
    if (action === "approve") {
      const car = sanitizeCarRow(body.car);
      if (!id || !car.name || !car.price) {
        return NextResponse.json(
          { ok: false, error: "The car needs at least a name and a price." },
          { status: 400 },
        );
      }
      await callScript("approve", { id, car });
      revalidatePath("/");
      revalidatePath("/cars");

      let emailed = false;
      const to = validEmail(body.sellerEmail);
      if (body.notifySeller && to) {
        const url = `${siteUrl()}/cars`;
        emailed = await emailSeller(
          to,
          `Your ${car.year} ${car.name} is live on SoulCars.pk`,
          `<p style="font-family:sans-serif;font-size:15px">Hi ${escapeHtml(String(body.sellerName || "").split(" ")[0] || "there")},</p>
           <p style="font-family:sans-serif;font-size:15px">Your ${escapeHtml(`${car.year} ${car.name}`)} is now listed on SoulCars.pk. You can see it here: <a href="${url}">${url}</a></p>
           <p style="font-family:sans-serif;font-size:15px">We'll be in touch when buyers ask about it.</p>
           <p style="font-family:sans-serif;font-size:15px">SoulCars.pk</p>`,
        );
      }
      return NextResponse.json({ ok: true, emailed });
    }

    if (action === "reject") {
      const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 1000) : "";
      if (!id) return NextResponse.json({ ok: false, error: "Missing listing." }, { status: 400 });
      await callScript("reject", { id, reason });

      let emailed = false;
      const to = validEmail(body.sellerEmail);
      if (body.notifySeller && to && reason) {
        emailed = await emailSeller(
          to,
          "About your SoulCars.pk listing",
          `<p style="font-family:sans-serif;font-size:15px">Hi ${escapeHtml(String(body.sellerName || "").split(" ")[0] || "there")},</p>
           <p style="font-family:sans-serif;font-size:15px">Thank you for sending your car to SoulCars.pk. We can't list it at the moment:</p>
           <p style="font-family:sans-serif;font-size:15px">${escapeHtml(reason)}</p>
           <p style="font-family:sans-serif;font-size:15px">SoulCars.pk</p>`,
        );
      }
      return NextResponse.json({ ok: true, emailed });
    }

    if (action === "sold") {
      const slug = typeof body.slug === "string" ? body.slug.trim() : "";
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!slug) return NextResponse.json({ ok: false, error: "Missing car." }, { status: 400 });
      await callScript("sold", { slug, name });
      revalidatePath("/");
      revalidatePath("/cars");
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, error: "Unknown action." }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Something went wrong.";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
