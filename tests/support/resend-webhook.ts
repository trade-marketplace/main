import { createHmac, randomBytes, randomUUID } from "node:crypto";

const raw = randomBytes(32);
export const secret = `whsec_${raw.toString("base64")}`;
export const now = Date.UTC(2026, 11, 1, 1);
export const message = {
  type: "email.bounced", created_at: new Date(now).toISOString(),
  data: {
    created_at: "2026-12-01 00:55:12.1266+00", email_id: randomUUID(), from: "Trade Marketplace <hello@trademarketplace.nz>",
    to: ["customer@example.test"], subject: "Private message",
  },
};

export function signed(event: unknown, timestamp = Math.floor(now / 1000)) {
  const id = `msg_${randomUUID()}`;
  const body = typeof event === "string" ? event : JSON.stringify(event, null, 2);
  const signature = createHmac("sha256", raw).update(`${id}.${timestamp}.${body}`).digest("base64");
  return new Request("https://example.test/api/resend/webhook", {
    method: "POST", body,
    headers: { "svix-id": id, "svix-timestamp": String(timestamp), "svix-signature": `v1,${signature}`, "Content-Type": "application/json" },
  });
}
