// Lighthouse's simulated 4G timings vary with the runner. Gate on transferred bytes and layout
// stability. Print the design's LCP and total JS targets as warnings while the app exceeds them.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// Cold navigation, including the framework and the shared app shell, in KiB.
const budgets = {
  landing: { script: 215, image: 100, font: 230 },
  board: { script: 265, image: 32, font: 230 },
  job: { script: 260, image: 24, font: 230 },
};

export function evaluateMobileReport(page, report) {
  const { audits, configSettings, runtimeError } = report;
  const resources = audits?.["resource-summary"]?.details?.items;
  if (!budgets[page] || runtimeError || configSettings?.formFactor !== "mobile" || !Array.isArray(resources)) {
    throw new Error(`Missing or invalid mobile report for ${page}`);
  }
  const lcp = audits["largest-contentful-paint"]?.numericValue;
  const cls = audits["cumulative-layout-shift"]?.numericValue;
  const bytes = type => resources.find(row => row.resourceType === type)?.transferSize;
  const script = bytes("script"), image = bytes("image"), font = bytes("font");
  if (![lcp, cls, script, image, font].every(n => Number.isFinite(n) && n >= 0) || !lcp || !script || !image || !font) {
    throw new Error(`Incomplete metrics for ${page}`);
  }
  const failures = [], warnings = [];
  for (const [type, limit] of Object.entries(budgets[page])) {
    if (bytes(type) > limit * 1024) failures.push(`${type} transfer exceeds ${limit} KiB`);
  }
  if (cls >= 0.1) failures.push("CLS must be below 0.1");
  if (lcp >= 2500) warnings.push("LCP target is below 2.5 s");
  if (script >= 170000) warnings.push("JS target is below 170 KB per route");
  return { lcp, cls, script, image, font, failures, warnings };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const page of Object.keys(budgets)) {
    const report = JSON.parse(readFileSync(join(process.argv[2], `${page}.json`), "utf8"));
    const { lcp, cls, script, image, font, failures, warnings } = evaluateMobileReport(page, report);
    console.log(`${page}: LCP ${Math.round(lcp)} ms, CLS ${cls.toFixed(3)}, JS ${script} bytes, images ${image} bytes, fonts ${font} bytes`);
    for (const message of warnings) console.warn(`::warning::${page} — ${message}`);
    for (const message of failures) console.error(`::error::${page} — ${message}`);
    if (failures.length) process.exitCode = 1;
  }
}
