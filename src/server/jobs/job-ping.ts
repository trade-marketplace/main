import "server-only";

import { jobPingQuietHours, PING_EVENTS } from "@/lib/job-ping";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { tradeLabel } from "@/lib/account/trades";
import { haversineKm } from "@/lib/geo/distance";
import { notificationId } from "@/server/notifications/notify";
import { JOB_LIST_SELECT, workerJobListView } from "@/server/views";
import { eligibilityFailure, JOB_ELIGIBILITY_SELECT, workerWorkArea, WORKER_ELIGIBILITY_SELECT } from "@/server/workers/eligibility";

const DAY = 86_400_000;

/** A notification is a pointer, never permission to see a job. Recheck on the map and at push delivery. */
export async function loadJobPing(db: Prisma.TransactionClient, userId: string, id: string, now: Date) {
  if (jobPingQuietHours(now)) return null;
  const row = await db.notification.findFirst({
    where: { id, userId, readAt: null, type: { in: PING_EVENTS } }, select: { type: true, payload: true, createdAt: true },
  });
  const parsed = z.object({ jobId: z.uuid(), jobNumber: z.number().int() }).safeParse(row?.payload);
  if (!row || !parsed.success) return null;
  const [worker, job, settings] = await Promise.all([
    db.profile.findUnique({ where: { id: userId }, select: WORKER_ELIGIBILITY_SELECT }),
    db.job.findUnique({ where: { id: parsed.data.jobId }, select: {
      ...JOB_LIST_SELECT, ...JOB_ELIGIBILITY_SELECT,
      statusHistory: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { fromStatus: true, toStatus: true, createdAt: true } },
    } }),
    db.settings.findUnique({ where: { id: 1 }, select: { enabledTrades: true, bountyAmountCents: true, bountyExpiryHours: true } }),
  ]);
  const area = workerWorkArea(worker);
  const bounty = row.type === "bounty.available";
  const latest = job?.statusHistory[0];
  if (!area || !worker?.workerProfile?.available || worker.workerProfile.pausedAt || !job || !settings ||
      job.jobNumber !== parsed.data.jobNumber || job.status !== (bounty ? "QUOTE_BOUNTY" : "BOOKABLE") ||
      latest?.toStatus !== job.status || latest.createdAt > now ||
      notificationId(`job-ping:${job.status}:${job.id}:${latest.createdAt.toISOString()}`, userId) !== id ||
      eligibilityFailure(worker, job, bounty ? "discover" : "claim", { now, enabledTrades: settings.enabledTrades })) return null;
  const endsAt = latest.createdAt.getTime() + (bounty ? Math.min(DAY, settings.bountyExpiryHours * 3_600_000) : DAY);
  const view = workerJobListView({ userId, role: "TRADIE" }, job);
  if (endsAt <= now.getTime() || !view?.point || view.precision !== "approximate") return null;
  const earnCents = bounty ? settings.bountyAmountCents : view.earnCents;
  if (earnCents === null || earnCents < 0) return null;
  const trade: string = tradeLabel(job.category);
  return { id, sentAt: row.createdAt.getTime(), jobId: job.id, jobNumber: job.jobNumber, title: view.title, trade,
    suburb: view.suburb, distanceKm: Math.round(haversineKm(area.centre, view.point) * 10) / 10, earnCents, bounty, endsAt };
}

export type JobPing = NonNullable<Awaited<ReturnType<typeof loadJobPing>>>;

export async function nextJobPing(db: Prisma.TransactionClient, userId: string, now: Date) {
  if (jobPingQuietHours(now)) return null;
  const rows = await db.notification.findMany({
    where: { userId, readAt: null, type: { in: PING_EVENTS }, createdAt: { gte: new Date(now.getTime() - DAY) } },
    select: { id: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 10,
  });
  for (const row of rows) {
    const ping = await loadJobPing(db, userId, row.id, now);
    if (ping) return ping;
  }
  return null;
}
