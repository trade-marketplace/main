import { describe, expect, it } from "vitest";
import { evaluateMobileReport } from "../../scripts/ci/mobile-budgets.mjs";

function report(script = 160000, image = 10000, lcp = 2000, cls = 0, font = 225000) {
  return {
    configSettings: { formFactor: "mobile" },
    audits: {
      "resource-summary": { details: { items: [
        { resourceType: "font", transferSize: font }, { resourceType: "script", transferSize: script }, { resourceType: "image", transferSize: image },
      ] } },
      "largest-contentful-paint": { numericValue: lcp },
      "cumulative-layout-shift": { numericValue: cls },
    },
  };
}

describe("mobile Lighthouse budgets", () => {
  it.each(["landing", "board", "job"])("accepts a complete, fast %s navigation", page => {
    expect(evaluateMobileReport(page, report())).toMatchObject({ failures: [], warnings: [] });
  });

  it("gates on route-specific bytes and CLS and reports missed design targets", () => {
    expect(evaluateMobileReport("job", report(280 * 1024, 25 * 1024, 2500, 0.1)).failures).toHaveLength(3);
    const board = evaluateMobileReport("board", report(260 * 1024, 25 * 1024, 2500, 0.099));
    expect(evaluateMobileReport("landing", report(160000, 10000, 2000, 0, 622000)).failures)
      .toEqual(["font transfer exceeds 230 KiB"]);
    expect(board.failures).toEqual([]);
    expect(board.warnings).toHaveLength(2);
  });

  it("refuses missing metrics, wrong devices, runtime failures and empty resource loads", () => {
    for (const invalid of [{}, { ...report(), runtimeError: { code: "NO_FCP" } },
      { ...report(), configSettings: { formFactor: "desktop" } }, report(0), report(12345, 0), report(1, 1, NaN)]) {
      expect(() => evaluateMobileReport("landing", invalid)).toThrow();
    }
  });
});
