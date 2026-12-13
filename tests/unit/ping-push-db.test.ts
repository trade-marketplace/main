import { randomBytes, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { browserPushStatus, claimPushDisplay, hasBrowserPush, registerBrowserPush, revokeBrowserPush } from "@/server/notifications/browser-push";
import { createJobPingPushRule, createPriceReadyPushRule } from "@/server/notifications/price-push";
import { jobPings } from "@/server/scheduler/job-pings";
import { testDatabaseUrl, useTestSchema } from "../support/test-db";

describe.skipIf(!testDatabaseUrl)("registered tradie job pings", () => {
  const schema = useTestSchema(import.meta.filename);
  const now = new Date("2026-11-13T00:00:00Z"); // 1 pm Auckland
  const proof = randomBytes(32).toString("hex");
  const token = "tradie-test-device-token";
  const sender = vi.fn(async () => ({ accepted: true }));
  const run = (at = now) => createJobPingPushRule({ sender, wallClock: () => 0 }).run({ db: schema.db, now: at, limit: 5 });
  beforeEach(async () => {
    sender.mockClear();
    await schema.db.notification.deleteMany();
    await schema.db.job.deleteMany();
    await schema.db.profile.deleteMany();
    await schema.db.settings.update({ where: { id: 1 }, data: { enabledTrades: ["OTHER"] } });
  });

  async function profile(role: "TRADIE" | "ADMIN" | "CUSTOMER") {
    const id = randomUUID(), email = id + "@example.test";
    await schema.db.$executeRaw`INSERT INTO auth.users(id) VALUES(${id}::uuid)`;
    await schema.db.profile.create({ data: { id, email, role, firstName: "Fixture", emailVerifiedAt: now } });
    return { userId: id, role, email, firstName: "Fixture", emailVerified: true };
  }

  async function queue(bounty = false, disabled?: string) {
    const db = schema.db;
    const worker = await profile("TRADIE"), office = await profile("ADMIN"), customer = await profile("CUSTOMER");
    const userId = worker.userId;
    await db.workerProfile.create({ data: { userId, identityCheckedAt: now, identityCheckedById: office.userId,
      available: true, baseSuburb: "Invercargill", areaRadiusKm: 25, areaLat: -46.4132, areaLng: 168.3538 } });
    await db.workerTrade.create({ data: { userId, trade: "OTHER" } });
    if (disabled) await db.notificationPreference.create({ data: { userId, event: disabled, channel: "PUSH", enabled: false } });
    expect(await registerBrowserPush(db, worker, proof, token, now)).toEqual({ status: "enabled" });
    const job = await db.job.create({ data: {
      customerId: customer.userId, category: "OTHER", status: bounty ? "QUOTE_BOUNTY" : "REVIEW",
      title: "Private job title", description: "Private details", addressLine1: "1 Example Street", suburb: "Windsor", city: "Invercargill",
      priceCents: bounty ? null : 12000, anyTime: true, lat: -46.4132, lng: 168.3538, approxLat: -46.4112, approxLng: 168.3558,
    } });
    if (!bounty) await db.jobPricing.create({ data: { jobId: job.id, workerRateCents: 6000, minMinutes: 60, holidayPayBps: 800,
      onCostBps: 2000, marginBps: 2000, gstBps: 1500, minutes: 60, materialsCents: 0,
      workerGrossCents: 6000, holidayPayCents: 480, onCostCents: 1000, marginCents: 2000, gstCents: 1500 } });
    if (!bounty) {
      await db.jobStatusHistory.updateMany({ where: { jobId: job.id }, data: { createdAt: new Date(now.getTime() - 120_000) } });
      await db.job.update({ where: { id: job.id }, data: { status: "BOOKABLE" } });
    }
    await db.jobStatusHistory.updateMany({ where: { jobId: job.id, toStatus: bounty ? "QUOTE_BOUNTY" : "BOOKABLE" },
      data: { createdAt: new Date(now.getTime() - 60_000) } });
    expect(await jobPings.run({ db, now, limit: 10 })).toMatchObject({ done: 1, failed: 0 });
    return { worker, job, customer };
  }

  it.each([false, true])("delivers only the scheduler's opaque id, resolves once and opens the map (bounty %s)", async bounty => {
    const { worker, job, customer } = await queue(bounty);
    const db = schema.db;
    expect(await hasBrowserPush(db, worker, proof)).toBe(true);
    expect(await browserPushStatus(db, worker, proof)).toBe("active");
    expect(await jobPings.run({ db, now, limit: 10 })).toMatchObject({ done: 0 });
    expect(await db.priceReadyPushDelivery.count()).toBe(1);
    const row = await db.priceReadyPushDelivery.findFirstOrThrow();
    expect(await createPriceReadyPushRule({ sender }).run({ db, now, limit: 2 })).toMatchObject({ due: 0 });
    expect(await run(new Date("2026-11-13T08:00:00Z"))).toMatchObject({ due: 0 });
    expect(sender).not.toHaveBeenCalled();
    const runs = await Promise.all([run(), run()]);
    expect(runs[0].done + runs[1].done).toBe(1);
    expect(sender).toHaveBeenCalledExactlyOnceWith(token, row.id);
    expect((await db.notification.findFirstOrThrow()).channelsSent).toContain("PUSH");
    expect(await claimPushDisplay(db, customer, proof, row.id, now)).toBeNull();
    expect(await claimPushDisplay(db, worker, "0".repeat(64), row.id, now)).toBeNull();
    expect(await claimPushDisplay(db, worker, proof, row.id, new Date("2026-11-13T08:00:00Z"))).toBeNull();
    const display = () => claimPushDisplay(db, worker, proof, row.id, now);
    expect((await Promise.all([display(), display()])).filter(Boolean)).toEqual([{
      title: bounty ? "Quote bounty available" : "Ready to claim near you", body: "TM-" + job.jobNumber,
      href: "/jobs?view=map", tag: "trade-ping:" + row.id,
    }]);
  });
  it.each(["job.posted", "bounty.available"])("registration preserves an explicit %s opt-out", async event => {
    await queue(event === "bounty.available", event);
    expect(await schema.db.notification.count()).toBe(1);
    expect(await schema.db.priceReadyPushDelivery.count()).toBe(0);
    expect(await schema.db.notificationPreference.count({ where: { event, enabled: false } })).toBe(1);
  });
  it.each(["revoked", "disabled", "paused", "read", "expired", "outside"])("suppresses stale deliveries when %s", async reason => {
    const { worker } = await queue();
    const db = schema.db;
    const row = await db.priceReadyPushDelivery.findFirstOrThrow();
    const at = reason === "expired" ? new Date(now.getTime() + 86_400_000) : now;
    if (reason === "revoked") await revokeBrowserPush(db, proof);
    if (reason === "disabled") await db.notificationPreference.updateMany({ data: { enabled: false } });
    if (reason === "read") await db.notification.updateMany({ data: { readAt: now } });
    if (reason === "outside") await db.workerProfile.updateMany({ data: { areaLat: -36.85, areaLng: 174.76 } });
    if (reason === "paused") await db.workerProfile.updateMany({ data: { pausedAt: now } });
    expect(await claimPushDisplay(db, worker, proof, row.id, at)).toBeNull();
    expect(await run(at)).toMatchObject({ skipped: 1, failed: 0 });
    expect(sender).not.toHaveBeenCalled();
  });
});
