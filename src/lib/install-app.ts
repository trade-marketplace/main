import type { OnceStore } from "@/lib/motion/once";

export const INSTALL_OFFER = "app-install:offered";

/** The same tab (including reloads and client navigations) is one visit, as for M07. */
export function isReturnVisit(store: OnceStore): boolean {
  if (store.claim("app-install:visited")) store.claim("app-install:first-visit", "visit");
  return !store.hasRun("app-install:first-visit", "visit");
}

export type InstallMethod = "native" | "apple";
export function installMethod(input: {
  returning: boolean; claimed: boolean; standalone: boolean; apple: boolean; native: boolean;
}): InstallMethod | null {
  if (input.standalone || (!input.claimed && !input.returning)) return null;
  if (input.native) return "native";
  return input.apple ? "apple" : null;
}

// Installing never opts anyone into push. Email is the existing launch fallback (DECISIONS #63).
export function supportsJobAlerts(browser: Pick<Window, "navigator"> & {
  Notification?: typeof Notification; PushManager?: typeof PushManager;
}) {
  return Boolean(browser.Notification && browser.Notification.permission !== "denied" &&
    browser.PushManager && "serviceWorker" in browser.navigator);
}
