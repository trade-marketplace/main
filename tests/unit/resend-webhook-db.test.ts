import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createNotificationEmailRule } from "@/server/notifications/email-rule";
import { createNotify } from "@/server/notifications/notify";
import { createPostConfirmationRule, enqueuePostConfirmation } from "@/server/notifications/post-confirmation";
import { handleResendWebhook } from "@/server/notifications/resend-webhook";
import { message, now, secret, signed } from "../support/resend-webhook";
import { testDatabaseUrl, useTestSchema } from "../support/test-db";

describe.skipIf(!testDatabaseUrl)("Resend delivery failures on disposable Postgres", () => {
  const schema = useTestSchema(import.meta.filename);
  const deliver = (request: Request) => handleResendWebhook(request, { secret, now, database: () => schema.db });
  const verified = new Date(now - 600000);
  async function person() {
    const id = randomUUID(), email = `${id}@example.test`;
    await schema.db.$executeRaw`INSERT INTO auth.users (id) VALUES (${id}::uuid)`;
    return schema.db.profile.create({ data: { id, email, firstName: "Demo", emailVerifiedAt: verified } });
  }
  const profile = (id: string) => schema.db.profile.findUniqueOrThrow({ where: { id } });
  const report = (email: string, type = "email.bounced") => signed({ ...message, type, data: { ...message.data, to: [email] } });
  beforeEach(async () => { await schema.db.notification.deleteMany(); });

  it.each(["email.bounced", "email.complained"])("applies %s once to the right address under replay and concurrent deliveries", async type => {
    const owner = await person(), other = await person();
    const req = report(owner.email.toUpperCase(), type);
    const responses = await Promise.all([deliver(req.clone()), deliver(req.clone()), deliver(report("unknown@example.test", type))]);
    for (const response of responses) expect(response.status).toBe(204);
    expect((await profile(owner.id)).emailVerifiedAt).toBeNull();
    expect((await profile(other.id)).emailVerifiedAt).toEqual(verified);
    const audits = await schema.db.auditLog.findMany({ where: { recordId: owner.id, action: "profile.email_unconfirmed" } });
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ actorId: null, reason: type, before: { emailVerified: true }, after: { emailVerified: false } });
    expect(JSON.stringify(audits)).not.toContain(owner.email);
    const rechecked = new Date(now - 1000);
    await schema.db.profile.update({ where: { id: owner.id }, data: { emailVerifiedAt: rechecked } });
    expect((await deliver(req)).status).toBe(204);
    expect((await profile(owner.id)).emailVerifiedAt).toEqual(rechecked);
  });

  it("leaves a changed address and an address confirmed after the original send alone", async () => {
    const owner = await person(), other = await person();
    await schema.db.profile.update({ where: { id: owner.id }, data: { email: "replacement@example.test" } });
    await schema.db.profile.update({ where: { id: other.id }, data: { emailVerifiedAt: new Date(now - 1000) } });
    await deliver(report(owner.email));
    await deliver(report(other.email, "email.complained"));
    expect((await profile(owner.id)).emailVerifiedAt).toEqual(verified);
    expect((await profile(other.id)).emailVerifiedAt).toEqual(new Date(now - 1000));
  });

  it("stops both queued confirmation and notification sends until a fresh confirmation", async () => {
    const user = await person();
    const job = await schema.db.job.create({ data: { customerId: user.id, category: "OTHER", title: "Fix fence", description: "Mend a fence",
      addressLine1: "1 Example Street", suburb: "Windsor", city: "Invercargill", status: "PRICED", priceCents: 37200 } });
    const payload = { jobId: job.id, jobNumber: job.jobNumber };
    await enqueuePostConfirmation(schema.db, { ...payload, customerId: user.id, recipientEmail: user.email, title: job.title });
    await createNotify(schema.db)("job.priced", [user.id], { eventId: randomUUID(), payload });
    await deliver(report(user.email));
    const mailer = vi.fn(async () => true);
    const run = () => ({ db: schema.db, now: new Date(), limit: 5 });
    expect(await createNotificationEmailRule({ mailer }).run(run())).toMatchObject({ due: 0, done: 0 });
    expect(await createPostConfirmationRule({ mailer }).run(run())).toMatchObject({ done: 0, skipped: 1 });
    expect(mailer).not.toHaveBeenCalled();
    await schema.db.profile.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
    expect(await createNotificationEmailRule({ mailer }).run(run())).toMatchObject({ done: 1 });
    expect(mailer).toHaveBeenCalledOnce();
  });
});
