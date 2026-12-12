import type { CarRow } from "./types";

export type SellerSubmission = {
  make: string;
  model: string;
  year: string;
  mileage: string;
  engine: string;
  transmission: string;
  condition: string;
  notes: string;
  price: string;
  city: string;
  name: string;
  phone: string;
  email: string;
};

export function toSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function trimNumber(n: number): string {
  return n.toFixed(2).replace(/\.?0+$/, "");
}

// Sellers type "4,85,00,000" or "4.85 crore"; the sheet uses "PKR 4.85 Cr"
// style, which lib/currency.ts already understands.
export function formatSheetPrice(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  if (/[a-z]/i.test(s)) return s.toUpperCase().startsWith("PKR") ? s : `PKR ${s}`;
  const n = Number(s.replace(/[^\d.]/g, ""));
  if (!n) return s;
  if (n >= 10_000_000) return `PKR ${trimNumber(n / 10_000_000)} Cr`;
  if (n >= 100_000) return `PKR ${trimNumber(n / 100_000)} Lac`;
  return `PKR ${n.toLocaleString("en-US")}`;
}

export function formatMileage(raw: string): string {
  const n = Number(raw.replace(/[^\d.]/g, ""));
  return n ? `${n.toLocaleString("en-US")} km` : raw.trim();
}

// Phone numbers compared as their last 10 digits, so "0300-1234567" and
// "+92 300 1234567" count as the same seller.
export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "").slice(-10);
}

// Turns a Sell a Car submission into a ready-made Cars row. The owner can
// still edit every field on the approval page before it goes live.
export function buildCarRow(
  s: SellerSubmission,
  opts: { slug: string; folder: string; cover: string },
): CarRow {
  const mileage = formatMileage(s.mileage);
  return {
    slug: opts.slug,
    name: [s.make, s.model]
      .map((v) => v.trim())
      .filter(Boolean)
      .join(" "),
    year: s.year.trim(),
    make: s.make.trim(),
    model: s.model.trim(),
    spec: [s.engine.trim(), s.transmission.trim(), mileage].filter(Boolean).join(" · "),
    price: formatSheetPrice(s.price),
    image: opts.cover,
    mileage,
    engine: s.engine.trim(),
    transmission: s.transmission.trim(),
    color: "",
    condition: s.condition.trim(),
    location: s.city.trim() ? `${s.city.trim()}, PK` : "",
    description: s.notes.trim(),
    seller: "Private",
    images_folder: opts.folder,
    featured: "",
    pinned: "",
    category: "",
  };
}

export function escapeHtml(value: string | undefined | null): string {
  return (value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function siteUrl(): string {
  return (process.env.SITE_URL?.trim() || "https://soulcars.pk").replace(/\/$/, "");
}
