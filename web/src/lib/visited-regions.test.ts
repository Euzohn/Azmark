import assert from "node:assert/strict";
import { test } from "node:test";

import type { LonLat } from "./geo.ts";
import {
  indexRegions,
  regionCodes,
  visitedRegionIndexes,
  type RegionFeature,
} from "./visited-regions.ts";

const square = (
  a3: string,
  minLon: number,
  minLat: number,
  maxLon: number,
  maxLat: number,
  name = a3,
): RegionFeature => ({
  type: "Feature",
  properties: { a3, name },
  geometry: {
    type: "Polygon",
    coordinates: [
      [
        [minLon, minLat],
        [maxLon, minLat],
        [maxLon, maxLat],
        [minLon, maxLat],
      ],
    ],
  },
});

const countries: RegionFeature[] = [
  square("AAA", 0, 0, 10, 10),
  square("BBB", 20, 20, 30, 30),
];
const provinces: RegionFeature[] = [
  square("AAA", 0, 0, 10, 5, "North"),
  square("AAA", 0, 5, 10, 10, "South"),
  square("BBB", 20, 20, 30, 30, "Far"),
];

test("visitedRegionIndexes marks the region containing each point", () => {
  const index = indexRegions(countries);
  const visited = visitedRegionIndexes([[5, 5]] satisfies LonLat[], index);
  assert.deepEqual([...visited], [0]);
});

test("visitedRegionIndexes deduplicates repeated points", () => {
  const index = indexRegions(countries);
  const visited = visitedRegionIndexes(
    [
      [5, 5],
      [6, 6],
      [25, 25],
    ] satisfies LonLat[],
    index,
  );
  assert.deepEqual([...visited].sort(), [0, 1]);
});

test("visitedRegionIndexes ignores points outside every region", () => {
  const index = indexRegions(countries);
  assert.deepEqual([...visitedRegionIndexes([[15, 15]] satisfies LonLat[], index)], []);
});

test("visitedRegionIndexes can scope provinces to visited countries", () => {
  const index = indexRegions(provinces);
  const visited = visitedRegionIndexes([[5, 4]] satisfies LonLat[], index, new Set(["AAA"]));
  assert.deepEqual([...visited], [0]);
  // A point in a country that was not requested is skipped entirely.
  assert.deepEqual([...visitedRegionIndexes([[25, 25]] satisfies LonLat[], index, new Set(["AAA"]))], []);
});

test("regionCodes collects the country codes of the given features", () => {
  const index = indexRegions(provinces);
  assert.deepEqual([...regionCodes(index, new Set([0, 2]))].sort(), ["AAA", "BBB"]);
  assert.deepEqual([...regionCodes(index, new Set())], []);
});
