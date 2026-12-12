// Shared shapes for the automatic-listings flow (Sell a Car form → Pending tab
// → owner approval → live Cars tab). Column order matches the Cars tab A–T.
export const CAR_FIELDS = [
  "slug",
  "name",
  "year",
  "make",
  "model",
  "spec",
  "price",
  "image",
  "mileage",
  "engine",
  "transmission",
  "color",
  "condition",
  "location",
  "description",
  "seller",
  "images_folder",
  "featured",
  "pinned",
  "category",
] as const;

export type CarField = (typeof CAR_FIELDS)[number];
export type CarRow = Record<CarField, string>;

export type PendingListing = {
  id: string;
  submittedAt: string;
  sellerName: string;
  sellerPhone: string;
  sellerEmail: string;
  notes: string;
  car: CarRow;
};

export type LiveCar = {
  slug: string;
  name: string;
  year: string;
  price: string;
  image: string;
};

export function emptyCarRow(): CarRow {
  return Object.fromEntries(CAR_FIELDS.map((f) => [f, ""])) as CarRow;
}

// Keeps only known fields, as trimmed strings, so nothing unexpected from a
// request body is written to the sheet.
export function sanitizeCarRow(input: unknown): CarRow {
  const row = emptyCarRow();
  if (input && typeof input === "object") {
    for (const f of CAR_FIELDS) {
      const v = (input as Record<string, unknown>)[f];
      if (typeof v === "string" || typeof v === "number") row[f] = String(v).trim().slice(0, 4000);
    }
  }
  // Booleans are stored as TRUE / blank like the rest of the sheet.
  row.featured = isTrue(row.featured) ? "TRUE" : "";
  row.pinned = isTrue(row.pinned) ? "TRUE" : "";
  row.category = row.category === "Daily Driver" ? "Daily Driver" : "";
  row.seller = row.seller === "Verified" ? "Verified" : "Private";
  return row;
}

function isTrue(v: string) {
  return ["true", "yes", "y", "1", "on"].includes(v.trim().toLowerCase());
}
