import { describe, expect, it } from "vitest";
import { waMeLink } from "@/lib/whatsapp";

const number = (link?: string) => link?.match(/wa\.me\/(\d+)/)?.[1];

describe("waMeLink", () => {
  it.each([
    ["0316-5322764", "923165322764"],
    ["+92 316 5322764", "923165322764"],
    ["92 316 5322764", "923165322764"],
    // Regression: international prefix and numbers typed without the leading 0.
    ["0092 316 5322764", "923165322764"],
    ["316 5322764", "923165322764"],
  ])("normalises %s to %s", (input, expected) => {
    expect(number(waMeLink(input, "hi"))).toBe(expected);
  });

  it("URL-encodes the draft message", () => {
    expect(waMeLink("03165322764", "Hi Ali & co?")).toContain("text=Hi%20Ali%20%26%20co%3F");
  });

  it("returns undefined for input that cannot be a phone number", () => {
    expect(waMeLink("", "hi")).toBeUndefined();
    expect(waMeLink("call me", "hi")).toBeUndefined();
    expect(waMeLink("12345", "hi")).toBeUndefined();
  });
});
