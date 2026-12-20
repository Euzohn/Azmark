/**
 * Visited-region detection for the map's "visited area" layer.
 *
 * The map already knows every geolocated point (route endpoints, places,
 * hotels, photos). Rather than trusting free-text `Place.country` / `region`
 * (which may say "中国", "China" or "CN"), we test each point against the
 * boundary polygons shipped in `web/public/geo`. That keeps the highlight
 * consistent with the year filter and independent of how a place was typed.
 */
import {
  geometryBBox,
  pointInBBox,
  pointInGeometry,
  type BBox,
  type LonLat,
  type PolygonGeometry,
} from "./geo.ts";

export interface RegionProperties {
  /** Natural Earth `ADM0_A3`, the join key for a country's provinces. */
  a3?: string | null;
  name?: string | null;
  name_zh?: string | null;
  /** ISO 3166-2 code for first-level regions, when Natural Earth has one. */
  iso?: string | null;
  /** Province name for China city-level regions. */
  province?: string | null;
}

export interface RegionFeature {
  type: "Feature";
  properties: RegionProperties;
  geometry: PolygonGeometry;
}

export interface RegionIndex {
  features: RegionFeature[];
  bboxes: BBox[];
}

/** Pre-compute bounding boxes once so each point only tests nearby polygons. */
export function indexRegions(features: readonly RegionFeature[]): RegionIndex {
  return {
    features: [...features],
    bboxes: features.map((feature) => geometryBBox(feature.geometry)),
  };
}

/**
 * Indexes of the regions that contain at least one of *points*.
 *
 * Duplicated points (the same airport on several routes) are harmless: the
 * result is a set, and the layer only needs to know *whether* a region was
 * visited, not how often.
 */
export function visitedRegionIndexes(
  points: readonly LonLat[],
  index: RegionIndex,
  requiredA3?: ReadonlySet<string>,
): Set<number> {
  const visited = new Set<number>();
  for (const point of points) {
    for (let i = 0; i < index.features.length; i += 1) {
      if (visited.has(i)) continue;
      if (requiredA3 && !requiredA3.has(index.features[i]!.properties.a3 ?? "")) continue;
      if (!pointInBBox(point, index.bboxes[i]!)) continue;
      if (pointInGeometry(point, index.features[i]!.geometry)) visited.add(i);
    }
  }
  return visited;
}

/** Country codes (`ADM0_A3`) of the given features, used to scope province tests. */
export function regionCodes(index: RegionIndex, indexes: ReadonlySet<number>): Set<string> {
  const codes = new Set<string>();
  for (const i of indexes) {
    const a3 = index.features[i]!.properties.a3;
    if (a3) codes.add(a3);
  }
  return codes;
}
