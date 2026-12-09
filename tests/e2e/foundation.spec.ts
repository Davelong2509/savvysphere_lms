import { expect, test } from "@playwright/test";

test("the learning platform provides a keyboard-accessible path to the academy", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.ok()).toBe(true);
  await expect(page).toHaveTitle("SavvySphere Academy | Learning Platform");
  await expect(page.getByRole("heading", { name: "Learning platform", level: 1 })).toBeVisible();

  const academyLink = page.getByRole("link", { name: "Visit SavvySphere Academy" });
  await expect(academyLink).toHaveAttribute("href", "https://savvysphere-academy.statelyberet16.chatgpt.site/");
  await page.keyboard.press("Tab");
  await expect(academyLink).toBeFocused();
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
