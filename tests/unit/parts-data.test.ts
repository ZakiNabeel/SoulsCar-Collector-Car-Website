import { describe, expect, it } from "vitest";
import { filterParts, parsePartsRows } from "@/lib/parts-data";

const rows = [
  ["", "Chrome Bumper", "W123", "Restored", "PKR 85,000", "", '"Bumper"', "Front bumper", "Lahore"],
  ["", "Chrome Bumper", "W124", "used", "45,000"],
  ["mirror", "Side Mirror", "Civic", "NEW", "Sold"],
  ["", "", "row without a name is skipped"],
];

describe("parsePartsRows", () => {
  const parts = parsePartsRows(rows);

  it("skips rows without a name", () => {
    expect(parts).toHaveLength(3);
  });

  it("gives duplicate names unique slugs instead of dropping a listing", () => {
    expect(parts.map((p) => p.slug)).toEqual(["chrome-bumper", "chrome-bumper-2", "mirror"]);
  });

  it("normalises condition and strips quotes from the image folder", () => {
    expect(parts[0]).toMatchObject({ condition: "Restored", imagesFolder: "Bumper" });
    expect(parts[1].condition).toBe("Used");
    expect(parts[2].condition).toBe("New");
  });

  it("falls back to 'Price on request' when the price cell is empty", () => {
    const [part] = parsePartsRows([["", "Grille"]]);
    expect(part.priceDisplay).toBe("Price on request");
    expect(part.price.label).toBe("Price on request");
  });
});

describe("filterParts", () => {
  const parts = parsePartsRows(rows);
  const all = { query: "", condition: "All", price: "All" };

  it("searches name, fitment, description and location", () => {
    expect(filterParts(parts, { ...all, query: "lahore" }).map((p) => p.slug)).toEqual([
      "chrome-bumper",
    ]);
  });

  it("buckets prices and excludes labelled prices from price filters", () => {
    expect(filterParts(parts, { ...all, price: "Under 50k" }).map((p) => p.slug)).toEqual([
      "chrome-bumper-2",
    ]);
    expect(filterParts(parts, { ...all, price: "50k–100k" }).map((p) => p.slug)).toEqual([
      "chrome-bumper",
    ]);
  });
});
