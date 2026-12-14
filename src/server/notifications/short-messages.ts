import "server-only";

import { z } from "zod";
import { SITE_NAME, SITE_URL } from "@/lib/metadata";

// G06 is copy only. SMS is off at launch (#63). Keep names, amounts, message contents and
// authentication secrets off lock screens. Account actions still require the original email.
const account = {
  welcome: ["Welcome to Trade Marketplace. Let's get you set up.", "/profile"],
  verify: ["Check your inbox to confirm your email.", "/verify"],
  reset: ["Check your inbox for your password reset link. Don't share it.", "/recovery"],
  "message.received": ["You've got a new message.", "/messages"],
} as const;

const customer = {
  "job.priced": ["Your price is ready. Have a look.", "job"],
  "job.paid": ["Payment received. See your payments.", "/profile/payments"],
  "job.claimed": ["A tradie has taken your job. See the details.", "job"],
  "variation.priced": ["Extra work needs your OK. Check the price first.", "job"],
  "job.submitted": ["Your tradie's finished. Please check the job.", "job"],
  "review.reminder": ["How did it go? Leave a review.", "job"],
  "job.cancelled": ["Your job has been cancelled. See the details.", "job"],
} as const;

const trade = {
  "job.ready_to_claim": ["New job near you. Have a look.", "board"],
  "estimate.requested": ["Can you estimate this job?", "board"],
  "job.claimed_by_you": ["It's yours. Check the job details.", "job"],
  "job.signed_off": ["All sorted. The customer signed off your job.", "job"],
  "payout.paid": ["You've been paid. Check your earnings.", "/earnings"],
  "licence.verified": ["Your licence is checked.", "/profile/trades"],
  "licence.rejected": ["Check your licence details and try again.", "/profile/trades"],
  "licence.expiring": ["Your licence expires soon. Update it here.", "/profile/trades"],
} as const;

const templates = { ...account, ...customer, ...trade };
type ShortMessageTemplate = keyof typeof templates;
export const shortMessageGroups = {
  account: Object.keys(account) as (keyof typeof account)[],
  customer: Object.keys(customer) as (keyof typeof customer)[],
  trade: Object.keys(trade) as (keyof typeof trade)[],
};

// Use real short first-party collection routes for texts. Push can open the exact job after
// the app verifies access. Only a UUID can be interpolated, never a supplied URL.
export function shortMessage(template: ShortMessageTemplate, jobId?: string) {
  const [body, destination] = templates[template];
  const path = destination === "job" ? "/dashboard" : destination === "board" ? "/jobs" : destination;
  const href = destination === "job" || destination === "board" ? `/jobs/${z.uuid().parse(jobId)}` : destination;
  const text = `${body} ${new URL(path, SITE_URL).href}`;
  return { sms: { sender: "TradeMkt", text }, push: { title: SITE_NAME, body, href } };
}
