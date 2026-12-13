import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { InboxItem, InboxSnapshot } from "@/lib/notifications";
import { NOTIFICATIONS_PAGE_SIZE, notificationsQuery, type NotificationsPage } from "@/lib/notifications";
import { officeProblemJobHref } from "@/lib/office-problem";

export type InboxDb = Pick<Prisma.TransactionClient, "notification">;
const SELECT = { id: true, type: true, payload: true, createdAt: true, readAt: true } as const;
type Row = Prisma.NotificationGetPayload<{ select: typeof SELECT }>;

const COPY: Readonly<Record<string, readonly [string, string]>> = {
  "job.evidence_flagged": ["Fix and resend", "assignment_return"],
  "problem_report.created": ["Problem reported", "report"],
  "job.posted": ["Job posted", "task_alt"],
  "job.details_updated": ["Job updated", "edit"],
  "job.priced": ["Your price is ready", "sell"],
  "job.price_reminder": ["Price still waiting", "sell"],
  "job.price_expired": ["Your price closed", "event_busy"],
  "job.paid": ["Payment received", "receipt_long"],
  "job.claimed": ["Tradie confirmed", "person_check"],
  "job.released": ["Finding another tradie", "person_search"],
  "job.release_flagged": ["Job handed back", "assignment_return"],
  "job.times_added": ["New times added", "event_available"],
  "job.window_booked": ["Time booked", "event_available"],
  "job.on_my_way": ["On the way", "local_shipping"],
  "job.customer_not_home": ["Customer not home", "door_front"],
  "job.running_late": ["Running late", "schedule"],
  "job.reschedule_requested": ["New time requested", "event_repeat"],
  "payment.review_required": ["Payment needs review", "receipt_long"],
  "payment.refunded": ["Refund on its way", "currency_exchange"],
  "variation.requested": ["Extra work requested", "add_circle"],
  "variation.priced": ["Extra-work price ready", "sell"],
  "variation.reminder": ["Extra work still needs your OK", "schedule"],
  "variation.approved": ["Extra work approved", "task_alt"],
  "variation.declined": ["Extra work declined", "cancel"],
  "variation.declined_office": ["Extra work declined", "block"],
  "job.materials_over_budget": ["Materials over budget", "receipt_long"],
  "job.submitted": ["Please check", "task_alt"],
  "job.signed_off": ["All sorted", "task_alt"],
  "job.auto_completed": ["Job completed", "task_alt"],
  "job.cancel_requested": ["Cancellation requested", "cancel"],
  "job.cancelled": ["Job cancelled", "cancel"],
  "job.reinstated": ["Job reopened", "restart_alt"],
  "job.status_overridden": ["Job updated", "update"],
  "payout.queued": ["Payout queued", "payments"],
  "payout.details_missing": ["Add bank account & IRD number.", "account_balance"],
  "payout.paid": ["Payout paid", "payments"],
  "payout.adjustment_needed": ["Payroll adjustment needed", "payments"],
  "bounty.expired": ["Bounty expired", "timer_off"],
  "job.unclaimed": ["Unclaimed > 48h", "schedule"],
  "bounty.available": ["Quote bounty available", "stars"],
  "job.ready_to_claim": ["Ready to claim near you", "bolt"],
  "crew.invited": ["Crew invitation", "group_add"],
  "licence.verified": ["Licence checked", "verified"],
  "licence.rejected": ["Check your licence", "badge"],
  "licence.expiring": ["Licence expiring", "badge"],
  "message.received": ["New message", "chat_bubble"],
};

function identifier(value: unknown): string | null {
  return typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value) ? value : null;
}

