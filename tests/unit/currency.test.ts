import { describe, expect, it } from "vitest";
import { convertPrice, formatPrice, parsePriceString } from "@/lib/currency";

describe("parsePriceString", () => {
  it.each([
    ["PKR 85,000", 85_000],
    ["9.8 Million", 9_800_000],
    ["PKR 4.85 Cr", 48_500_000],
    ["2 Crore", 20_000_000],
    ["9.5 Lac", 950_000],
    ["9.5 Lacs", 950_000],
    ["12 Lakh", 1_200_000],
    // Regression: these were read as a few rupees before the fix.
    ["9.5 Lakhs", 950_000],
    ["9.5Lac", 950_000],
    ["4.85Cr", 48_500_000],
  ])("reads %s as %d rupees", (input, expected) => {
    expect(parsePriceString(input)).toEqual({ amount: expected, currency: "PKR" });
  });

  it("keeps non-numeric statuses as a label", () => {
    expect(parsePriceString("Sold")).toEqual({ amount: 0, currency: "PKR", label: "Sold" });
    expect(parsePriceString("Not For Sale").label).toBe("Not For Sale");
  });

  it("treats an empty cell as having no label", () => {
    expect(parsePriceString("   ").label).toBeUndefined();
  });
});

describe("convertPrice / formatPrice", () => {
  it("leaves the price alone when the currency already matches", () => {
    const price = { amount: 500_000, currency: "PKR" as const };
    expect(convertPrice(price, "PKR")).toBe(price);
  });

  it("converts PKR to USD with the configured rate", () => {
    expect(convertPrice({ amount: 1_000_000, currency: "PKR" }, "USD").amount).toBeCloseTo(3600);
  });

  it("formats with the currency symbol and thousands separators", () => {
    expect(formatPrice({ amount: 9_800_000, currency: "PKR" })).toBe("₨ 9,800,000");
  });

  it("shows labels verbatim instead of converting them", () => {
    expect(formatPrice({ amount: 0, currency: "PKR", label: "Sold" }, "USD")).toBe("Sold");
  });
});
