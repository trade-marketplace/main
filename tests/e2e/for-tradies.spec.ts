import { expect, type Page, test } from "@playwright/test";

import { expectNoA11yViolations } from "./support/a11y";
import { VIEWPORTS } from "./support/viewports";

test.use({ reducedMotion: "reduce" });

// The streamed loading page has its own hero and menu. Only the finished page has
// the rates result, and SiteHeader sets data-solid once its handlers are ready.
async function expectTradiesHero(page: Page) {
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Rates unavailable", exact: true })).toBeVisible();
  await expect(page.getByRole("banner")).toHaveAttribute("data-solid", /^(true|false)$/);
  const hero = main.locator("[data-site-hero]:visible");
  await expect(hero).toHaveCount(1);
  return hero;
}

for (const viewport of VIEWPORTS) {
  test.describe(`For tradies at ${viewport.width}px`, () => {
    test.use({ viewport });
    test("uses trade colours, truthful missing rates, and accessible responsive content", async ({ page }) => {
      await page.goto("/for-tradies");
      await expectTradiesHero(page);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("You do the work. We find the jobs.");
      expect(await page.locator("body").innerText()).not.toContain("$");
      expect(await page.getByRole("main").evaluate((el) => getComputedStyle(el).getPropertyValue("--trade-signature").trim())).toBe("#eca154");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      await page.getByText("Any job?", { exact: true }).click();
      await expect(page.getByText("Yes. Other work needs photo ID.", { exact: false })).toBeVisible();
      await expectNoA11yViolations(page);
    });

    test("clicks through signup and returns, with the mobile menu dismissed", async ({ page }) => {
      await page.goto("/for-tradies");
      const hero = await expectTradiesHero(page);
      const toggle = page.getByRole("button", { name: "Menu", exact: true });
      const menu = page.getByRole("navigation", { name: "Menu", exact: true });
      if (viewport.width < 1024) {
        await expect(page.getByRole("banner")).toHaveAttribute("data-solid", "false");
        await toggle.click();
        await expect(toggle).toHaveAttribute("aria-expanded", "true");
        await expect(menu).toBeVisible();
        await menu.getByRole("link", { name: "For tradies" }).click();
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await expect(menu).toBeHidden();
      }
      await hero.getByRole("link", { name: "Start earning", exact: true }).click();
      await expect(page).toHaveURL(/\/signup\/tradie$/);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.getByLabel("Full name", { exact: false }).fill("Example Worker");
      await page.getByLabel("Email", { exact: false }).fill("worker@example.test");
      await page.getByLabel("Mobile", { exact: false }).fill("027 555 0192");
      await page.getByLabel("Password", { exact: true }).fill("korimako-gumboot-41");
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await page.getByRole("checkbox", { name: "Other / general labour", exact: false }).check();
      await expect(page.locator('input[name^="licence_"]')).toHaveCount(0);
      await page.getByRole("button", { name: "Back to your details", exact: true }).click();
      await expect(page.getByLabel("Full name", { exact: false })).toHaveValue("Example Worker");
      await page.goBack();
      await expect(page).toHaveURL(/\/for-tradies$/);
      await expectTradiesHero(page);
      if (viewport.width < 1024) {
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await toggle.press("Enter");
        await expect(menu).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(menu).toBeHidden();
        await expect(toggle).toBeFocused();
      }
      await hero.getByRole("link", { name: "How it works", exact: true }).click();
      await expect(page).toHaveURL(/#how-it-works$/);
      await expect(page.getByRole("heading", { name: "How it works", exact: true })).toBeInViewport();
    });
  });
}

for (const viewport of VIEWPORTS) {
  test(`hero buttons match, headline fits and the hero clears its buttons at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/for-tradies");
    const hero = await expectTradiesHero(page);
    await page.evaluate(() => document.fonts.ready);
    const join = hero.getByRole("link", { name: "Start earning", exact: true });
    const how = hero.getByRole("link", { name: "How it works", exact: true });
    const look = (el: HTMLElement) => { const s = getComputedStyle(el); return { height: el.getBoundingClientRect().height, size: s.fontSize, family: s.fontFamily, weight: s.fontWeight }; };
    expect(await how.evaluate(look)).toEqual(await join.evaluate(look));
    const heroBox = (await hero.boundingBox())!, howBox = (await how.boundingBox())!;
    expect(heroBox.y + heroBox.height - (howBox.y + howBox.height)).toBeGreaterThanOrEqual(32);
    const h1 = hero.getByRole("heading", { level: 1 });
    const lines = await h1.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
    expect(lines).toBeLessThanOrEqual(viewport.width < 600 ? 3 : 2);
    expect(parseFloat(await h1.evaluate((el) => getComputedStyle(el).fontSize))).toBeLessThanOrEqual(64);
  });
}

test("keyboard skip, FAQ and signup remain usable with visible focus", async ({ page }) => {
  await page.goto("/for-tradies");
  const hero = await expectTradiesHero(page);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.keyboard.press("Tab");
  const signup = hero.getByRole("link", { name: "Start earning", exact: true });
  await expect(signup).toBeFocused();
  expect(await signup.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("solid");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/signup\/tradie$/);
});

test("M06 fills the nav on scroll and M07 respects reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/for-tradies");
  const hero = await expectTradiesHero(page);
  await expect(page.locator("header.tm-navfill")).toHaveAttribute("data-solid", "false");
  await expect(hero.locator("h1 > span").first()).toHaveClass(/tm-anim-reveal/);
  await page.evaluate(() => window.scrollTo(0, 250));
  await expect(page.locator("header.tm-navfill")).toHaveAttribute("data-solid", "true");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await hero.locator("h1 > span").first().evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
});

for (const viewport of VIEWPORTS) {
  for (const state of ["ready", "empty", "error", "loading"] as const) {
    test(`preview ${state} fits ${viewport.width}px and passes axe`, async ({ page }) => {
      test.skip(!process.env.E2E_FOR_TRADIES_PREVIEW, "Run against the isolated screenshot build, with guarded dev pages enabled.");
      await page.setViewportSize(viewport);
      await page.goto(`/dev/components/for-tradies?state=${state}`);
      // The earnings example shows at every width: beside the words on a computer, compact under them on a phone.
      if (state === "ready") { await expect(page.getByRole("heading", { name: "Sub wiring" })).toBeVisible(); await expect(page.getByText("It’s yours.", { exact: true })).toBeVisible(); }
      else if (state === "loading") {
        await expect(page.locator('[aria-busy="true"]')).toBeVisible();
        await expect(page.locator(".tm-skel")).toHaveCSS("opacity", "1");
      }
      else await expect(page.getByRole("heading", { name: "Rates unavailable" })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      await expectNoA11yViolations(page);
      await page.getByText("Any job?", { exact: true }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByText("Yes. Other work needs photo ID.", { exact: false })).toBeVisible();
      await expectNoA11yViolations(page);
    });
  }
}
