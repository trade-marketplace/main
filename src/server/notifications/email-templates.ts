import "server-only";

import { z } from "zod";

import { jobNumber, money } from "@/lib/office-job";
import { TRADE_LABELS } from "@/lib/office-jobs";
import type { TokenMode } from "@/server/brand-colours";

import { renderEmail, type EmailContent, type NotificationEmail } from "./email-layout";
import type { NotificationEvent } from "./events";

export type { NotificationEmail } from "./email-layout";

// A template consumes fresh, authorised facts, never the raw event payload. In particular the
// destination is chosen here, and there is no common job object containing both sides' money.
const recipient = { to: z.email() };
const job = { ...recipient, jobId: z.uuid(), jobNumber: z.int().positive() };
const title = z.string().trim().min(1).max(200);
const cents = z.int().nonnegative();
const participant = z.enum(["customer", "trade"]);
const licence = z.strictObject({ ...recipient, trade: z.enum(["ELECTRICAL", "PLUMBING", "GAS", "CONSTRUCTION"]) });

function template<S extends z.ZodType<{ to: string }>>(schema: S, copy: (value: z.output<S>) => EmailContent) {
  return { schema, render(input: unknown) {
    const value = schema.parse(input);
    return renderEmail(value.to, copy(value));
  } };
}

function jobUpdate(mode: TokenMode, heading: string, body: string, button = "View job", suffix = "") {
  return template(z.strictObject(job), value => ({
    mode, heading, body, button, subject: `${heading} · ${jobNumber(value.jobNumber)}`,
    path: `${mode === "office" ? "/admin" : ""}/jobs/${value.jobId}${suffix}`,
  }));
}

function sharedUpdate(heading: string, body: string) {
  return template(z.strictObject({ ...job, mode: participant }), value => ({
    mode: value.mode, heading, body, button: "View job", subject: `${heading} · ${jobNumber(value.jobNumber)}`,
    path: `/jobs/${value.jobId}`,
  }));
}

function accountUpdate(mode: TokenMode, heading: string, body: string, button: string, path: string) {
  return template(z.strictObject(recipient), () => ({ mode, heading, body, button, path }));
}

// G05 also covers account emails. Supabase owns delivery and token generation.
function confirmation(kind: "email" | "recovery") {
  return template(z.strictObject({ ...recipient, tokenHash: z.string().min(1).max(2048) }), value => {
    const verify = kind === "email";
    const query = new URLSearchParams({ next: "/", token_hash: value.tokenHash, type: kind });
    return {
      mode: "customer", heading: verify ? "Confirm your email" : "Reset your password",
      body: verify ? "Tap below to confirm your email for Trade Marketplace." : "Choose a new password. If you didn’t ask for this, you can safely ignore this email.",
      button: verify ? "Confirm email" : "Reset password", path: `/${verify ? "verify" : "recovery"}/confirm?${query}`,
    };
  });
}

