import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./support/a11y";
import { waitForPageSettled } from "./support/page-settled";
import { VIEWPORTS } from "./support/viewports";

const dev = process.env.POSTED_PREVIEW_E2E_URL || "http://127.0.0.1:3101";
const path = "/dev/components/global-search";
const label = "Search your jobs and help";

test("search preview stays guarded", async ({ request }) => {
  expect((await request.get(path)).status()).toBe(404);
});

for (const viewport of VIEWPORTS) test(`search states at ${viewport.width}px`, async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize(viewport);
  for (const [state, text] of [["results", "Sub wiring"], ["no-results", "No results"], ["offline", "You’re offline."],
    ["loading", "Searching…"], ["error", "Couldn’t search."]]) {
    await page.goto(`${dev}${path}?viewer=tradie&state=${state}`);
    await expect(page.getByRole("search", { name: label })).toContainText(text);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await expectNoA11yViolations(page);
  }
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("option", { name: /Sub wiring/ })).toBeVisible();
});

for (const [viewer, width] of [["customer", 1440], ["tradie", 390]] as const) {
  test(`${viewer} can search by job number, open help, go back and dismiss search`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${dev}${path}?viewer=${viewer}`);
    await waitForPageSettled(page, "Global search (dev) | Trade Marketplace");
    const trigger = page.getByRole("button", { name: label });
    const field = page.getByRole("combobox", { name: label });
    await page.keyboard.press("/");
    await expect(field).toBeFocused();
    await field.press("/");
    await expect(field).toHaveValue("/");
    await field.fill("TM-1005");
    const job = page.getByRole("option", { name: /Sub wiring/ });
    await expect(job).toBeVisible();
    await field.press("ArrowDown");
    await expect(job).toHaveAttribute("aria-selected", "true");
    await field.press("Enter");
    await expect(page.getByRole("heading", { name: viewer === "tradie" ? "Sub wiring" : "Price ready", exact: true })).toBeVisible();
    await page.goBack();
    await trigger.click();
    await field.fill("Posting a job");
    await page.getByRole("option", { name: /Posting a job/ }).click();
    await expect(page).toHaveURL(/\/help\/posting-a-job$/);
    await expect(page.getByRole("heading", { name: "Posting a job", exact: true })).toBeVisible();
    await page.goBack();
    await trigger.click();
    await field.fill("wiring");
    await expect(job).toBeVisible();
    await field.press("Escape");
    await expect(trigger).toBeFocused();
    await trigger.click();
    await page.getByRole("main").click();
    await expect(field).toHaveCount(0);
  });
}
