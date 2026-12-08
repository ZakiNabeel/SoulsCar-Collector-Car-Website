import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Automated WCAG 2 A/AA checks. These catch roughly a third of accessibility
// problems; keyboard and screen-reader checks by hand are still needed.
for (const path of ["/", "/cars", "/parts", "/sell", "/about"]) {
  test(`${path} has no automatically detectable WCAG A/AA violations`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}

test("keyboard users can scroll the terms and unlock the checkbox", async ({ page }) => {
  await page.goto("/sell");
  const terms = page.getByRole("region", { name: "Terms text" });
  await terms.focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("checkbox")).toBeEnabled();
});
