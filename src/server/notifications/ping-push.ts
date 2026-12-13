import "server-only";

import { PING_EVENTS } from "@/lib/job-ping";
import type { Notification, Prisma } from "@/generated/prisma/client";

// The tradie settings catalogue calls ready-to-claim alerts "New job". Legacy bounty events never
// enter this queue. Only the capped job-pings scheduler calls enqueuePingPush, in its own transaction.
export const PING_PREFERENCES = ["job.posted", "bounty.available"];

export function pingConditions(userId: string, type: string): Prisma.PriceReadyPushDeliveryWhereInput {
  const bounty = type === "bounty.available";
  const event = bounty ? "bounty.available" : "job.posted";
  return {
    userId,
    registration: { userId, revokedAt: null },
    user: {
      role: "TRADIE", emailVerifiedAt: { not: null },
      workerProfile: { is: { available: true, pausedAt: null } },
      notificationPreferences: { some: { event, channel: "PUSH", enabled: true } },
    },
    notification: { userId, type: bounty ? "bounty.available" : "job.ready_to_claim", readAt: null },
    job: { status: bounty ? "QUOTE_BOUNTY" : "BOOKABLE" },
  };
}

/** The existing delivery table already has an opaque id and a unique notification/device pair. */
export async function enqueuePingPush(tx: Prisma.TransactionClient, notifications: Notification[], jobId: string, now: Date) {
  if (!notifications.length) return;
  const byUser = new Map(notifications.filter(row => PING_EVENTS.includes(row.type) && !row.readAt).map(row => [row.userId, row]));
  if (!byUser.size) return;
  const registrations = await tx.browserPushRegistration.findMany({
    where: { userId: { in: [...byUser.keys()] }, revokedAt: null, user: { role: "TRADIE", emailVerifiedAt: { not: null } } },
    select: { id: true, userId: true, user: { select: { notificationPreferences: {
      where: { channel: "PUSH", enabled: true, event: { in: PING_PREFERENCES } }, select: { event: true },
    } } } },
  });
  const rows = registrations.flatMap(({ userId, id, user }) => {
    const notice = byUser.get(userId);
    const preference = notice?.type === "bounty.available" ? "bounty.available" : "job.posted";
    if (!notice || !user.notificationPreferences.some(row => row.event === preference)) return [];
    return [{ notificationId: notice.id, registrationId: id, userId, jobId, dueAt: now }];
  });
  if (rows.length) await tx.priceReadyPushDelivery.createMany({ data: rows, skipDuplicates: true });
}
