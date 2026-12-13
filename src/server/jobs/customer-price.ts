import "server-only";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { DECLINE_PRICE_REASONS, type DeclinePriceResult } from "@/lib/customer-price";
import { createAudit } from "@/server/audit/audit";
import { createNotify } from "@/server/notifications/notify";
import { databaseSchema } from "@/server/database-client";
import { retireJobPayments, type PaymentIntentsApi } from "@/server/payments/payments";
import type { JobViewer } from "@/server/views";
import { applyTransition } from "./status-machine";

/**
 * "No thanks" on a price. Any checkout the customer left open is cancelled at Stripe first, under the job's lock
 * (#516): if a payment is already going through, the job stays as it is and the answer is "paying".
 */
export async function declineCustomerPrice(db: PrismaClient, viewer: JobViewer, id: unknown, revision: unknown, reason: unknown, intents: PaymentIntentsApi | null = null): Promise<DeclinePriceResult> {
  if (viewer.role !== "CUSTOMER" || !z.uuid().safeParse(id).success || typeof revision !== "string") return { status: "forbidden" };
  const selected = z.enum(DECLINE_PRICE_REASONS).nullish().safeParse(reason);
  if (!selected.success) return { status: "invalid" };
  const jobId = id as string;
  try {
    const relation = `"${databaseSchema(db).replaceAll('"', '""')}".jobs`;
    return await db.$transaction(async (tx): Promise<DeclinePriceResult> => {
      await tx.$queryRawUnsafe(`SELECT id FROM ${relation} WHERE id = $1::uuid AND customer_id = $2::uuid FOR UPDATE`, jobId, viewer.userId);
      const profile = await tx.profile.findUnique({ where: { id: viewer.userId }, select: { role: true } });
      const job = await tx.job.findFirst({ where: { id: jobId, customerId: viewer.userId }, select: { id: true, jobNumber: true, status: true, updatedAt: true } });
      if (!job || profile?.role !== "CUSTOMER") return { status: "forbidden" };
      if (job.status !== "PRICED" || job.updatedAt.toISOString() !== revision) return { status: "changed" };
      const retired = await retireJobPayments(tx, intents, viewer, jobId, "The price was declined before it was paid.");
      if (retired !== "retired") return { status: retired === "paying" ? "paying" : "unavailable" };
      let eventId = "";
      // The machine and cancellation audit require a reason when funds are held. The optional
      // customer selection remains null in the audit when they simply confirm “No thanks”.
      const transitionReason = selected.data ?? "No thanks";
      await applyTransition(tx, {
        audit: async (_tx, entry) => {
          const audit = await createAudit(tx)(viewer, entry.after.status === "CANCEL_REVIEW" ? "job.cancel_requested" : "job.cancelled", { type: "jobs", id: jobId }, entry.before,
            { ...entry.after, decline: { reason: selected.data ?? null } }, transitionReason);
          eventId = `${entry.after.status === "CANCEL_REVIEW" ? "job.cancel_requested" : "job.cancelled"}:${audit.id}`;
        },
        notify: async (_tx, change) => {
          const options = { eventId, payload: { jobId, jobNumber: job.jobNumber } };
          if (change.to === "CANCEL_REVIEW") {
            // A paid quick look needs the same office review as a price that expired.
            const office = await tx.profile.findMany({ where: { role: "ADMIN" }, select: { id: true } });
            await createNotify(tx)("job.cancel_requested", [viewer.userId, ...office.map(person => person.id)], options);
          } else await createNotify(tx)("job.cancelled", [viewer.userId], options);
        },
      }, { jobId, transition: "decline-price", actor: viewer, reason: transitionReason });
      return { status: "declined" };
    }, { timeout: 30_000 });
  } catch { return { status: "unavailable" }; }
}
