import { expect, test } from "@playwright/test";

const knownLesson = "00000000-0000-4600-8000-000000000041";

test("live routes redirect anonymous requests without sending fixture content", async ({ request }) => {
  for (const path of ["/student", "/student/courses", "/student/resources", "/student/calendar",
    "/settings", "/settings/privacy", "/notifications", "/admin/privacy", "/instructor", "/admin", "/curriculum", `/learn/${knownLesson}`, "/learn/data-ownership"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(response.headers().location).toBe("/sign-in");
    expect(await response.text()).not.toContain("Data ownership and stewardship");
  }
});

test("public checkout stays available without exposing private data", async ({ request }) => {
  const checkout = await request.get("/checkout", { maxRedirects: 0 });
  expect(checkout.status()).toBe(200);
  const checkoutHtml = await checkout.text();
  expect(checkoutHtml).toContain("What happens next");
  expect(checkoutHtml).toContain("Card details are entered on Stripe Checkout");
  expect(checkoutHtml).toContain("Learning paths will appear here when the Academy catalogue is connected");
  const order = await request.get("/payment-confirmation?reference=00000000-0000-4600-8000-000000000099", { maxRedirects: 0 });
  expect(order.status()).toBe(307);
  expect(order.headers().location).toContain("/sign-in?next=");
});

test("protected APIs reject anonymous and fabricated cookies", async ({ request }) => {
  for (const path of [`/api/lessons/${knownLesson}`, `/api/resources/${knownLesson}`]) {
    const response = await request.get(path, {
      headers: { Cookie: "sb-lms-auth-token=%7B%22role%22%3A%22super_admin%22%7D" },
    });
    expect(response.status()).toBe(401);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(await response.json()).toEqual({ error: "Access denied" });
  }
});

test("direct asset URLs do not expose demo course materials in live mode", async ({ request }) => {
  for (const path of ["/academy/lesson-preview.mp4", "/academy/data-ownership-worksheet.pdf", "/academy/governance-clinic.ics"]) {
    expect((await request.get(path)).status()).toBe(404);
  }
  expect((await request.get("/academy/academy-mark.webp")).ok()).toBe(true);
  expect((await request.get("/academy/learning-orbit.webp")).ok()).toBe(true);
});

test("sign-in and invitations fail closed if provider configuration is absent", async ({ page, request }) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("status")).toContainText("Authentication is awaiting Academy configuration.");
  await page.goto("/onboarding?token=invalid");
  await expect(page.locator("main").getByRole("alert")).toContainText("This invitation is unavailable");
  const response = await request.get("/onboarding?token=invalid");
  expect(response.headers()["referrer-policy"]).toBe("no-referrer");
});


test("curriculum media endpoints reject anonymous range requests", async ({ request }) => {
  const response = await request.get(`/api/curriculum-assets/media/${knownLesson}`, { headers: { Range: "bytes=0-50" } });
  expect(response.status()).toBe(401);
  expect(await response.body()).toHaveLength(0);
  expect(response.headers()["cache-control"]).toContain("no-store");
});

test("dashboard reports, coursework downloads and certificates reject anonymous access", async ({ request }) => {
  for (const path of ["/api/reports/revenue", `/api/submission-files/${knownLesson}`]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(401);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(await response.body()).toHaveLength(0);
  }
  for (const path of [`/student/certificates/${knownLesson}`, `/admin/review?cohort=${knownLesson}`]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(response.headers().location).toBe("/sign-in");
  }
});

test("Stripe checkout, staff reporting and webhook fail closed without sandbox configuration", async ({ request }) => {
  const webhook = await request.post("/api/payments/stripe-webhook", { data: { livemode: true } });
  expect(webhook.status()).toBe(503);
  const queue = await request.post("/api/payments/email-queue");
  expect(queue.status()).toBe(410);
  const report = await request.get("/api/reports/checkout");
  expect(report.status()).toBe(401);
  expect(report.headers()["cache-control"]).toContain("no-store");
  const admin = await request.get("/admin/payments", { maxRedirects: 0 });
  expect(admin.status()).toBe(307);
  expect(admin.headers().location).toBe("/sign-in");
});


test("release diagnostics, exports and live classrooms are private", async ({ request }) => {
  const probes = [
    ["/api/internal/readiness", 404],
    ["/api/account/export", 401],
    [`/api/zoom/join/${knownLesson}`, 401],
  ] as const;
  for (const [path, code] of probes) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(code);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(response.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  }
});
