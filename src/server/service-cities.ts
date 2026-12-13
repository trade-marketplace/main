import "server-only";

import { checkCoverage, INVERCARGILL_COVERAGE, type Coverage } from "@/lib/geo/coverage";
import type { Point } from "@/lib/geo/distance";

export type ServiceCity = {
  slug: string;
  name: string;
  centre: Point;
  suburbs: Record<string, Point>;
};

// Public place names and approximate centres, never addresses from a job. These
// points are coverage hints only. Posting still checks the customer's address.
export const SERVICE_CITIES: ServiceCity[] = [
  {
    slug: "invercargill", name: "Invercargill", centre: INVERCARGILL_COVERAGE.centre,
    suburbs: {
      Gladstone: { lat: -46.392, lng: 168.355 },
      Waikiwi: { lat: -46.38, lng: 168.35 },
      Windsor: { lat: -46.391, lng: 168.367 },
    },
  },
  {
    slug: "bluff", name: "Bluff", centre: { lat: -46.6, lng: 168.3333 },
    suburbs: { Bluff: { lat: -46.599, lng: 168.345 } },
  },
  {
    slug: "gore", name: "Gore", centre: { lat: -46.0983, lng: 168.9446 },
    suburbs: { "East Gore": { lat: -46.096, lng: 168.958 } },
  },
  {
    slug: "dunedin", name: "Dunedin", centre: { lat: -45.8788, lng: 170.5028 },
    suburbs: { "Dunedin Central": { lat: -45.874, lng: 170.503 } },
  },
];

export function coveredCities(coverage: Coverage) {
  return SERVICE_CITIES.filter(city => checkCoverage(coverage, city.centre).status === "inside");
}
