import { createHash } from "crypto";

// Signed uploads into the same Cloudinary parent folder the site reads from
// (see CLOUDINARY_PARENT_FOLDER in lib/sheets.ts). Photos are named 1, 2, 3…
// so the first one is picked up as the cover, like hand-made folders.
const PARENT = process.env.CLOUDINARY_PARENT_FOLDER?.trim() || "Website Inventory";

export function cloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
    process.env.CLOUDINARY_API_KEY?.trim() &&
    process.env.CLOUDINARY_API_SECRET?.trim(),
  );
}

function sign(params: Record<string, string>, secret: string): string {
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1")
    .update(toSign + secret)
    .digest("hex");
}

async function uploadOne(file: File, folder: string, publicId: string): Promise<string> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME!.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY!.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET!.trim();

  const params = {
    folder: `${PARENT}/${folder}`,
    public_id: publicId,
    timestamp: String(Math.floor(Date.now() / 1000)),
  };
  const body = new FormData();
  body.append("file", file, `${publicId}.jpg`);
  for (const [k, v] of Object.entries(params)) body.append(k, v);
  body.append("api_key", apiKey);
  body.append("signature", sign(params, apiSecret));

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: "POST",
    body,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.secure_url) {
    throw new Error(
      `Cloudinary upload failed (${res.status}): ${JSON.stringify(json).slice(0, 200)}`,
    );
  }
  return json.secure_url as string;
}

// Uploads in small batches so a 20-photo listing doesn't open 20 connections
// at once. Returns URLs in the seller's order; throws if any photo fails.
export async function uploadListingPhotos(files: File[], folder: string): Promise<string[]> {
  const urls: string[] = [];
  const BATCH = 4;
  for (let i = 0; i < files.length; i += BATCH) {
    const batch = files.slice(i, i + BATCH);
    const done = await Promise.all(batch.map((f, j) => uploadOne(f, folder, String(i + j + 1))));
    urls.push(...done);
  }
  return urls;
}
