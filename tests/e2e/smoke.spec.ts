import { expect, test, type Page } from "@playwright/test";

test("home page loads and links to the main sections", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/");
  await expect(page).toHaveTitle(/SoulCars/i);
  for (const path of ["/cars", "/parts", "/sell"]) {
    await expect(page.locator(`a[href="${path}"]`).first()).toBeAttached();
  }
  expect(errors).toEqual([]);
});

test("unknown pages show the not-found page", async ({ page }) => {
  const res = await page.goto("/cars/this-car-does-not-exist");
  expect(res?.status()).toBe(404);
});

async function acceptTerms(page: Page) {
  const dialog = page.getByRole("dialog", { name: "Platform Terms & Conditions" });
  await dialog.locator(".overflow-y-auto").evaluate((el) => {
    el.scrollTop = el.scrollHeight;
    el.dispatchEvent(new Event("scroll"));
  });
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Agree & Continue" }).click();
  await expect(dialog).toBeHidden();
}

test.describe("sell a car form", () => {
  test("terms must be read and accepted before continuing", async ({ page }) => {
    await page.goto("/sell");
    const dialog = page.getByRole("dialog", { name: "Platform Terms & Conditions" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("checkbox")).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "Agree & Continue" })).toBeDisabled();
    await acceptTerms(page);
  });

  test("will not continue until the required car details are filled in", async ({ page }) => {
    await page.goto("/sell");
    await acceptTerms(page);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    // Browser validation keeps the visitor on step 1.
    const make = page.getByPlaceholder("Porsche");
    await expect(make).toBeVisible();
    expect(await make.evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(false);
  });

  test("moves to the photos step once the car details are valid", async ({ page }) => {
    await page.goto("/sell");
    await acceptTerms(page);
    await page.getByPlaceholder("Porsche").fill("Mercedes-Benz");
    await page.getByPlaceholder("911 T").fill("280SE");
    await page.getByPlaceholder("1973").fill("1972");
    await page.getByPlaceholder("78400").fill("64000");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByPlaceholder("Porsche")).toBeHidden();
    await expect(page.getByRole("button", { name: "← Back" })).toBeEnabled();
  });
});