const templates = {
  "account.welcome": template(z.strictObject({ ...recipient, mode: participant }), ({ mode }) => mode === "trade"
    ? { mode, heading: "Welcome to Trade Marketplace", body: "Set up your profile to find jobs near you.", button: "Set up my profile", path: "/profile" }
    : { mode, heading: "Welcome to Trade Marketplace", body: "What needs doing? Post any job free.", button: "Post a job", path: "/jobs/new" }),
  "account.verify": confirmation("email"),
  "account.reset": confirmation("recovery"),

  "job.evidence_flagged": jobUpdate("trade", "Fix and resend", "Check the office’s note and send your evidence again.", "Check evidence", "/complete"),
  "problem_report.created": jobUpdate("office", "Problem reported", "A customer needs help with a job."),
  "message.received": template(z.strictObject({ ...recipient, mode: z.enum(["customer", "trade", "office"]), count: z.int().positive() }), ({ mode, count }) => ({
    mode, heading: count === 1 ? "New message" : `${count} new messages`, body: "Sign in to read and reply.",
    button: "View messages", path: mode === "office" ? "/admin/notifications" : "/notifications",
  })),
  // Job posting alerts go to eligible tradies for estimates. The customer's queued confirmation
  // has its own immutable renderer (post-confirmation-template.ts).
  "job.posted": jobUpdate("trade", "Can you estimate this job?", "Check the details and photos to send an estimate.", "See the job"),
  "job.details_updated": jobUpdate("trade", "Job updated", "The customer changed the job details. Check your estimate."),
  "job.priced": template(z.strictObject({ ...job, title, priceCents: cents }), value => ({
    mode: "customer", heading: "Your price is ready", hero: money(value.priceCents),
    subject: `Your price is ready · ${value.title} · ${money(value.priceCents)}`,
    body: `Fixed price for ${value.title}, incl. GST. Saying no is free.`,
    button: "See your price", path: `/jobs/${value.jobId}`,
  })),
  "job.price_reminder": jobUpdate("customer", "Your price is still waiting", "Have a look and let us know. Saying no is free.", "See your price"),
  "job.price_expired": jobUpdate("customer", "Your price closed", "Check your job for the next steps."),
  // All amounts are supplied by the receipt. Never compute GST or promise an attachment here.
  "job.paid": template(z.strictObject({ ...job, subtotalCents: cents, gstCents: cents, totalCents: cents }), value => ({
    mode: "customer", heading: "Paid. You’re booked.", subject: `Paid. You’re booked. · Receipt ${jobNumber(value.jobNumber)}`,
    body: `We’re finding someone local. Fixed price ${money(value.subtotalCents)} · GST ${money(value.gstCents)} · Total ${money(value.totalCents)}`,
    button: "View my job", path: `/jobs/${value.jobId}`,
  })),
  "job.claimed": template(z.strictObject({ ...job, mode: participant }), value => ({
    mode: value.mode, path: `/jobs/${value.jobId}`, button: "View my job",
    heading: value.mode === "customer" ? "Tradie confirmed" : "It’s yours.",
    body: value.mode === "customer" ? "Someone local has taken your job. We’ll let you know when the time is booked." : "Choose a time to book the job.",
  })),
  "job.released": jobUpdate("customer", "Finding another tradie", "Your tradie can’t make it. We’re finding someone else."),
  "job.release_flagged": jobUpdate("office", "Job handed back", "A tradie handed back a job that was booked soon, or for a second time."),
  "job.times_added": jobUpdate("trade", "New times added", "The customer added times for the job.", "Book a time", "/book"),
  "job.window_booked": sharedUpdate("Time booked", "Check the date and time on the job."),
  "job.on_my_way": jobUpdate("customer", "On the way", "Your tradie is on the way."),
  "job.customer_not_home": jobUpdate("office", "Customer not home", "The tradie arrived and couldn’t reach the customer."),
  "job.running_late": jobUpdate("customer", "Running late", "Your tradie is running late. Check your job for the latest update."),
  "job.reschedule_requested": jobUpdate("customer", "New time requested", "Let your tradie know when you’re free.", "Add times", "/windows"),
  "payment.review_required": jobUpdate("office", "Payment needs review", "Check the payment against the job."),
  "payment.refunded": accountUpdate("customer", "Refund on its way", "You can check the refund in your payment history.", "View payments", "/profile/payments"),
  "variation.requested": jobUpdate("office", "Extra work requested", "Check the request and set a price."),
  "variation.priced": template(z.strictObject({ ...job, priceCents: cents }), value => ({
    mode: "customer", heading: "Extra work needs your OK", hero: money(value.priceCents), path: `/jobs/${value.jobId}`,
    body: "Check what’s needed and the extra price, incl. GST, before you decide.", button: "Check extra work",
  })),
  "variation.reminder": jobUpdate("customer", "Extra work still needs your OK", "Check what’s needed and let us know.", "Check extra work"),
  "variation.approved": jobUpdate("trade", "Extra work approved", "The customer approved the extra work."),
  "variation.declined": jobUpdate("trade", "Extra work declined", "The customer said no to the extra work."),
  "variation.declined_office": jobUpdate("office", "Extra work declined", "The customer declined the extra work."),
  "job.materials_over_budget": jobUpdate("office", "Materials over budget", "Check the materials receipt for this job."),
  "job.submitted": template(z.strictObject({ ...job, title, firstName: z.string().trim().min(1).max(100), autoReleaseHours: z.int().positive() }), value => ({
    mode: "customer", heading: `${value.firstName}’s finished.`, subject: `${value.firstName}’s finished. All good? · Please check within ${value.autoReleaseHours} hours`,
    body: `Have a look and let us know it’s all sorted. If we don’t hear back in ${value.autoReleaseHours} hours, we’ll mark it done.`,
    button: "Check & rate", path: `/jobs/${value.jobId}`,
  })),
  "job.signed_off": jobUpdate("trade", "All sorted", "The customer signed off your job."),
  "job.auto_completed": sharedUpdate("Job completed", "The time to check the work has passed. We’ve marked the job done."),
  "job.cancel_requested": template(z.strictObject({ ...job, mode: z.enum(["office", "trade"]) }), value => ({
    mode: value.mode, heading: "Cancellation requested", body: "The customer asked to cancel this job. It needs an office check.",
    button: "View job", path: `${value.mode === "office" ? "/admin" : ""}/jobs/${value.jobId}`,
  })),
  "job.cancelled": sharedUpdate("Job cancelled", "The job has been cancelled. Check the details in the app."),
  "job.reinstated": sharedUpdate("Job reopened", "The office reopened this job. Check the details in the app."),
  "job.status_overridden": sharedUpdate("Job updated", "The office changed the status of this job."),
  "payout.queued": accountUpdate("trade", "Payout queued", "Your pay is queued for payroll.", "View earnings", "/earnings"),
  "payout.details_missing": accountUpdate("trade", "Check your bank and tax details", "We need your details before payroll can pay you.", "Check details", "/profile/payroll"),
  "payout.paid": accountUpdate("trade", "You’ve been paid", "Check your earnings for the payment details.", "View earnings", "/earnings"),
  "payout.adjustment_needed": jobUpdate("office", "Payroll adjustment needed", "Check a refund on a job already sent to payroll."),
  "bounty.available": jobUpdate("trade", "Quote bounty available", "There’s a job near you that needs a quick look.", "See the job"),
  "job.ready_to_claim": template(z.strictObject({ ...job, title, suburb: z.string().trim().min(1).max(100), distance: z.string().regex(/^(?:<1|\d{1,4}(?:\.\d)?) km$/), earnCents: cents }), value => ({
    mode: "trade", heading: "New job near you", subject: `New job near you · ${value.title} · ${value.distance} · You earn ${money(value.earnCents)}`,
    body: `${value.title} · ${value.suburb} · ${value.distance}. You earn ${money(value.earnCents)}. First in gets it.`,
    button: "See the job", path: `/jobs/${value.jobId}`,
  })),
  "bounty.expired": jobUpdate("office", "Bounty expired", "The quote bounty ran out of time."),
  "job.unclaimed": jobUpdate("office", "Job still waiting", "No one has taken this paid job yet."),
  "review.reminder": jobUpdate("customer", "How did it go?", "Let us know how your tradie did.", "Leave a review"),
  "crew.invited": jobUpdate("trade", "Crew invitation", "You’ve been invited to join a crew.", "See the job"),
  "licence.verified": template(licence, value => ({
    mode: "trade", heading: "You’re good to go.", subject: `Your licence is checked · ${TRADE_LABELS[value.trade]} · you can claim jobs now`,
    body: `We’ve checked your ${TRADE_LABELS[value.trade]} licence. You can now claim ${TRADE_LABELS[value.trade].toLocaleLowerCase("en-NZ")} jobs.`,
    button: "Find work", path: "/jobs",
  })),
  "licence.rejected": template(licence, value => ({
    mode: "trade", heading: "Check your licence", body: `We couldn’t verify your ${TRADE_LABELS[value.trade]} licence. Check the details and try again.`,
    button: "Check licence", path: "/profile/trades",
  })),
  "licence.expiring": template(licence, value => ({
    mode: "trade", heading: "Your licence is expiring", body: `Update your ${TRADE_LABELS[value.trade]} licence before it expires.`,
    button: "Update licence", path: "/profile/trades",
  })),
} satisfies Record<NotificationEvent | "account.welcome" | "account.verify" | "account.reset", unknown>;

export type EmailTemplate = keyof typeof templates;
export type NotificationEmailFacts = { [E in EmailTemplate]: z.input<(typeof templates)[E]["schema"]> };

// The scheduler's three opt-in types stay separate from the full catalogue. A renderer does not enable delivery.
export type NotificationEmailEvent = "job.priced" | "job.submitted" | "licence.verified";

export function notificationEmail<E extends EmailTemplate>(event: E, facts: NotificationEmailFacts[E]): NotificationEmail {
  return templates[event].render(facts);
}
