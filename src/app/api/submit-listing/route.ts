import { Resend } from "resend";
import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { waMeLink } from "@/lib/whatsapp";
import { callScript, listingsEnabled } from "@/lib/listings/script";
import { cloudinaryConfigured, uploadListingPhotos } from "@/lib/listings/cloudinary-upload";
import {
  buildCarRow,
  escapeHtml,
  normalizePhone,
  siteUrl,
  toSlug,
  type SellerSubmission,
} from "@/lib/listings/format";

const ADMIN_EMAIL = "soulcarspakistan@gmail.com";
// Must be an address on a domain verified in Resend, otherwise delivery is
// restricted to the Resend account owner only. Falls back to the sandbox sender.
const FROM_EMAIL = process.env.RESEND_FROM || "SoulCars <onboarding@resend.dev>";

// Only use the seller's email as replyTo if it's a valid address — a malformed
// value makes Resend reject the whole send.
const validReplyTo = (email?: string) =>
  email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? email.trim() : undefined;

// Email sends with photo attachments can take a while on a cold function.
export const maxDuration = 60;

// Resend rejects emails over ~40MB; stay well under it so one oversized
// upload can't sink the whole submission.
const MAX_ATTACHMENT_BYTES = 30 * 1024 * 1024;

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim().slice(0, 4000) : "";
};

function detailsTable(fields: SellerSubmission) {
  return `
    <table style="border-collapse:collapse;width:100%;font-family:sans-serif;font-size:14px">
      <tr style="background:#f5f5f5"><th style="padding:8px 12px;text-align:left">Field</th><th style="padding:8px 12px;text-align:left">Value</th></tr>
      ${[
        ["Make", fields.make],
        ["Model", fields.model],
        ["Year", fields.year],
        ["Mileage", fields.mileage],
        ["Engine", fields.engine],
        ["Transmission", fields.transmission],
        ["Condition", fields.condition],
        ["Asking Price", fields.price],
        ["City", fields.city],
        ["Seller Name", fields.name],
        ["Phone", fields.phone],
        ["Email", fields.email],
      ]
        .map(
          ([k, v]) =>
            `<tr><td style="padding:8px 12px;border-bottom:1px solid #eee;color:#666">${k}</td><td style="padding:8px 12px;border-bottom:1px solid #eee">${escapeHtml(v) || "—"}</td></tr>`,
        )
        .join("")}
    </table>
    ${fields.notes ? `<p style="margin-top:24px;font-family:sans-serif;font-size:14px"><strong>Notes:</strong><br>${escapeHtml(fields.notes)}</p>` : ""}`;
}

function waButton(fields: SellerSubmission) {
  const firstName = fields.name.split(" ")[0] || "there";
  const draftMessage = `Hi ${firstName}, thanks for listing your ${fields.year} ${fields.make} ${fields.model} on SoulCars.pk! This is Harris from SoulCars — happy to help with next steps.`;
  const waLink = waMeLink(fields.phone, draftMessage);
  return waLink
    ? `<p style="margin-top:24px"><a href="${waLink}" style="display:inline-block;background:#25D366;color:#fff;font-family:sans-serif;font-size:14px;padding:10px 20px;text-decoration:none;border-radius:4px">Message ${escapeHtml(firstName)} on WhatsApp</a></p>`
    : "";
}

async function collectAttachments(photoFiles: File[]) {
  const attachments: { filename: string; content: Buffer }[] = [];
  let attachmentBytes = 0;
  let skippedPhotos = 0;
  for (const file of photoFiles) {
    if (attachmentBytes + file.size > MAX_ATTACHMENT_BYTES) {
      skippedPhotos++;
      continue;
    }
    attachments.push({ filename: file.name, content: Buffer.from(await file.arrayBuffer()) });
    attachmentBytes += file.size;
  }
  return { attachments, skippedPhotos };
}

