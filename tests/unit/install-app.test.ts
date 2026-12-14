import { describe, expect, it } from "vitest";
import { INSTALL_OFFER, installMethod, isReturnVisit, supportsJobAlerts } from "@/lib/install-app";
import { createOnceStore } from "@/lib/motion/once";

function storage() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
}

describe("Install as an app", () => {
  const first = { returning: false, claimed: false, standalone: false, apple: false, native: true };
  it("counts visits across sessions, never re-renders or reloads, and remembers a single offer", () => {
    const local = storage(), session = storage();
    const visit = (tab = storage()) => createOnceStore(scope => scope === "visit" ? tab : local);
    const firstVisit = visit(session);
    expect(isReturnVisit(firstVisit)).toBe(false);
    expect(isReturnVisit(firstVisit)).toBe(false);
    expect(isReturnVisit(visit(session))).toBe(false);
    const second = visit();
    expect(isReturnVisit(second)).toBe(true);
    expect(second.claim(INSTALL_OFFER)).toBe(true);
    expect(visit().claim(INSTALL_OFFER)).toBe(false);
  });
  it("does not turn blocked storage into a first-load prompt", () => {
    const blocked = createOnceStore(() => { throw new Error("Storage not available"); });
    expect(isReturnVisit(blocked)).toBe(false);
    expect(isReturnVisit(blocked)).toBe(false);
  });
  it("waits for a returning customer or completed claim and an install mechanism", () => {
    expect(installMethod(first)).toBeNull();
    expect(installMethod({ ...first, claimed: true })).toBe("native");
    expect(installMethod({ ...first, returning: true })).toBe("native");
    expect(installMethod({ ...first, returning: true, native: false })).toBeNull();
    expect(installMethod({ ...first, claimed: true, standalone: true })).toBeNull();
  });
  it("offers manual steps and an email fallback on older iPhones", () => {
    expect(installMethod({ ...first, returning: true, apple: true, native: false })).toBe("apple");
    expect(supportsJobAlerts({ navigator: {} as Navigator })).toBe(false);
  });
  it("does not offer push when blocked, or request permission during install", () => {
    const browser = { navigator: { serviceWorker: {} } as Navigator, PushManager: {} as typeof PushManager };
    expect(supportsJobAlerts({ ...browser, Notification: { permission: "denied" } as typeof Notification })).toBe(false);
    expect(supportsJobAlerts({ ...browser, Notification: { permission: "granted" } as typeof Notification })).toBe(true);
  });
});
