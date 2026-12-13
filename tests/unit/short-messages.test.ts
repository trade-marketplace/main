import { describe, expect, it } from "vitest";

import { decideRoute } from "@/lib/auth/routes";
import { SITE_NAME, SITE_URL } from "@/lib/metadata";
import { shortMessage, shortMessageGroups } from "@/server/notifications/short-messages";

const id = "11000000-0000-4000-8000-000000000001";

describe("G06 texts and push copy", () => {
  it("covers the key emails with the same short, private text for each channel", () => {
    const templates = Object.values(shortMessageGroups).flat();
    expect(new Set(templates).size).toBe(19);
    for (const template of templates) {
      const { sms, push } = shortMessage(template, id);
      expect(sms.sender).toBe("TradeMkt");
      expect(push.title).toBe(SITE_NAME);
      expect(sms.text.length).toBeLessThan(160);
      // Keep to single-septet GSM characters, including the URL.
      expect(sms.text).toMatch(/^[a-zA-Z0-9 .,:!?'/\-]+$/);
      expect(sms.text).toMatch(`${push.body} ${SITE_URL.href}`);
      expect(sms.text).not.toContain(id);
      expect(push.body).not.toMatch(/\d|\$|@|https?:/);
    }
  });

  it("uses first-party links accessible to each audience", () => {
    for (const [group, templates] of Object.entries(shortMessageGroups)) {
      for (const template of templates) {
        const { sms, push } = shortMessage(template, id);
        const url = new URL(sms.text.split(" ").at(-1)!);
        expect(url.origin).toBe(SITE_URL.origin);
        expect(push.href).toMatch(/^\/[a-z]/);
        for (const path of [url.pathname, push.href]) {
          if (group !== "trade") expect(decideRoute(path, { role: "CUSTOMER" })).toEqual({ action: "allow" });
          if (group !== "customer") expect(decideRoute(path, { role: "TRADIE" })).toEqual({ action: "allow" });
        }
      }
    }
  });

  it("opens the job from push and the correct short collection link from SMS", () => {
    for (const [template, path] of [["job.priced", "/dashboard"], ["job.ready_to_claim", "/jobs"]] as const) {
      const { sms, push } = shortMessage(template, id);
      expect(push.href).toBe(`/jobs/${id}`);
      expect(sms.text).toBe(`${push.body} ${SITE_URL.origin}${path}`);
    }
    expect(shortMessage("job.paid").push.href).toBe("/profile/payments");
    expect(shortMessage("payout.paid").push.href).toBe("/earnings");
    expect(shortMessage("reset").push.href).toBe("/recovery");
    expect(shortMessage("verify").push.href).toBe("/verify");
  });

  it.each([undefined, "", "../admin", "https://example.com", `${id}?token=secret`])("rejects invalid job IDs (%s)", jobId => {
    expect(() => shortMessage("job.priced", jobId)).toThrow();
    expect(() => shortMessage("job.ready_to_claim", jobId)).toThrow();
  });
});
