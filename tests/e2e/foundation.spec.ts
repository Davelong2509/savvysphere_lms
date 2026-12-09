import { expect, test } from "@playwright/test";

test("the Academy entry opens the responsive student workspace", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.ok()).toBe(true);
  await expect(page).toHaveURL(/\/student$/);
  await expect(page).toHaveTitle("SavvySphere Academy | Learning Platform");
  await expect(page.getByRole("heading", { name: "Welcome back, Amara." })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  const mobileNav = page.getByRole("button", { name: "Toggle navigation" });
  if (await mobileNav.isVisible()) {
    await mobileNav.focus();
    await mobileNav.press("Enter");
    await expect(page.getByRole("button", { name: "Close navigation" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(mobileNav).toBeFocused();
  }
  expect(await page.locator("body").evaluate((body) => body.scrollWidth <= window.innerWidth)).toBe(true);
});

test("liveness and baseline response headers are served by the application", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(response.headers()).toMatchObject({
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
    "x-robots-tag": "noindex, nofollow",
  });
  expect(await response.json()).toEqual({ status: "ok" });
});