// The original flow: email the details and photos to the admin inbox. Used when
// automatic listings are switched off, and as the safety net if they fail.
async function sendLegacyEmail(fields: SellerSubmission, photoFiles: File[], note = "") {
  const { attachments, skippedPhotos } = await collectAttachments(photoFiles);
  const html = `
    <h2 style="font-family:serif;margin-bottom:24px">New Car Listing — SoulCars.pk</h2>
    ${note ? `<p style="font-family:sans-serif;font-size:13px;color:#c00">${escapeHtml(note)}</p>` : ""}
    ${detailsTable(fields)}
    <p style="margin-top:24px;font-family:sans-serif;font-size:12px;color:#999">${attachments.length} photo(s) attached.${skippedPhotos ? ` ${skippedPhotos} photo(s) were too large to attach — ask the seller to WhatsApp them.` : ""}</p>
    ${waButton(fields)}
  `;

  const baseEmail = {
    from: FROM_EMAIL,
    to: ADMIN_EMAIL,
    replyTo: validReplyTo(fields.email),
    subject: `New Listing: ${fields.year} ${fields.make} ${fields.model}`,
    html,
  };

  const resend = new Resend(process.env.RESEND_API_KEY);
  let result = await resend.emails.send({ ...baseEmail, attachments });
  console.log("Resend result:", JSON.stringify(result));
  if (result.error && attachments.length > 0) {
    // Never lose the lead over the photos: if the send with attachments is
    // rejected (size limits etc.), deliver the listing details alone.
    console.error("Resend rejected send with attachments, retrying without:", result.error);
    result = await resend.emails.send({
      ...baseEmail,
      html: `${html}<p style="font-family:sans-serif;font-size:12px;color:#c00">Photos could not be attached — ask the seller to WhatsApp them.</p>`,
    });
    console.log("Resend retry result:", JSON.stringify(result));
  }
  return result;
}

// Automatic flow: photos to Cloudinary, a ready-made row in the Pending tab,
// and a short email to the owner with a link to the approval page.
async function submitForApproval(
  fields: SellerSubmission,
  photoFiles: File[],
): Promise<NextResponse> {
  const check = await callScript<{ allowed: boolean; reason?: string }>("check", {
    phone: normalizePhone(fields.phone),
    make: fields.make,
    model: fields.model,
    year: fields.year,
  });
  if (!check.allowed) {
    const message =
      check.reason === "duplicate"
        ? "We already have this car from you and it's waiting for review. We'll be in touch soon."
        : "We've received several listings from this number today. Please try again tomorrow or message us on WhatsApp.";
    return NextResponse.json(
      { ok: false, error: message },
      { status: check.reason === "duplicate" ? 409 : 429 },
    );
  }

  const id = randomUUID().replace(/-/g, "").slice(0, 10);
  const slug = toSlug(`${fields.year} ${fields.make} ${fields.model}`) || `car-${id}`;
  const folder = `${slug}-${id.slice(0, 4)}`;

  let urls: string[] = [];
  let uploadError = "";
  if (photoFiles.length && cloudinaryConfigured()) {
    try {
      urls = await uploadListingPhotos(photoFiles, folder);
    } catch (err) {
      console.error("Listing photo upload failed:", err);
      uploadError = "Photos could not be saved to Cloudinary, so they are attached to this email.";
    }
  }

  const car = buildCarRow(fields, {
    slug,
    folder: urls.length ? folder : "",
    cover: urls[0] ?? "",
  });

  await callScript("submit", {
    id,
    submittedAt: new Date().toISOString(),
    sellerName: fields.name,
    sellerPhone: fields.phone,
    sellerEmail: fields.email,
    notes: fields.notes,
    car,
  });

  const thumbs = urls
    .slice(0, 6)
    .map(
      (u) =>
        `<img src="${u.replace("/upload/", "/upload/w_240,h_160,c_fill,q_auto,f_auto/")}" width="120" height="80" style="object-fit:cover;margin:0 6px 6px 0" alt="">`,
    )
    .join("");
  const html = `
    <h2 style="font-family:serif;margin-bottom:8px">New car waiting for approval</h2>
    <p style="font-family:sans-serif;font-size:14px;color:#444">The listing is ready. Check it, edit anything, and tap Approve to put it on the site.</p>
    <p style="margin:20px 0"><a href="${siteUrl()}/admin" style="display:inline-block;background:#111;color:#fff;font-family:sans-serif;font-size:14px;padding:12px 22px;text-decoration:none">Review and approve</a></p>
    ${uploadError ? `<p style="font-family:sans-serif;font-size:13px;color:#c00">${uploadError}</p>` : ""}
    <div>${thumbs}</div>
    ${detailsTable(fields)}
    ${waButton(fields)}
  `;

  const { attachments } = uploadError
    ? await collectAttachments(photoFiles)
    : { attachments: [] as { filename: string; content: Buffer }[] };
  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const result = await resend.emails.send({
      from: FROM_EMAIL,
      to: ADMIN_EMAIL,
      replyTo: validReplyTo(fields.email),
      subject: `Approve listing: ${fields.year} ${fields.make} ${fields.model}`,
      html,
      attachments,
    });
    if (result.error) console.error("Approval email failed (listing is saved):", result.error);
  } catch (err) {
    // The listing is already in the Pending tab, so the seller still succeeds.
    console.error("Approval email failed (listing is saved):", err);
  }
  return NextResponse.json({ ok: true });
}

