import type { NotificationEmailFacts } from "@/server/notifications/email-templates";

const customer = { to: "customer@example.test" };
const tradie = { to: "tradie@example.test" };
const office = { to: "office@example.test" };
const job = { jobId: "11000000-0000-4000-8000-000000000001", jobNumber: 1005 };
const customerJob = { ...customer, ...job };
const tradeJob = { ...tradie, ...job };
const officeJob = { ...office, ...job };
const licence = { ...tradie, trade: "ELECTRICAL" } as const;

// One example for every G05 template. Only these synthetic facts reach the local preview.
export const examples = {
  "account.welcome": { ...customer, mode: "customer" },
  "account.verify": { ...customer, tokenHash: "preview-only" },
  "account.reset": { ...customer, tokenHash: "preview-only" },
  "job.evidence_flagged": tradeJob,
  "problem_report.created": officeJob,
  "message.received": { ...customer, mode: "customer", count: 3 },
  "job.posted": tradeJob,
  "job.details_updated": tradeJob,
  "job.priced": { ...customerJob, title: "Sub wiring", priceCents: 37200 },
  "job.price_reminder": customerJob,
  "job.price_expired": customerJob,
  "job.paid": { ...customerJob, subtotalCents: 32348, gstCents: 4852, totalCents: 37200 },
  "job.claimed": { ...customerJob, mode: "customer" },
  "job.released": customerJob,
  "job.release_flagged": officeJob,
  "job.times_added": tradeJob,
  "job.window_booked": { ...customerJob, mode: "customer" },
  "job.on_my_way": customerJob,
  "job.customer_not_home": officeJob,
  "job.running_late": customerJob,
  "job.reschedule_requested": customerJob,
  "payment.review_required": officeJob,
  "payment.refunded": customer,
  "variation.requested": officeJob,
  "variation.priced": { ...customerJob, priceCents: 14800 },
  "variation.reminder": customerJob,
  "variation.approved": tradeJob,
  "variation.declined": tradeJob,
  "variation.declined_office": officeJob,
  "job.materials_over_budget": officeJob,
  "job.submitted": { ...customerJob, title: "Sub wiring", firstName: "Jack", autoReleaseHours: 48 },
  "job.signed_off": tradeJob,
  "job.auto_completed": { ...tradeJob, mode: "trade" },
  "job.cancel_requested": { ...officeJob, mode: "office" },
  "job.cancelled": { ...customerJob, mode: "customer" },
  "job.reinstated": { ...customerJob, mode: "customer" },
  "job.status_overridden": { ...customerJob, mode: "customer" },
  "payout.queued": tradie,
  "payout.details_missing": tradie,
  "payout.paid": tradie,
  "payout.adjustment_needed": officeJob,
  "bounty.available": tradeJob,
  "job.ready_to_claim": { ...tradeJob, title: "Sub wiring", suburb: "Windsor", distance: "3.6 km", earnCents: 25920 },
  "bounty.expired": officeJob,
  "job.unclaimed": officeJob,
  "review.reminder": customerJob,
  "crew.invited": tradeJob,
  "licence.verified": licence,
  "licence.rejected": licence,
  "licence.expiring": licence,
} satisfies NotificationEmailFacts;

// A few events have a different recipient and call to action on the other side of the job.
export const variants = {
  "account.welcome.trade": ["account.welcome", { ...tradie, mode: "trade" }],
  "message.received.trade": ["message.received", { ...tradie, mode: "trade", count: 1 }],
  "message.received.office": ["message.received", { ...office, mode: "office", count: 2 }],
  "job.claimed.trade": ["job.claimed", { ...tradeJob, mode: "trade" }],
  "job.window_booked.trade": ["job.window_booked", { ...tradeJob, mode: "trade" }],
  "job.auto_completed.customer": ["job.auto_completed", { ...customerJob, mode: "customer" }],
  "job.cancel_requested.trade": ["job.cancel_requested", { ...tradeJob, mode: "trade" }],
  "job.cancelled.trade": ["job.cancelled", { ...tradeJob, mode: "trade" }],
  "job.reinstated.trade": ["job.reinstated", { ...tradeJob, mode: "trade" }],
  "job.status_overridden.trade": ["job.status_overridden", { ...tradeJob, mode: "trade" }],
} satisfies Record<string, { [K in keyof NotificationEmailFacts]: [K, NotificationEmailFacts[K]] }[keyof NotificationEmailFacts]>;
