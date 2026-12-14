import { afterEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/resend/webhook/route";
import { handleResendWebhook } from "@/server/notifications/resend-webhook";
import { message, now, secret, signed } from "../support/resend-webhook";

afterEach(() => { vi.clearAllMocks(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("Resend webhook authentication", () => {
  const database = vi.fn(() => { throw new Error("private database details"); });
  const deliver = (request: Request) => handleResendWebhook(request, { secret, now, database });

  it("requires a separate signing secret and never falls back to an API or Stripe key", async () => {
    vi.stubEnv("RESEND_WEBHOOK_SECRET", "");
    vi.stubEnv("RESEND_API_KEY", secret);
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", secret);
    expect((await POST(signed(message))).status).toBe(503);
    for (const invalid of ["bad-key", "whsec_", "whsec_dG9vLXNob3J0", "whsec_###"]) {
      expect((await handleResendWebhook(signed(message), { now, secret: invalid, database })).status).toBe(503);
    }
    expect(database).not.toHaveBeenCalled();
  });

  it.each(["svix-id", "svix-timestamp", "svix-signature"])("rejects a missing %s", async name => {
    const request = signed(message);
    request.headers.delete(name);
    expect((await deliver(request)).status).toBe(400);
    expect(database).not.toHaveBeenCalled();
  });

  it("authenticates the raw bytes, id, timestamp and signature version", async () => {
    const original = signed(message);
    const compact = new Request(original.url, { method: "POST", headers: original.headers, body: JSON.stringify(message) });
    expect((await deliver(compact)).status).toBe(400);
    for (const [header, value] of [
      ["svix-id", "msg_other"], ["svix-timestamp", String(now / 1000 - 10)],
      ["svix-signature", "v1,invalid"], ["svix-signature", `v1,${Buffer.alloc(32).toString("base64")}`],
      ["svix-signature", original.headers.get("svix-signature")!.replace("v1,", "v2,")],
    ]) {
      const req = signed(message);
      req.headers.set(header, value);
      expect((await deliver(req)).status).toBe(400);
    }
    expect(database).not.toHaveBeenCalled();
  });

  it("rejects old and future signatures, oversized bodies and malformed JSON without querying", async () => {
    for (const delta of [-301, 301]) expect((await deliver(signed(message, now / 1000 + delta))).status).toBe(400);
    expect((await deliver(signed("x".repeat(65537)))).status).toBe(413);
    expect((await deliver(signed("{oops"))).status).toBe(400);
    expect(database).not.toHaveBeenCalled();
  });

  it("ignores unrelated events, senders, ambiguous recipients and missing or invalid original send times", async () => {
    for (const event of [
      { ...message, type: "email.delivered" },
      ...[{ from: "someone@example.test" }, { to: [] }, { to: ["first@example.test", "second@example.test"] },
        { to: ["invalid"] }, { created_at: undefined }, { created_at: "yesterday" }, { email_id: "" }].map(overrides =>
        ({ ...message, data: { ...message.data, ...overrides } })),
    ]) expect((await deliver(signed(event))).status).toBe(204);
    expect((await deliver(signed({ ...message, data: { ...message.data, created_at: new Date(now + 1000) } }))).status).toBe(400);
    expect(database).not.toHaveBeenCalled();
  });

  it("supports rotation and requests a retry on database failure without exposing the event or secret", async () => {
    const request = signed(message);
    request.headers.set("svix-signature", `v1,${Buffer.alloc(32).toString("base64")} ${request.headers.get("svix-signature")}`);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await deliver(request);
    expect(response.status).toBe(503);
    expect(await response.text()).toBe("");
    expect(log).not.toHaveBeenCalled();
    expect(database).toHaveBeenCalledOnce();
  });
});