export async function POST(req: Request) {
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch (err) {
    console.error("Failed to parse listing form data:", err);
    return NextResponse.json(
      { ok: false, error: "Upload could not be read — photos may be too large." },
      { status: 400 },
    );
  }

  // Hidden field that people never see. Bots fill it; pretend all went well.
  if (str(formData, "website")) {
    console.warn("Listing rejected by bot trap");
    return NextResponse.json({ ok: true });
  }

  const fields: SellerSubmission = {
    make: str(formData, "make"),
    model: str(formData, "model"),
    year: str(formData, "year"),
    mileage: str(formData, "mileage"),
    engine: str(formData, "engine"),
    transmission: str(formData, "transmission"),
    condition: str(formData, "condition"),
    notes: str(formData, "notes"),
    price: str(formData, "price"),
    city: str(formData, "city"),
    name: str(formData, "sellerName"),
    phone: str(formData, "phone"),
    email: str(formData, "email"),
  };

  if (!fields.make || !fields.model || !fields.year || !fields.name || !fields.phone) {
    return NextResponse.json(
      { ok: false, error: "Please fill in the car details, your name and phone." },
      { status: 400 },
    );
  }

  const photoFiles = (formData.getAll("photos") as File[]).filter(
    (f) => f instanceof File && f.size > 0,
  );

  if (listingsEnabled()) {
    try {
      return await submitForApproval(fields, photoFiles);
    } catch (err) {
      // Never lose a lead: if the sheet or script is down, fall back to email.
      console.error("Automatic listing failed, falling back to email:", err);
      try {
        const result = await sendLegacyEmail(
          fields,
          photoFiles,
          "Automatic listing failed for this submission. Add it to the sheet by hand.",
        );
        if (!result.error) return NextResponse.json({ ok: true });
      } catch (mailErr) {
        console.error("Fallback email failed:", mailErr);
      }
      return NextResponse.json({ ok: false, error: "Failed to submit listing" }, { status: 500 });
    }
  }

  try {
    const result = await sendLegacyEmail(fields, photoFiles);
    if (result.error) {
      console.error("Resend returned an error:", result.error);
      return NextResponse.json(
        { ok: false, error: result.error.message || "Failed to send email" },
        { status: 500 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Resend error:", err);
    return NextResponse.json({ ok: false, error: "Failed to send email" }, { status: 500 });
  }
}
