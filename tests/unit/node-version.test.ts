import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const root = new URL("../../", import.meta.url);
const read = (file: string) => readFileSync(new URL(file, root), "utf8");

describe("Node version pin", () => {
  const engines: string = JSON.parse(read("package.json")).engines.node;
  const nvmMajor = Number(read(".nvmrc").trim());
  const [, major, minor, max] = /^>=(\d+)\.(\d+) <(\d+)$/.exec(engines) ?? [];

  it("pins the same major version in .nvmrc and package.json engines", () => {
    expect(Number(major)).toBe(nvmMajor);
    expect(Number(max)).toBe(nvmMajor + 1);
  });

  it("excludes Node 22.17.x, which fails to collect the Playwright suite (#391)", () => {
    expect(Number(minor)).toBeGreaterThanOrEqual(18);
    expect(JSON.parse(read("package-lock.json")).packages[""].engines.node).toBe(engines);
  });

  it("makes npm refuse to install on a different Node version", () => {
    expect(read(".npmrc")).toMatch(/^engine-strict=true$/m);
  });

  it("is running the pinned version", () => {
    const [runningMajor, runningMinor] = process.versions.node.split(".").map(Number);
    expect(runningMajor).toBe(nvmMajor);
    expect(runningMinor).toBeGreaterThanOrEqual(Number(minor));
  });
});
