import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./support/a11y";
import { VIEWPORTS } from "./support/viewports";

for (const viewport of VIEWPORTS) {
  test(`About and contact at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    expect((await page.goto("/about"))?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Built by brothers who got sick of ringing around.");
    await expect(page.getByRole("form", { name: "Contact" })).toBeVisible();
    await page.evaluate(async () => { await document.fonts.ready; });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await expectNoA11yViolations(page);
    if ([390, 1440].includes(viewport.width)) {
      await page.screenshot({ path: test.info().outputPath(`about-${viewport.width}.png`), fullPage: true });
    }
  });
}

test("keyboard journey from the footer to press enquiries and back", async ({ page }) => {
  await page.goto("/contact");
  await page.getByRole("contentinfo").getByRole("link", { name: "About us" }).press("Enter");
  await expect(page).toHaveURL("/about");
  const topic = page.getByLabel("What’s it about?");
  await topic.focus();
  await topic.press("End");
  await expect(topic).toHaveValue("other");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Your email")).toBeFocused();
  await page.getByRole("button", { name: "Send message" }).press("Enter");
  await expect(page.getByText("Enter your email.")).toBeVisible();
  await expect(page.getByLabel("Your email")).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL("/contact");
  await expect(page.getByRole("heading", { name: "Get in touch", level: 1 })).toBeVisible();
});
