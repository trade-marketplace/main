import { describe, expect, it, vi } from "vitest";

import { CATEGORIES } from "@/lib/cards";
import { INVERCARGILL_COVERAGE } from "@/lib/geo/coverage";
import { serviceStructuredData } from "@/lib/seo";
import { loadCoverage } from "@/server/geo/coverage-settings";
import { coveredCities, SERVICE_CITIES } from "@/server/service-cities";
import { loadService } from "@/server/services";

vi.mock("@/server/geo/coverage-settings", () => ({ loadCoverage: vi.fn(async () => INVERCARGILL_COVERAGE) }));

const city = (slug: string) => SERVICE_CITIES.find(item => item.slug === slug)!;

function store(enabledTrades = ["ELECTRICAL"]) {
  const count = vi.fn().mockResolvedValue(14);
  const findMany = vi.fn().mockResolvedValue([]);
  const db = {
    settings: { findUnique: vi.fn().mockResolvedValue({ enabledTrades }) },
    review: { findMany }, job: { count },
  } as unknown as Parameters<typeof loadService>[1];
  return { db, count, findMany };
}

describe("public service locations", () => {
  it.each(CATEGORIES)("uses the current area for %s, with no invented local stats", async trade => {
    const data = await loadService(trade, null, city("invercargill"));
    expect(data.live).toBe(true);
    expect(data.city).toMatchObject({ completedJobs: null, suburbs: ["Gladstone", "Waikiwi", "Windsor"] });
    expect((await loadService(trade, null, city("dunedin"))).live).toBe(false);
  });

  it("scopes counts, visible reviews and search metadata to the requested trade and place", async () => {
    const { db, count, findMany } = store();
    const data = await loadService("electrical", db, city("gore"));
    expect(data.city?.completedJobs).toBe(14);
    const job = { category: "ELECTRICAL", city: { equals: "Gore", mode: "insensitive" } };
    expect(count).toHaveBeenCalledExactlyOnceWith({ where: { ...job, status: "COMPLETED" } });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { hiddenAt: null, comment: { not: null }, job } }));
    expect(serviceStructuredData(data)).toMatchObject({
      areaServed: { name: "Gore" }, name: "Electricians in Gore", url: "https://trademarketplace.nz/electrical/gore",
    });
  });

  it("honours a reduced radius, including suburbs outside it, and a changed office centre", async () => {
    const small = { ...INVERCARGILL_COVERAGE, radiusKm: 1 };
    vi.mocked(loadCoverage).mockResolvedValueOnce(small);
    expect((await loadService("other", null, city("invercargill"))).city?.suburbs).toEqual([]);
    const moved = { ...small, centre: city("dunedin").centre };
    expect(coveredCities(moved).map(c => c.slug)).toEqual(["dunedin"]);
    vi.mocked(loadCoverage).mockResolvedValueOnce(moved);
    expect((await loadService("other", null, city("dunedin"))).live).toBe(true);
  });

  it("never loads stats or reviews for a disabled trade or a city outside coverage", async () => {
    const { db, count, findMany } = store();
    expect((await loadService("other", db, city("invercargill"))).live).toBe(false);
    expect((await loadService("electrical", db, city("dunedin"))).live).toBe(false);
    expect(count).not.toHaveBeenCalled();
    expect(findMany).not.toHaveBeenCalled();
  });

  it("keeps reviews available when the count is unavailable and distinguishes a real zero", async () => {
    const { db, count } = store();
    count.mockRejectedValueOnce(new Error("private failure")).mockResolvedValueOnce(0);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const data = await loadService("electrical", db, city("bluff"));
      expect(data.city?.completedJobs).toBeNull();
      expect(data.reviewsUnavailable).toBeUndefined();
      expect(log).toHaveBeenCalledExactlyOnceWith("Local job count unavailable.");
      expect((await loadService("electrical", db, city("bluff"))).city?.completedJobs).toBe(0);
    } finally { log.mockRestore(); }
  });
});
