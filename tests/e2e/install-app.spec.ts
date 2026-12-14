import { expect, test, type Page } from "@playwright/test";
import { expectNoA11yViolations } from "./support/a11y";
import { VIEWPORTS } from "./support/viewports";

const base = process.env.POSTED_PREVIEW_E2E_URL ?? "http://127.0.0.1:3101";
const home = base + "/dev/components/customer-home";
const card = (page: Page) => page.getByRole("region", { name: "Add Trade Marketplace to your home screen" });

async function offerInstall(page: Page) {
  // Playwright has no OS installation UI. Dispatch the same cancellable event as Chromium.
  const prevented = await page.evaluate(() => {
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => {
        document.body.dataset.prompts = String(Number(document.body.dataset.prompts ?? 0) + 1);
        return { outcome: "dismissed" };
      },
    });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(true);
}

test("previews are private and the browser theme follows the splash manifest", async ({ page, request }) => {
  expect((await request.get("/dev/components/install-app")).status()).toBe(404);
  await page.goto("/");
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", manifest.theme_color);
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", manifest.short_name);
});

for (const viewport of VIEWPORTS) test(`the install card fits at ${viewport.width}px`, async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize(viewport);
  for (const state of ["ready", "trade", "apple", "error"]) {
    await page.goto(`${base}/dev/components/install-app?state=${state}`);
    await expect(card(page)).toBeVisible();
    await expectNoA11yViolations(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (viewport.width === 390 || viewport.width === 1440) {
      await page.screenshot({ path: test.info().outputPath(`${state}-${viewport.width}.png`) });
    }
    if (state === "apple") {
      await page.keyboard.press("Tab");
      await expect(card(page).getByRole("link", { name: "Choose email alerts" })).toBeFocused();
      await page.keyboard.press("Tab");
      const add = card(page).getByRole("button", { name: "Add" });
      await expect(add).toBeFocused();
      await expect(add).toHaveCSS("outline-style", "solid");
      await page.keyboard.press("Enter");
      await expect(card(page).getByRole("status")).toHaveText("Tap Share, then Add to Home Screen and Add.");
      await expectNoA11yViolations(page);
      await card(page).getByRole("button", { name: "Got it" }).press("Enter");
      await expect(card(page)).toHaveCount(0);
    }
  }
});

test("only a returning customer gets the prompt, and only an explicit Add opens it once", async ({ page, context }) => {
  await page.goto(home);
  await offerInstall(page);
  await expect.poll(() => page.evaluate(() => Object.values(sessionStorage).some(value => value.includes("app-install:first-visit")))).toBe(true);
  await expect(card(page)).toHaveCount(0);
  await page.reload();
  await offerInstall(page);
  await expect(card(page)).toHaveCount(0);

  const returning = await context.newPage();
  await returning.goto(home);
  await offerInstall(returning);
  await expect(card(returning)).toBeVisible();
  await expect(returning.locator("body")).not.toHaveAttribute("data-prompts");
  await card(returning).getByRole("button", { name: "Add" }).press("Enter");
  await expect(returning.locator("body")).toHaveAttribute("data-prompts", "1");
  await expect(card(returning)).toHaveCount(0);
  await returning.reload();
  await offerInstall(returning);
  await expect(card(returning)).toHaveCount(0);
});

test("a tradie's first claim unlocks the card after the receipt, and installation hides it", async ({ page }) => {
  await page.goto(base + "/dev/components/worker-claim?state=ready");
  await offerInstall(page);
  await expect(card(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Claim job" }).press("Enter");
  await page.getByRole("button", { name: "Yes, it’s mine" }).press("Enter");
  const receipt = page.getByRole("dialog", { name: "It’s yours." });
  await expect(receipt).toBeVisible();
  await receipt.getByRole("button", { name: "Open job" }).press("Enter");
  await expect(page.getByRole("heading", { name: "Address", exact: true })).toBeFocused();
  await expect(card(page)).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(card(page)).toHaveCount(0);
});

test("iOS without web push offers email settings without changing permission", async ({ page, context }) => {
  await page.goto(home);
  await expect.poll(() => page.evaluate(() => Object.values(sessionStorage).some(value => value.includes("app-install:first-visit")))).toBe(true);
  const apple = await context.newPage();
  await apple.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { value: false });
    Object.defineProperty(window, "PushManager", { value: undefined });
  });
  await apple.goto(home);
  await card(apple).getByRole("link", { name: "Choose email alerts" }).press("Enter");
  await expect(apple).toHaveURL(/\/login\?next=%2Fprofile%2Fnotifications/i);
  await apple.goBack();
  await expect(apple).toHaveURL(home);
});
