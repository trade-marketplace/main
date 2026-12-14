import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./support/a11y";
import { VIEWPORTS } from "./support/viewports";

const base = process.env.POSTED_PREVIEW_E2E_URL ?? "http://127.0.0.1:3101";
const url = (state: string) => base + "/dev/components/board-map?state=ping-" + state;
for (const viewport of VIEWPORTS) test(`map pings at ${viewport.width}px`, async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize(viewport);
  const alert = page.getByRole("region", { name: "Nearby job alert" });
  for (const state of ["ready", "bounty", "loading", "empty", "error", "offline", "queued"]) {
    await page.goto(url(state));
    await expect(page.getByRole("heading", { name: "Jobs near you" })).toBeVisible();
    if (state === "empty") await expect(alert).toHaveCount(0);
    else {
      await expect(alert).toBeVisible();
      if (state === "loading") await expect(alert.getByRole("status")).toBeVisible();
      else if (state === "error") await expect(alert.getByRole("button", { name: "Try again" })).toBeVisible();
      else if (state === "offline") await expect(alert).toContainText("offline");
      else {
        await expect(alert).toContainText(state === "bounty" ? "$30.00" : "$256.00");
        await expect(alert).toContainText("km");
        await expect(alert).toContainText("left");
        await expect(alert).not.toContainText("$999.99");
      }
    }
    await expectNoA11yViolations(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (state === "bounty" && [390, 1440].includes(viewport.width)) {
      await alert.scrollIntoViewIfNeeded();
      await page.screenshot({ path: test.info().outputPath(`ping-${viewport.width}.png`) });
    }
  }
});

test("one alert at a time, Skip leaves the job on the board, See bounty and Back", async ({ page }) => {
  await page.goto(url("queued"));
  const alert = page.getByRole("region", { name: "Nearby job alert" });
  await expect(alert).toContainText("Sub wiring");
  const listed = page.getByRole("list", { name: "Jobs in view" });
  await expect(listed).toContainText("Sub wiring");
  await alert.getByRole("button", { name: "Skip" }).press("Enter");
  await expect(alert).toContainText("New bounty");
  await expect(listed).toContainText("Sub wiring");
  await alert.getByRole("link", { name: "See bounty" }).press("Enter");
  await expect(page.getByRole("heading", { name: "Move a couch + boxes" })).toBeVisible();
  await page.getByRole("link", { name: "Back to jobs" }).press("Enter");
  await expect(page.getByRole("heading", { name: "Jobs near you" })).toBeVisible();
  await page.goto(url("error"));
  await alert.getByRole("button", { name: "Try again" }).press("Enter");
  await expect(alert.getByRole("link", { name: "See job" })).toBeVisible();
  await alert.getByRole("button", { name: "Skip" }).press("Enter");
  await expect(alert).toHaveCount(0);
  await expect(page.locator("#board-cards")).toBeFocused();
});

test("phone map respects the availability switch and returns from a bounty", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + "/dev/components/phone-map?state=ping-bounty");
  const alert = page.getByRole("region", { name: "Nearby job alert" });
  await expect(alert).toContainText("Just now");
  await expectNoA11yViolations(page);
  await page.screenshot({ path: test.info().outputPath("phone-390.png"), animations: "disabled" });
  const toggle = page.getByRole("switch");
  await toggle.press("Space");
  await expect(alert).toBeHidden();
  await expect(toggle).toBeEnabled();
  await toggle.press("Space");
  await expect(alert).toBeVisible();
  await alert.getByRole("link", { name: "See bounty" }).press("Enter");
  await expect(page.getByRole("heading", { name: "Move a couch + boxes" })).toBeVisible();
  await page.getByRole("link", { name: "Back to jobs" }).press("Enter");
  await expect(page.getByRole("region", { name: "Nearby jobs map" })).toBeVisible();
});
