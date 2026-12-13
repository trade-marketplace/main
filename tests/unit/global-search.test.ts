import { describe, expect, it, vi } from "vitest";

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
