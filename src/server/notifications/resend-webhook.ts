import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { createAudit, SYSTEM_ACTOR } from "@/server/audit/audit";
import { CONTACT_SENDER } from "@/server/contact";
import { getDb } from "@/server/db";

const MAX_BYTES = 64 * 1024;
const TOLERANCE_SECONDS = 300;

function signingKey(secret: string | undefined) {
  const encoded = secret?.trim().match(/^whsec_([A-Za-z0-9+/]+={0,2})$/)?.[1];
  if (!encoded) return null;
  const key = Buffer.from(encoded, "base64");
  return key.length >= 16 && key.toString("base64").replace(/=+$/, "") === encoded.replace(/=+$/, "") ? key : null;
}

// Resend uses Svix. Sign the exact request bytes, including whitespace, before parsing JSON.
// A rotation can supply multiple space-separated v1 signatures.
function authentic(headers: Headers, raw: Buffer, key: Buffer, now: number): boolean {
  const id = headers.get("svix-id"), timestamp = headers.get("svix-timestamp"), signatures = headers.get("svix-signature");
  if (!id || !/^[a-zA-Z0-9_-]{1,128}$/.test(id) || !timestamp || !/^\d{10}$/.test(timestamp) || !signatures) return false;
  if (Math.abs(Math.floor(now / 1000) - Number(timestamp)) > TOLERANCE_SECONDS) return false;
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.`).update(raw).digest("base64");
  return signatures.split(" ").some(value => /^v1,[A-Za-z0-9+/]{43}=$/.test(value)
    && timingSafeEqual(Buffer.from(value.slice(3)), Buffer.from(expected)));
}

// Resend also emits UTC timestamps with a space and a +00 offset in data.created_at.
const sentTime = z.string().transform(value => value.replace(" ", "T").replace(/\+00$/, "Z"))
  .pipe(z.iso.datetime({ offset: true })).transform(value => new Date(value));
const delivery = z.object({
  type: z.enum(["email.bounced", "email.complained"]),
  data: z.object({
    email_id: z.uuid(),
    created_at: sentTime,
    from: z.enum([CONTACT_SENDER, "hello@trademarketplace.nz"]),
    // Every app email has one recipient. A list does not identify which address bounced.
    to: z.tuple([z.string().trim().toLowerCase().max(254).pipe(z.email())]),
  }),
});

type Dependencies = { secret?: string; now?: number; database?: typeof getDb };

export async function handleResendWebhook(request: Request, deps: Dependencies = {}): Promise<Response> {
  const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  const key = signingKey(deps.secret ?? process.env.RESEND_WEBHOOK_SECRET);
  if (!key) return reply(503);
  if (!request.body) return reply(400);
  if (Number(request.headers.get("content-length")) > MAX_BYTES) return reply(413);
  const now = deps.now ?? Date.now();
  let event: unknown;
  try {
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > MAX_BYTES) { await reader.cancel(); return reply(413); }
      chunks.push(chunk.value);
    }
    const raw = Buffer.concat(chunks);
    if (!authentic(request.headers, raw, key, now)) return reply(400);
    event = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
  } catch { return reply(400); }

  const parsed = delivery.safeParse(event);
  if (!parsed.success) return reply(204);
  const { type, data } = parsed.data;
  if (data.created_at.getTime() > now) return reply(400);
  try {
    await (deps.database ?? getDb)().$transaction(async tx => {
      // Match the original send time, not the complaint time or webhook retry. This one
      // conditional update also protects a concurrent confirmation and duplicate deliveries.
      const [profile] = await tx.profile.updateManyAndReturn({
        where: { email: data.to[0], emailVerifiedAt: { lt: data.created_at } },
        data: { emailVerifiedAt: null }, select: { id: true },
      });
      if (profile) await createAudit(tx)(SYSTEM_ACTOR, "profile.email_unconfirmed", { type: "profiles", id: profile.id },
        { emailVerified: true }, { emailVerified: false }, type);
    });
    return reply(204);
  } catch {
    // Ask Resend to retry. Never expose the recipient, message, signature or database error.
    return reply(503);
  }
}
