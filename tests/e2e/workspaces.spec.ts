import { expect, test } from "@playwright/test";

test("a learner can open a lesson, download a worksheet and preview a submission", async ({ page }) => {
  await page.goto("/student");
  await page.getByRole("link", { name: "Resume lesson" }).click();
  await expect(page.getByRole("heading", { name: "Data ownership and stewardship", level: 1 })).toBeVisible();
  const video = page.locator("video");
  await expect(video).toHaveAttribute("controls", "");
  await expect(video.locator("track")).toHaveAttribute("kind", "captions");
  await expect.poll(() => video.evaluate((element) => (element as HTMLVideoElement).readyState)).toBeGreaterThan(0);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download Data ownership worksheet" }).click();
  expect((await download).suggestedFilename()).toBe("data-ownership-worksheet.pdf");
  const file = page.getByLabel("Choose a submission file");
  await file.setInputFiles({ name: "unsupported.txt", mimeType: "text/plain", buffer: Buffer.from("sample") });
  await expect(page.locator("main").getByRole("alert")).toContainText("Choose a non-empty PDF or Word document");
  await file.setInputFiles("public/academy/data-ownership-worksheet.pdf");
  await page.getByRole("button", { name: "Review submission" }).click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Preview submitted");
  const mobileOutline = page.locator(".mobile-outline summary");
  if (await mobileOutline.isVisible()) await mobileOutline.click();
  await page.getByRole("link", { name: /Defining data quality rules/ }).click();
  await expect(page.getByRole("heading", { name: "This lesson is locked" })).toBeVisible();
  await expect(page.locator("video")).toHaveCount(0);
});

test("search, schedule, notification and account controls respond to input", async ({ page }) => {
  await page.goto("/student");
  await page.getByRole("button", { name: "Search workspace" }).click();
  await page.getByRole("textbox", { name: "Search pages and lessons" }).fill("account");
  await page.getByRole("link", { name: "Account settings" }).click();
  await page.getByLabel("Display name").fill("Alex Preview");
  await page.getByLabel("Time zone").selectOption("Africa/Lagos");
  await page.getByRole("button", { name: "Apply preview preferences" }).click();
  await expect(page.getByRole("status")).toContainText("Preferences updated");
  await page.getByRole("button", { name: "Search workspace" }).click();
  await page.getByRole("textbox", { name: "Search pages and lessons" }).fill("overview");
  await page.getByRole("dialog").getByRole("link", { name: "Overview" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back, Alex." })).toBeVisible();
  await page.getByRole("button", { name: "Open notifications" }).click();
  await expect(page.getByRole("dialog")).toContainText("Ownership worksheet");
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "View full schedule" }).click();
  await page.getByRole("button", { name: "10 December 2026, scheduled activity" }).click();
  await page.getByRole("button", { name: /Data governance clinic/ }).click();
  await expect(page.getByRole("dialog")).toContainText("19:00");
  await expect(page.getByRole("dialog").getByRole("link", { name: "Add to calendar" })).toHaveAttribute("href", "/academy/governance-clinic.ics");
  await expect(page.getByRole("dialog").getByRole("link", { name: "Join class" })).toHaveCount(0);
});

test("instructor filtering and sample admin approval are usable", async ({ page }) => {
  await page.goto("/instructor");
  await expect(page.getByRole("heading", { name: "Instructor workspace" })).toBeVisible();
  await page.getByLabel("Cohort", { exact: true }).selectOption("November 2026");
  await expect(page.getByRole("cell", { name: "Nadia Khan", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Amara Okafor", exact: true })).toHaveCount(0);
  await page.goto("/admin");
  await page.getByLabel("Find an order").fill("DEMO-1042");
  await expect(page.getByRole("cell", { name: "Awaiting approval" })).toBeVisible();
  await page.getByRole("button", { name: "Review approval" }).click();
  await page.getByRole("button", { name: "Approve sample" }).click();
  await expect(page.getByRole("status")).toContainText("Sample access was approved");
  await expect(page.getByRole("cell", { name: "Paid" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Active" })).toBeVisible();
});

test("authentication and checkout carry clear preview boundaries", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill("sample@example.com");
  await page.getByRole("button", { name: "Preview sign-in request" }).click();
  await expect(page.getByRole("status")).toContainText("Email format verified");
  await page.goto("/checkout");
  await expect(page.getByText("£249.00")).toBeVisible();
  await page.getByRole("link", { name: "Preview payment confirmation" }).click();
  await expect(page.getByRole("heading", { name: "Payment confirmation" })).toBeVisible();
  await expect(page.getByText("Awaiting approval")).toBeVisible();
  await expect(page.getByText("Sample payment received")).toBeVisible();
});

test("all workspace and entry layouts fit without page overflow", async ({ page }) => {
  for (const route of ["/student/courses", "/student/calendar", "/student/resources", "/learn/business-glossary", "/instructor", "/admin", "/sign-in", "/checkout", "/payment-confirmation", "/settings"]) {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.locator("body").evaluate((body) => body.scrollWidth), route).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
  }
});

test("learning navigation, programme focus and library filters are functional", async ({ page }) => {
  await page.goto("/student/courses?enrolment=preview");
  await expect(page.getByRole("heading", { name: "Programme overview", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Resume lesson" }).click();
  const focus=page.getByRole("button",{name:"Focus mode"});
  await focus.click();
  await expect(page.getByRole("button",{name:"Show curriculum"})).toHaveAttribute("aria-pressed","true");
  await expect(page.locator(".desktop-outline")).not.toBeVisible();
  await expect(page.locator(".mobile-outline")).not.toBeVisible();
  await page.getByRole("button",{name:"Show curriculum"}).click();
  await page.getByRole("link",{name:"My learning",exact:true}).click();
  await page.goto("/student/resources");
  await page.getByLabel("File type").selectOption("csv");
  await page.getByRole("button",{name:"Search library"}).click();
  await expect(page.getByRole("heading",{name:"Business glossary starter"})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Data ownership worksheet"})).toHaveCount(0);
  await page.goto("/student/live");
  await expect(page.getByRole("heading",{level:1,name:"Live classes"})).toBeVisible();
  await page.goto("/student?view=assignments");
  await expect(page.getByRole("link",{name:"Open assignment"})).toBeVisible();
});

test("command search supports keyboard navigation and returns focus on escape", async ({ page }) => {
  await page.goto("/student");
  const trigger=page.getByRole("button",{name:"Search workspace"});
  await trigger.focus();
  await page.keyboard.press("Control+k");
  const input=page.getByRole("textbox",{name:"Search pages and lessons"});
  await expect(input).toBeFocused();
  await input.fill("calendar");
  await input.press("ArrowDown");
  await expect(page.getByRole("dialog").getByRole("link",{name:"Calendar"})).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading",{level:1,name:"Schedule"})).toBeVisible();
  await trigger.click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

test("reduced motion and mobile navigation preserve usable controls", async ({page}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/student");
  const animation = await page.locator(".workspace-main").evaluate(element=>getComputedStyle(element).animationDuration);
  expect(parseFloat(animation)).toBeLessThan(.01);
  const toggle = page.getByRole("button",{name:"Toggle navigation"});
  if (await toggle.isVisible()){
    await toggle.click();
    await page.getByRole("link",{name:"Payment history",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Payment history",level:1})).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded","false");
  }
});
