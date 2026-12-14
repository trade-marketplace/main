import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { localWholeFlow } from "../e2e/support/whole-flow-services";

const app = "http://127.0.0.1:3140";
const database = "postgresql://postgres:postgres@127.0.0.1:54329/lane_d_191";

describe("signed-in CI journey (#567)", () => {
  const [ordinary, job] = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8")
    .split(/^  whole-flow:$/m);

  it("keeps the opt-in and disposable services exclusive to a separate job", () => {
    expect(ordinary).not.toContain("WHOLE_FLOW_E2E_");
    expect(job).toContain("POSTGRES_DB: lane_d_191");
    expect(job).toContain(`WHOLE_FLOW_E2E_DATABASE_URL: ${database}`);
    expect(job).toContain(`WHOLE_FLOW_E2E_APP_URL: ${app}`);
    expect(job).toContain("NEXT_PUBLIC_SUPABASE_URL: http://127.0.0.1:55440");
    expect(job).not.toMatch(/secrets\.|supabase\.co/);
    expect(job).toMatch(/npx prisma migrate deploy[\s\S]*npx prisma db seed[\s\S]*npm run build[\s\S]*npx playwright test --config tests\/e2e\/support\/whole-flow\.config\.ts/);
    expect(job).toContain("steps.journey.outcome == 'failure'");
    expect(job).toContain("path: playwright-report/");
    expect(job).toContain("retention-days: 7");
  });

  it("accepts the dedicated local endpoints", () => {
    expect(() => localWholeFlow(app, database)).not.toThrow();
  });

  it.each([
    ["https://example.test", database],
    ["http://127.0.0.1:3100", database],
    [app, "postgresql://example.test/lane_d_191"],
    [app, "postgresql://127.0.0.1/postgres"],
    [app, database + "?host=example.test"],
    [app, database + "#fragment"],
  ])("rejects unsafe fixture endpoints (%s, %s) before connecting", (url, connection) => {
    expect(() => localWholeFlow(url, connection)).toThrow(/disposable/);
  });
});
