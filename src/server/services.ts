import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";
import { CATEGORIES, type Category } from "@/lib/cards";
import { checkCoverage } from "@/lib/geo/coverage";
import type { ServiceContent, ServiceData } from "@/lib/services";
import { serviceWaitlistInput } from "@/lib/services";
import { suburbKey, type WaitlistResult } from "@/lib/waitlist";
import { getDb } from "@/server/db";
import { loadCoverage } from "@/server/geo/coverage-settings";
import type { ServiceCity } from "@/server/service-cities";

const custom = { name: "Something else", icon: "search", custom: true };
const jobs = (values: [string, string][]) => [...values.map(([name, icon]) => ({ name, icon })), custom];

/** Launch trade configuration (#333). Future office/CMS data can supply this same content contract.
 * Availability is server configuration; public query strings never switch a trade on or off. */
export const SERVICE_CONTENT: Record<Category, ServiceContent> = {
  electrical: { category: "electrical", live: true, heroImage: "/images/services/meter.png", headline: "Electricians", intro: "Licence-checked sparkies. One fixed price. CoC every time.", popularHeading: "Popular electrical jobs", jobs: jobs([
    ["New power point", "electrical_services"], ["Lights & downlights", "light"], ["Heat pump circuit", "heat_pump"], ["Fault finding", "bolt"], ["EV charger", "ev_charger"], ["Switchboard upgrade", "electric_meter"], ["Rewire a room", "outlet"],
  ]) },
  plumbing: { category: "plumbing", live: true, heroImage: "/images/services/pipe.png", headline: "Plumbers", intro: "Plumbing jobs. One fixed price. Someone local sorts it.", popularHeading: "Popular plumbing jobs", jobs: jobs([
    ["Leaking tap", "water_drop"], ["Blocked drain", "plumbing"], ["Replace a toilet", "bathroom"], ["New kitchen tap", "water"], ["Hot water problem", "water_heater"], ["Leaking pipe", "plumbing"], ["Shower repairs", "shower"],
  ]) },
  gas: { category: "gas", live: true, headline: "Gas fitters", intro: "Gas fitting jobs. One fixed price. Someone local sorts it.", popularHeading: "Popular gas fitting jobs", jobs: jobs([
    ["Gas hob installation", "skillet"], ["Gas hot water", "water_heater"], ["Gas heater servicing", "local_fire_department"], ["Gas appliance connection", "valve"],
  ]) },
  construction: { category: "construction", live: true, heroImage: "/images/services/gun.png", headline: "Builders", intro: "Building jobs. One fixed price. Someone local sorts it.", popularHeading: "Popular building jobs", jobs: jobs([
    ["Fix a fence", "fence"], ["Hang a door", "door_front"], ["Deck repairs", "deck"], ["Replace weatherboards", "home_repair_service"], ["Repair steps", "stairs"], ["Fit shelves", "shelves"], ["Fix a gate", "fence"],
  ]) },
  other: { category: "other", live: true, headline: "Anything else", intro: "Moving, cleaning, gardening, assembly. Any kind of labour. One fixed price.", popularHeading: "Popular jobs", jobs: jobs([
    ["Move a couch", "weekend"], ["Cleaning", "cleaning_services"], ["Gardening", "yard"], ["Furniture assembly", "handyman"], ["Rubbish removal", "delete"], ["Help with a move", "local_shipping"], ["General labour", "construction"],
  ]) },
};

type AvailabilityStore = Partial<Pick<PrismaClient, "settings">>;
/** Public entry points share the office's current launch-trade availability. */
export async function enabledServiceCategories(db: AvailabilityStore | null = process.env.DATABASE_URL?.trim() ? getDb() : null): Promise<readonly Category[]> {
  if (!db?.settings) return CATEGORIES;
  try {
    const settings = await db.settings.findUnique({ where: { id: 1 }, select: { enabledTrades: true } });
    return settings ? CATEGORIES.filter(category => settings.enabledTrades.includes(tradeValue(category))) : CATEGORIES;
  } catch {
    // Fail open: a database hiccup must never make every trade look "Coming soon". Posting still checks for real.
    console.error("Trade availability unavailable.");
    return CATEGORIES;
  }
}
type ServiceStore = Pick<PrismaClient, "review" | "job"> & AvailabilityStore;
export async function loadService(
  category: Category,
  db: ServiceStore | null = process.env.DATABASE_URL?.trim() ? getDb() : null,
  city?: ServiceCity,
): Promise<ServiceData> {
  const coverage = await loadCoverage();
  const content = SERVICE_CONTENT[category];
  const live = content.live && (!city || checkCoverage(coverage, city.centre).status === "inside")
    && (await enabledServiceCategories(db)).includes(category);
  const data: ServiceData = { ...content, live, coverage, reviews: [] };
  if (city) {
    const suburbs = Object.entries(city.suburbs)
      .filter(([, point]) => live && checkCoverage(coverage, point).status === "inside")
      .map(([name]) => name);
    data.city = { name: city.name, slug: city.slug, centre: city.centre, suburbs, completedJobs: null };
  }
  if (!db || !live) return data;

  const job = { category: tradeValue(category), ...(city && { city: { equals: city.name, mode: "insensitive" as const } }) };
  if (data.city) {
    try {
      data.city.completedJobs = await db.job.count({ where: { ...job, status: "COMPLETED" } });
    } catch {
      // Omit the statistic rather than reporting zero when the count failed.
      console.error("Local job count unavailable.");
    }
  }
  try {
    const reviews = await db.review.findMany({
      where: { hiddenAt: null, comment: { not: null }, job },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 3,
      select: { id: true, rating: true, comment: true, reviewer: { select: { firstName: true } } },
    });
    data.reviews = reviews.filter((r) => r.comment?.trim()).map((r) => ({ id: r.id, rating: r.rating, comment: r.comment!, name: r.reviewer.firstName }));
  } catch {
    console.error("Service reviews unavailable.");
    data.reviewsUnavailable = true;
  }
  return data;
}

function tradeValue(category: Category) {
  return ({ electrical: "ELECTRICAL", plumbing: "PLUMBING", gas: "GAS", construction: "CONSTRUCTION", other: "OTHER" } as const)[category];
}

export type ServiceWaitlistStore = Pick<PrismaClient, "serviceWaitlistEntry">;
export async function saveServiceWaitlist(input: unknown, database: () => ServiceWaitlistStore | null = () => process.env.DATABASE_URL?.trim() ? getDb() : null): Promise<WaitlistResult> {
  const parsed = serviceWaitlistInput.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { status: "error", ...(field === "email" || field === "suburb" ? { field } : {}) };
  }
  try {
    const db = database();
    if (!db) return { status: "error" };
    const { trade, ...details } = parsed.data;
    await db.serviceWaitlistEntry.create({ data: { ...details, suburbKey: suburbKey(details.suburb), trade: tradeValue(trade) } });
    return { status: "joined" };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return { status: "already-on-list" };
    console.error("Service waitlist could not be saved.");
    return { status: "error" };
  }
}
