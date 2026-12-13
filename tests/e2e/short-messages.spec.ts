import { expect, test } from "@playwright/test";

import { expectNoA11yViolations } from "./support/a11y";
import { VIEWPORTS } from "./support/viewports";

const path = "/dev/components/short-messages";
const dev = process.env.POSTED_PREVIEW_E2E_URL || "http://127.0.0.1:3101";

test("short message previews are hidden in production", async ({ page }) => {
  expect((await page.goto(path))?.status()).toBe(404);
});

test.describe("G06 short messages", () => {

  for (const viewport of VIEWPORTS) test(`${viewport.width}px: push and text messages fit and pass axe`, async ({ page }) => {
    await page.setViewportSize(viewport);
    for (const channel of ["Push", "SMS"]) {
      await page.goto(new URL(channel === "SMS" ? path + "?channel=sms" : path, dev).href);
      await expect(page.getByRole("link", { name: channel })).toHaveAttribute("aria-current", "page");
      await expect(page.getByRole("listitem")).toHaveCount(19);
      await expect(page.getByRole("listitem").filter({ hasText: channel === "SMS" ? "TradeMkt" : "Trade Marketplace" })).toHaveCount(19);
      await expect(page.getByRole("region", { name: "Customers" })).toContainText("Your price is ready.");
      await expect(page.getByRole("region", { name: "Tradies" })).toContainText("New job near you.");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      await expectNoA11yViolations(page);
    }
  });

  test("keyboard navigation, Back and click switch channels", async ({ page }) => {
    await page.goto(new URL(path, dev).href);
    const sms = page.getByRole("link", { name: "SMS" });
    const push = page.getByRole("link", { name: "Push" });
    await page.keyboard.press("Tab");
    await expect(push).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(sms).toBeFocused();
    await expect(sms).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Enter");
    await expect(sms).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("region", { name: "Tradies" })).toContainText("https://trademarketplace.nz/jobs");
    await page.goBack();
    await expect(push).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("main")).not.toContainText("https://");
    await sms.click();
    await expect(sms).toHaveAttribute("aria-current", "page");
    await push.click();
    await expect(push).toHaveAttribute("aria-current", "page");
  });
});
