import { expect, test } from "@playwright/test";

import { expectNoA11yViolations } from "./support/a11y";
import { VIEWPORTS } from "./support/viewports";

test.use({ reducedMotion: "reduce" });

for (const viewport of VIEWPORTS) {
  test(`${viewport.width}px: covered and waitlist pages fit, with accessible local content`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/electrical/invercargill");
    await expect(page).toHaveTitle(/Electricians in Invercargill, NZ/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Electricians in\s*Invercargill/);
    await expect(page.getByRole("button", { name: "Get a price", exact: true })).toBeInViewport();
    const local = page.getByRole("region", { name: "Where we work in Invercargill" });
    await expect(local).toContainText("Gladstone · Waikiwi · Windsor");
    await expect(local).toContainText("60 km");
    await expect(local).not.toContainText("Jobs done");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await expectNoA11yViolations(page);

    await page.goto("/electrical/dunedin?state=live");
    await expect(page).toHaveTitle(/Electricians in Dunedin, NZ/);
    await expect(page.getByText("Coming soon", { exact: true })).toBeVisible();
    await expect(page.getByRole("form", { name: "Electrical waitlist" })).toBeVisible();
    await expect(page.getByLabel("Suburb")).toHaveValue("Dunedin");
    await expect(page.getByRole("button", { name: "Get a price" })).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await expectNoA11yViolations(page);
  });
}

test("local search starts the selected trade in the right city and the breadcrumb returns to services", async ({ page }) => {
  await page.goto("/plumbing/gore");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://trademarketplace.nz/plumbing/gore");
  await expect(page.getByRole("button", { name: /Location: Gore/ })).toBeVisible();
  const input = page.getByRole("form", { name: "What needs doing?" }).getByRole("textbox");
  await expect.poll(async () => {
    await page.keyboard.press("/");
    return input.evaluate(el => el === document.activeElement);
  }).toBe(true);
  expect(await input.evaluate(el => getComputedStyle(el.parentElement!).outlineStyle)).toBe("solid");
  await input.fill("Leaky shower");
  await input.press("Enter");
  await expect(page).toHaveURL(/\/jobs\/new$/);
  await expect(page.getByRole("textbox")).toHaveValue("Leaky shower");
  await expect(page.locator('input[name="job-type"]:checked')).toHaveValue("PLUMBING");
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem("tm-post-job-start")!))).toMatchObject({
    category: "plumbing", location: { label: "Gore", point: { lat: -46.0983, lng: 168.9446 } },
  });
  await page.goBack();
  await expect(page).toHaveURL(/\/plumbing\/gore$/);
  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Plumbing" }).click();
  await expect(page).toHaveURL(/\/services\/plumbing$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Plumbers in\s*Invercargill/);
});

test("waitlist preserves the requested city on invalid input and offline", async ({ page, context }) => {
  await page.goto("/plumbing/dunedin");
  await expect(page.locator("header[data-solid]")).toBeVisible();
  const form = page.getByRole("form", { name: "Plumbing waitlist" });
  await form.getByRole("button", { name: "Tell me" }).press("Enter");
  await expect(form.getByText("Enter your email.")).toBeVisible();
  await form.getByLabel("Email").fill("test@example.test");
  await context.setOffline(true);
  await expect(form.getByRole("button", { name: "Tell me" })).toBeDisabled();
  await expect(form.getByLabel("Suburb")).toHaveValue("Dunedin");
  await context.setOffline(false);
  await expect(form.getByRole("button", { name: "Tell me" })).toBeEnabled();
});

test("unknown locations and trades are 404 and other routes keep their handlers", async ({ request }) => {
  for (const path of ["/plumbing/unknown", "/unknown/gore", "/services/invented", "/gas/constructor"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
  for (const path of ["/services/other", "/signup/tradie", "/jobs/new", "/construction/bluff"]) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
});
