import { describe, expect, it, vi } from "vitest";

import { searchSuggestionHref } from "@/lib/global-search";
import { globalSearch } from "@/server/global-search";
import type { PrismaClient } from "@/generated/prisma/client";

const customer = { role: "CUSTOMER", userId: "owner" } as const;
const trade = { role: "TRADIE", userId: "worker" } as const;
const job = {
  id: "mine", jobNumber: 1005, title: "Sub wiring", customerId: "owner", workerId: "worker", status: "ASSIGNED",
  addressLine1: "Private address", priceCents: 1234, estimate: "Private estimate",
};
const findMany = vi.fn(async () => [
  job, { ...job, customerId: "other", workerId: "other", id: "theirs" },
  { ...job, customerId: "other", workerId: null, id: "board", status: "BOOKABLE" },
]);
const db = { job: { findMany } } as unknown as Pick<PrismaClient, "job">;

describe("global search", () => {
  it("carries only bounded My jobs filters into customer job suggestions", () => {
    const result = { title: job.title, jobNumber: job.jobNumber, href: "/jobs/mine" };
    const list = "/dashboard?tab=done&q=tap%20%26%20sink&page=2&next=https://foreign.test";
    const url = new URL(searchSuggestionHref(result, true, list), "https://customer.test");
    expect(url.pathname).toBe(result.href);
    expect([...url.searchParams]).toEqual([["from", "/dashboard?tab=done&q=tap+%26+sink&page=2"]]);
    expect(searchSuggestionHref(result, true, "/dashboard")).toBe("/jobs/mine?from=%2Fdashboard");
    expect(searchSuggestionHref(result, true, "/messages?q=private")).toBe(result.href);
    expect(searchSuggestionHref(result, false, list)).toBe(result.href);
    const help = { title: "Posting a job", href: "/help/posting-a-job" };
    expect(searchSuggestionHref(help, true, list)).toBe(help.href);
  });

  it("carries only My work columns and the Quotes tab into tradie job suggestions", () => {
    const result = { title: job.title, jobNumber: job.jobNumber, href: "/jobs/mine" };
    for (const list of ["/dashboard?column=on-now", "/dashboard?tab=quotes&column=waiting-sign-off"]) {
      const url = new URL(searchSuggestionHref(result, false, list + "&q=private&page=2"), "https://work.test");
      expect(url.pathname).toBe(result.href);
      expect([...url.searchParams]).toEqual([["from", list]]);
    }
    expect(searchSuggestionHref(result, false, "/dashboard?column=invalid")).toBe(result.href);
    expect(searchSuggestionHref(result, false, "/messages?column=on-now")).toBe(result.href);
    const help = { title: "Posting a job", href: "/help/posting-a-job" };
    expect(searchSuggestionHref(help, false, "/dashboard?column=done")).toBe(help.href);
  });

  it("restricts suggestions to each viewer and to a minimal label and destination", async () => {
    for (const viewer of [customer, trade]) {
      const items = await globalSearch(db, viewer, " TM-01005 ");
      expect(items).toEqual([{ title: "Sub wiring", jobNumber: 1005, href: "/jobs/mine" }]);
      expect(findMany).toHaveBeenLastCalledWith(expect.objectContaining({
        where: expect.objectContaining({
          ...(viewer.role === "CUSTOMER" ? { customerId: "owner" } : { workerId: "worker" }),
          OR: expect.arrayContaining([{ jobNumber: 1005 }]),
        }),
        take: 4,
      }));
    }
  });

  it("matches published help and scopes literal job search, including wildcards", async () => {
    findMany.mockResolvedValueOnce([]);
    const help = await globalSearch(db, customer, "Posting a job");
    expect(help[0]).toEqual({ title: "Posting a job", href: "/help/posting-a-job" });
    expect(help.length).toBeLessThanOrEqual(3);
    findMany.mockResolvedValueOnce([]);
    expect(await globalSearch(db, customer, "Zz%_")).toEqual([]);
    expect(findMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { customerId: "owner", OR: [{ title: { contains: "Zz\\%\\_", mode: "insensitive" } }] },
    }));
  });

  it("does not read the database for empty, malformed or unauthorized requests", async () => {
    findMany.mockClear();
    for (const input of ["", "   ", "\0", "a".repeat(101), {}, 2]) expect(await globalSearch(db, customer, input)).toEqual([]);
    expect(await globalSearch(db, { ...customer, userId: "" }, "job")).toEqual([]);
    expect(await globalSearch(db, { ...trade, role: "ADMIN" }, "job")).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });
});
