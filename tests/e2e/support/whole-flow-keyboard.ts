import { expect, type Locator, type Page } from "@playwright/test";
import { expectNoA11yViolations } from "./a11y";
import { VIEWPORTS } from "./viewports";

// Locator.press() focuses its target directly and would hide an unreachable control.
export async function tabTo(control: Locator) {
  const page = control.page();
  await expect(control).toBeEnabled();
  for (let count = 0; count < 100; count++) {
    if (await control.evaluate(element => element === document.activeElement)) {
      await expect(control).toBeFocused();
      expect(await control.evaluate(element => element.matches(":focus-visible")), String(control)).toBe(true);
      return;
    }
    await page.keyboard.press("Tab");
  }
  throw new Error(`Keyboard could not reach ${control} on ${new URL(page.url()).pathname}`);
}

export async function activate(control: Locator, key = "Enter") {
  await tabTo(control);
  await control.page().keyboard.press(key);
}

export async function enterText(control: Locator, text: string) {
  await tabTo(control);
  const keyboard = control.page().keyboard;
  await keyboard.press("ControlOrMeta+a");
  await keyboard.insertText(text);
  await expect(control).toHaveValue(text);
}

export async function auditHandoff(page: Page) {
  const original = page.viewportSize()!;
  for (const { width, height } of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    const where = `${new URL(page.url()).pathname} at ${width}px`;
    await expect(page.getByRole("heading", { level: 1 }), where).toHaveAccessibleName(/\S/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), where).toBe(true);
    await expectNoA11yViolations(page);
  }
  await page.setViewportSize(original);
}
