import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { jobPingQuietHours, PING_EVENTS } from "@/lib/job-ping";
import { loadJobPing } from "@/server/jobs/job-ping";
import { pingConditions } from "./ping-push";
import { randomUUID } from "node:crypto";
import type { SchedulerRule } from "@/server/scheduler/rules";
import { firebasePushSender, type PushSender } from "./firebase-provider";

const MAX_ATTEMPTS = 5;
const MIN_REMAINING = 12_000;
type PushOptions = { sender?: PushSender | null; wallClock?: () => number };
export const createPriceReadyPushRule = (options: PushOptions = {}) => deliveryRule("price-ready-push", options);
export const createJobPingPushRule = (options: PushOptions = {}) => deliveryRule("job-ping-push", options);

// Separate queues share the same leases, budget, invalid-token handling and provider retries.
function deliveryRule(name: "price-ready-push" | "job-ping-push", options: PushOptions): SchedulerRule {
  const isPing = name === "job-ping-push";
  return { name, async run(context) {
    const clock = options.wallClock ?? Date.now, started = clock();
    const deadline = context.deadlineAt?.getTime() ?? started + 15_000;
    const now = () => new Date(context.now.getTime() + Math.max(0, clock() - started));
    const enough = () => deadline - clock() >= MIN_REMAINING;
    const result = { rule: name, due: 0, done: 0, skipped: 0, failed: 0 };
    const limit = Number.isFinite(context.limit) ? Math.max(0, Math.min(2, Math.floor(context.limit))) : 0;
    if (!limit || !enough() || (isPing && jobPingQuietHours(now()))) return result;
    const pending = (at: Date) => ({ notification: { type: isPing ? { in: PING_EVENTS } : "job.priced" }, deliveredAt: null, failedAt: null, displayedAt: null, dueAt: { lte: at }, OR: [{ leasedUntil: null }, { leasedUntil: { lte: at } }] });
    const rows = await context.db.priceReadyPushDelivery.findMany({ where: pending(now()), orderBy: [{ dueAt: "asc" }, { id: "asc" }], take: limit, select: { id: true } });
    result.due = rows.length;
    const sender = options.sender === undefined ? firebasePushSender() : options.sender;
    if (!sender) { result.failed = rows.length; return result; }
    for (const row of rows) {
      if (!enough() || (isPing && jobPingQuietHours(now()))) { result.skipped++; continue; }
      const leaseToken = randomUUID();
      try {
        const claim = await context.db.$transaction(async tx => {
          const at = now();
          const won = await tx.priceReadyPushDelivery.updateMany({ where: { id: row.id, ...pending(at) }, data: { leaseToken, leasedUntil: new Date(at.getTime() + 30_000) } });
          if (!won.count) return null;
          const current = await tx.priceReadyPushDelivery.findUniqueOrThrow({
            where: { id: row.id }, include: { registration: true, notification: { select: { type: true } } },
          });
          const conditions: Prisma.PriceReadyPushDeliveryWhereInput = isPing
            ? pingConditions(current.userId, current.notification.type)
            : {
                registration: { userId: current.userId, revokedAt: null },
                job: { customerId: current.userId, status: "PRICED" },
                notification: { userId: current.userId, type: "job.priced" },
                user: { role: "CUSTOMER", emailVerifiedAt: { not: null },
                  notificationPreferences: { some: { event: "job.priced", channel: "PUSH", enabled: true } } },
              };
          const eligible = current.attempts < MAX_ATTEMPTS && await tx.priceReadyPushDelivery.findFirst({
            where: { id: row.id, ...conditions }, select: { id: true },
          });
          if (!eligible || (isPing && (await loadJobPing(tx, current.userId, current.notificationId, at))?.jobId !== current.jobId)) {
            await tx.priceReadyPushDelivery.updateMany({ where: { id: row.id, leaseToken }, data: { failedAt: at, leaseToken: null, leasedUntil: null } });
            return null;
          }
          return { ...current, conditions };
        });
        if (!claim) { result.skipped++; continue; }
        // A lease is not a provider attempt. Budget aborts leave the real retry count unchanged.
        if (!enough() || (isPing && jobPingQuietHours(now()))) {
          await context.db.priceReadyPushDelivery.updateMany({ where: { id: row.id, leaseToken }, data: { leaseToken: null, leasedUntil: null } });
          result.skipped++; continue;
        }
        const counted = await context.db.priceReadyPushDelivery.updateMany({ where: { id: row.id, leaseToken, attempts: claim.attempts, failedAt: null,
          ...claim.conditions, displayedAt: null,
        }, data: { attempts: { increment: 1 } } });
        if (!counted.count) { result.skipped++; continue; }
        if (!enough() || (isPing && jobPingQuietHours(now()))) {
          await context.db.priceReadyPushDelivery.updateMany({ where: { id: row.id, leaseToken, attempts: claim.attempts + 1 }, data: { attempts: claim.attempts, leaseToken: null, leasedUntil: null } });
          result.skipped++; continue;
        }
        let timer: ReturnType<typeof setTimeout> | undefined;
        let sent;
        try { sent = await Promise.race([sender(claim.registration.token, claim.id), new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 10_000); })]); }
        finally { if (timer) clearTimeout(timer); }
        const at = now();
        await context.db.$transaction(async tx => {
          if (sent?.invalidToken) await tx.browserPushRegistration.updateMany({ where: { id: claim.registrationId, tokenHash: claim.registration.tokenHash }, data: { revokedAt: at } });
          const won = await tx.priceReadyPushDelivery.updateMany({ where: { id: row.id, leaseToken }, data: {
            leaseToken: null, leasedUntil: null, ...(sent?.accepted ? { deliveredAt: at } : sent?.invalidToken || claim.attempts + 1 >= MAX_ATTEMPTS ? { failedAt: at } : { dueAt: new Date(at.getTime() + 60_000 * 2 ** claim.attempts) }),
          } });
          if (won.count && sent?.accepted) await tx.notification.updateMany({ where: { id: claim.notificationId, NOT: { channelsSent: { has: "PUSH" } } }, data: { channelsSent: { push: "PUSH" } } });
        });
        if (sent?.accepted) result.done++; else result.failed++;
      } catch {
        result.failed++;
        // Unknown provider results retain the same opaque delivery id on retry. The display claim deduplicates it.
        await context.db.priceReadyPushDelivery.updateMany({ where: { id: row.id, leaseToken }, data: { leaseToken: null, leasedUntil: null, dueAt: new Date(now().getTime() + 60_000) } }).catch(() => {});
      }
    }
    return result;
  } };
}
export const priceReadyPush = createPriceReadyPushRule();
export const jobPingPush = createJobPingPushRule();
