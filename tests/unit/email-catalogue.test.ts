import { describe, expect, it } from "vitest";

import { examples, variants } from "@/app/dev/components/emails/examples";
import { SITE_URL } from "@/lib/metadata";
import { tokenColour } from "@/server/brand-colours";
import { EMAIL_LOGO } from "@/server/notifications/email-layout";
import { notificationEmail, type EmailTemplate } from "@/server/notifications/email-templates";
import { NOTIFICATION_EVENTS } from "@/server/notifications/events";

describe("G05 transactional email catalogue", () => {
  it("previews every event in the catalogue", () => {
    expect(Object.keys(examples)).toEqual(expect.arrayContaining(Object.keys(NOTIFICATION_EVENTS)));
  });

  it.each(Object.keys(examples) as EmailTemplate[])("%s has matching HTML and text, one action and a role-specific footer", event => {
    const facts = examples[event];
    const email = notificationEmail(event, facts);
    expect(email.to).toBe(facts.to);
    expect(email.subject).not.toMatch(/[\r\n]/);
    expect(email.text).toBeTruthy();
    expect(email.html).toContain(EMAIL_LOGO);
    expect(email.html).toContain("prefers-color-scheme:dark");
    expect(email.html.match(/<h1 /g)).toHaveLength(1);
    const links = [...email.html.matchAll(/<a [^>]*href="([^"]+)"/g)].map(match => match[1].replaceAll("&amp;", "&"));
    expect(links).toHaveLength(2);
    const mode = facts.to.startsWith("office") ? "office" : facts.to.startsWith("tradie") ? "trade" : "customer";
    expect(email.html).toContain(`bgcolor="${tokenColour("signature", mode)}"`);
    expect(links[1]).toBe(new URL(mode === "office" ? "/admin/notifications" : "/profile/notifications", SITE_URL).href);
    for (const link of links) {
      expect(new URL(link).origin).toBe(SITE_URL.origin);
      expect(email.text).toContain(link);
    }
    expect(() => notificationEmail(event, { ...facts, path: "https://untrusted.invalid" } as never)).toThrow();
  });

  it("renders the alternative participant previews with their role colours", () => {
    for (const [event, facts] of Object.values(variants)) {
      const email = notificationEmail(event, facts);
      expect(email.html).toContain(`bgcolor="${tokenColour("signature", facts.mode)}"`);
    }
  });

  it("renders supplied receipt totals without promising an attachment or exposing earnings", () => {
    const facts = examples["job.paid"];
    const email = notificationEmail("job.paid", facts);
    expect(email.subject).toBe("Paid. You’re booked. · Receipt TM-1005");
    expect(email.text).toContain("Fixed price $323.48 · GST $48.52 · Total $372.00");
    expect(email.html + email.text).not.toMatch(/attached|earn|259\.20/);
    expect(() => notificationEmail("job.paid", { ...facts, earnCents: 25920 } as never)).toThrow();
  });

  it("shows only approved tradie facts for a local job, with no address or customer price", () => {
    const facts = examples["job.ready_to_claim"];
    const email = notificationEmail("job.ready_to_claim", facts);
    expect(email.subject).toBe("New job near you · Sub wiring · 3.6 km · You earn $259.20");
    expect(email.text).toContain("Sub wiring · Windsor · 3.6 km. You earn $259.20. First in gets it.");
    expect(email.html + email.text).not.toContain("$372.00");
    expect(() => notificationEmail("job.ready_to_claim", { ...facts, priceCents: 37200 } as never)).toThrow();
    expect(() => notificationEmail("job.ready_to_claim", { ...facts, address: "1 Example Street" } as never)).toThrow();
    const escaped = notificationEmail("job.ready_to_claim", { ...facts, title: "<b>wiring</b>\nBcc: hi", suburb: "A & B" });
    expect(escaped.html).toContain("&lt;b&gt;wiring&lt;/b&gt;");
    expect(escaped.html).toContain("A &amp; B");
    expect(escaped.subject).not.toMatch(/[\r\n]/);
  });

  it("distinguishes the two sides of a claim and routes office cancellations separately", () => {
    const facts = examples["job.claimed"];
    expect(notificationEmail("job.claimed", facts).subject).toBe("Tradie confirmed");
    const worker = notificationEmail("job.claimed", { ...facts, mode: "trade" });
    expect(worker.subject).toBe("It’s yours.");
    expect(worker.html).toContain(`bgcolor="${tokenColour("amber")}"`);
    const cancel = examples["job.cancel_requested"];
    expect(notificationEmail("job.cancel_requested", cancel).text).toContain("/admin/jobs/");
    expect(notificationEmail("job.cancel_requested", { ...cancel, mode: "trade" }).text).not.toContain("/admin/");
  });

  it("keeps verification and recovery links on the correct callback with an encoded token", () => {
    for (const [event, route, kind] of [["account.verify", "verify", "email"], ["account.reset", "recovery", "recovery"]] as const) {
      const tokenHash = "example&next=bad";
      const email = notificationEmail(event, { ...examples[event], tokenHash });
      const url = new URL(email.text.match(/https:\/\/\S+/)![0]);
      expect(url.pathname).toBe(`/${route}/confirm`);
      expect(Object.fromEntries(url.searchParams)).toEqual({ next: "/", token_hash: tokenHash, type: kind });
    }
  });
});
