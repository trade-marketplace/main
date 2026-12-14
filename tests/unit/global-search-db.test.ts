import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { globalSearch } from "@/server/global-search";
import { testDatabaseUrl, useTestSchema } from "../support/test-db";

describe.skipIf(!testDatabaseUrl)("global search authorization", () => {
  const schema = useTestSchema(import.meta.filename);

  async function person(role: "CUSTOMER" | "TRADIE") {
    const userId = randomUUID();
    await schema.db.$executeRaw`INSERT INTO auth.users(id) VALUES (${userId}::uuid)`;
    await schema.db.profile.create({ data: { id: userId, role, firstName: "Alex", lastName: "Worker", email: `${userId}@example.test` } });
    return { userId, role };
  }

  it("does not suggest other people's jobs, the open board or a reassigned job", async () => {
    const customer = await person("CUSTOMER"), other = await person("CUSTOMER");
    const worker = await person("TRADIE"), replacement = await person("TRADIE");
    const details = { category: "OTHER", description: "Private job", addressLine1: "Private street", suburb: "Windsor", city: "Invercargill" } as const;
    const job = await schema.db.job.create({ data: {
      ...details, customerId: customer.userId, title: "Rewiring 021 555 1234", workerId: worker.userId, status: "ASSIGNED", priceCents: 12345,
    } });
    await schema.db.job.create({ data: { ...details, customerId: other.userId, title: "Rewiring board job", status: "BOOKABLE", priceCents: 5000 } });
    for (const viewer of [customer, worker]) {
      const results = await globalSearch(schema.db, viewer, "REWIRING");
      expect(results.filter(item => item.jobNumber).map(item => item.href)).toEqual([`/jobs/${job.id}`]);
      expect(JSON.stringify(results)).not.toMatch(/021 555|Private street|priceCents|workerId|customerId|board job/);
      expect((await globalSearch(schema.db, viewer, `TM-${job.jobNumber}`))[0].href).toBe(`/jobs/${job.id}`);
      expect((await globalSearch(schema.db, viewer, "%")).filter(item => item.jobNumber)).toEqual([]);
    }
    await schema.db.job.update({ where: { id: job.id }, data: { workerId: replacement.userId } });
    expect(await globalSearch(schema.db, worker, `TM-${job.jobNumber}`)).toEqual([]);
    expect(await globalSearch(schema.db, other, `TM-${job.jobNumber}`)).toEqual([]);
  });
});