/** Only server-selected fields reach the UI. Payload URLs, prices and arbitrary HTML are never forwarded. */
export function inboxItem(row: Row, audience: "app" | "office" = "app"): InboxItem {
  const payload = row.payload && typeof row.payload === "object" && !Array.isArray(row.payload) ? row.payload : {};
  const jobId = identifier(payload.jobId);
  const threadId = identifier(payload.threadId);
  const [label, icon] = row.type === "problem_report.created" && payload.urgent === true ? ["Urgent problem report", "report"] : row.type === "job.posted" && payload.asap === true ? ["ASAP · Job posted", "bolt"] : row.type === "payout.details_missing" && payload.needsPayrollReview === true ? ["Bank & tax review", "account_balance"] : Object.hasOwn(COPY, row.type) ? COPY[row.type] : ["Notification", "notifications"];
  const title = typeof payload.jobTitle === "string" ? payload.jobTitle.trim() : "";
  let href = `/notifications#${encodeURIComponent(row.id)}`;
  if (row.type === "payment.refunded") href = "/profile/payments";
  else if (row.type === "payout.adjustment_needed") href = jobId ? `/admin/jobs/${encodeURIComponent(jobId)}` : "/admin/jobs";
  else if (row.type === "payout.details_missing") href = "/profile/payroll";
  else if (row.type.startsWith("payout.")) href = "/earnings";
  else if (row.type.startsWith("licence.")) href = "/profile/trades";
  else if (row.type === "message.received" && identifier(payload.officeSupportThreadId)) href = `/admin/support/${encodeURIComponent(identifier(payload.officeSupportThreadId)!)}`;
  else if (row.type === "message.received" && identifier(payload.supportThreadId)) href = `/support/${encodeURIComponent(identifier(payload.supportThreadId)!)}`;
  else if (row.type === "message.received" && identifier(payload.officeJobId)) href = `/admin/jobs/${encodeURIComponent(identifier(payload.officeJobId)!)}`;
  else if (row.type === "message.received" && threadId) href = `/messages/${encodeURIComponent(threadId)}`;
  else if (row.type === "job.times_added" && jobId) href = `/jobs/${encodeURIComponent(jobId)}/book`;
  else if (row.type === "job.evidence_flagged" && jobId) href = `/jobs/${encodeURIComponent(jobId)}/complete`;
  // One notice can go to the office and a customer or tradie. Only the role-checked
  // office reader chooses this destination, never a query or an event payload flag.
  else if (row.type === "job.cancel_requested" && audience === "office" && jobId) href = `/admin/disputes/${encodeURIComponent(jobId)}`;
  else if (jobId) {
    if (row.type === "job.reschedule_requested" && payload.refreshWindows === true) href = `/jobs/${encodeURIComponent(jobId)}/windows`;
    else if (row.type === "problem_report.created") href = officeProblemJobHref(jobId, payload.reportId, null);
    else if (row.type === "job.release_flagged") href = `/admin/jobs/${encodeURIComponent(jobId)}`;
    else if (row.type === "job.customer_not_home") href = `/admin/jobs/${encodeURIComponent(jobId)}`;
    else if (row.type === "job.materials_over_budget") href = `/admin/jobs/${encodeURIComponent(jobId)}`;
    else if (row.type === "variation.declined_office") href = `/admin/jobs/${encodeURIComponent(jobId)}`;
    else if (row.type === "payment.review_required" || row.type === "variation.requested") href = `/admin/jobs/${encodeURIComponent(jobId)}`;
    else if (row.type === "message.received") href = `/messages/${encodeURIComponent(jobId)}`;
    else if (row.type === "job.paid") href = `/receipts/${encodeURIComponent(jobId)}`;
    else href = `/jobs/${encodeURIComponent(jobId)}`;
  }
  return { id: row.id, line: title ? `${label} · ${title}` : label, icon, href, createdAt: row.createdAt.toISOString(), readAt: row.readAt?.toISOString() ?? null };
}

export async function loadInbox(db: InboxDb, userId: string): Promise<InboxSnapshot> {
  const [rows, unread] = await Promise.all([
    db.notification.findMany({ where: { userId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 8, select: SELECT }),
    db.notification.count({ where: { userId, readAt: null } }),
  ]);
  return { items: rows.map(row => inboxItem(row)), unread };
}

/** Ownership is part of the write predicate; an unknown/foreign id is indistinguishable from an already-read id. */
export async function readInbox(db: InboxDb, userId: string, id: string | null, now = new Date()): Promise<InboxSnapshot> {
  await markInboxRead(db, userId, id, now);
  return loadInbox(db, userId);
}

export async function markInboxRead(db: InboxDb, userId: string, id: string | null, now = new Date()): Promise<void> {
  if (id !== null && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error("Invalid notification id");
  await db.notification.updateMany({ where: { userId, readAt: null, ...(id === null ? { createdAt: { lte: now } } : { id }) }, data: { readAt: now } });
}

/** Full owned inbox; the bell deliberately keeps its separate eight-row limit. */
export async function loadNotificationsPage(db: InboxDb, userId: string, input: unknown, audience: "app" | "office" = "app"): Promise<NotificationsPage> {
  const query = notificationsQuery(input);
  const where = { userId, ...(query.filter === "unread" ? { readAt: null } : {}) };
  const [total, unread] = await Promise.all([
    db.notification.count({ where }), db.notification.count({ where: { userId, readAt: null } }),
  ]);
  const page = Math.min(query.page, Math.max(1, Math.ceil(total / NOTIFICATIONS_PAGE_SIZE)));
  const rows = await db.notification.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * NOTIFICATIONS_PAGE_SIZE, take: NOTIFICATIONS_PAGE_SIZE, select: SELECT });
  return { items: rows.map(row => inboxItem(row, audience)), unread, total, page };
}

/** Read-only presentation copy shared with the owned customer's booked-job updates. */
export { COPY as NOTIFICATION_COPY };
