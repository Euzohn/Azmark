const EARTH_RADIUS_KM = 6371;

const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

export type LonLat = [number, number];

/** `[minLon, minLat, maxLon, maxLat]` — cheap pre-filter for point-in-polygon. */
export type BBox = [number, number, number, number];

export type Ring = [number, number][];

export type PolygonGeometry =
  | { type: "Polygon"; coordinates: Ring[] }
  | { type: "MultiPolygon"; coordinates: Ring[][] };

/** Bounding box of a polygon / multipolygon, ignoring holes (outer rings only). */
export function geometryBBox(geometry: PolygonGeometry): BBox {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  const rings =
    geometry.type === "Polygon" ? [geometry.coordinates[0]] : geometry.coordinates.map((p) => p[0]);
  for (const ring of rings) {
    for (const [lon, lat] of ring ?? []) {
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  }
  return [minLon, minLat, maxLon, maxLat];
}

export function pointInBBox(point: LonLat, bbox: BBox): boolean {
  const [lon, lat] = point;
  return lon >= bbox[0] && lon <= bbox[2] && lat >= bbox[1] && lat <= bbox[3];
}

/**
 * Ray-casting test (planar lon/lat, adequate for highlighting boundaries).
 * Rings need not be closed; the last point connects back to the first.
 */
export function pointInRing(point: LonLat, ring: Ring): boolean {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** True when the point lies inside the outer ring and outside every hole. */
export function pointInPolygon(point: LonLat, polygon: Ring[]): boolean {
  const [outer, ...holes] = polygon;
  if (!outer || !pointInRing(point, outer)) return false;
  return holes.every((hole) => !pointInRing(point, hole));
}

export function pointInGeometry(point: LonLat, geometry: PolygonGeometry): boolean {
  return geometry.type === "Polygon"
    ? pointInPolygon(point, geometry.coordinates)
    : geometry.coordinates.some((polygon) => pointInPolygon(point, polygon));
}

export function haversineKm(a: LonLat, b: LonLat): number {
  const [lon1, lat1] = a.map(toRad) as [number, number];
  const [lon2, lat2] = b.map(toRad) as [number, number];
  const h =
    Math.sin((lat2 - lat1) / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface DistanceCluster<T> {
  members: T[];
  point: LonLat;
}

/**
 * Greedily group points that lie within `radiusKm` of a cluster seed.
 *
 * Used by the map to collapse nearby stops (e.g. Beijing South / West / the
 * main station) into one city-level label at low zoom levels. Seeding follows
 * input order, so callers should pass a stable order; O(n²) is plenty for the
 * few hundred endpoints a personal map holds.
 */
export function clusterByDistance<T extends { point: LonLat }>(
  items: readonly T[],
  radiusKm: number,
): DistanceCluster<T>[] {
  const remaining = [...items];
  const clusters: DistanceCluster<T>[] = [];
  while (remaining.length > 0) {
    const seed = remaining.shift()!;
    const members = [seed];
    for (let i = remaining.length - 1; i >= 0; i -= 1) {
      if (haversineKm(seed.point, remaining[i]!.point) <= radiusKm) {
        members.push(...remaining.splice(i, 1));
      }
    }
    let lon = 0;
    let lat = 0;
    for (const member of members) {
      lon += member.point[0];
      lat += member.point[1];
    }
    clusters.push({ members, point: [lon / members.length, lat / members.length] });
  }
  return clusters;
}

/**
 * Interpolate `steps + 1` points along the great circle between two
 * `[lon, lat]` points. Longitudes are "unwrapped" so successive points never
 * jump more than 180°, letting MapLibre draw a continuous line across the
 * antimeridian instead of taking the long way around.
 */
export function greatCircle(
  a: LonLat,
  b: LonLat,
  steps = 96,
  minSagDeg = 2,
  side: 1 | -1 = 1,
): LonLat[] {
  const [lon1, lat1] = a;
  const [lon2, lat2] = b;
  const φ1 = toRad(lat1);
  const λ1 = toRad(lon1);
  const φ2 = toRad(lat2);
  let λ2 = toRad(lon2);

  // unwrap longitude so the interpolation takes the short way
  let dλ = λ2 - λ1;
  if (dλ > Math.PI) dλ -= 2 * Math.PI;
  if (dλ < -Math.PI) dλ += 2 * Math.PI;
  λ2 = λ1 + dλ;

  const d = 2 * Math.asin(
    Math.min(
      1,
      Math.sqrt(
        Math.sin((φ2 - φ1) / 2) ** 2 +
          Math.cos(φ1) * Math.cos(φ2) * Math.sin(dλ / 2) ** 2,
      ),
    ),
  );

  if (d === 0) return [a, b];

  const slerp: LonLat[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const f = i / steps;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
    const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
    const z = A * Math.sin(φ1) + B * Math.sin(φ2);
    slerp.push([
      toDeg(Math.atan2(y, x)),
      toDeg(Math.atan2(z, Math.sqrt(x * x + y * y))),
    ]);
  }

  // Most short/medium-haul flights follow a great circle so close to the
  // chord that the arc would read as a straight line on the map. Guarantee a
  // minimum visible sag by scaling each point's perpendicular distance to the
  // chord, keeping long-haul routes their true (already large) arc.
  if (minSagDeg <= 0 && side === 1) return slerp;

  const [lonA, latA] = slerp[0]!;
  const [lonB, latB] = slerp[slerp.length - 1]!;
  const dx = lonB - lonA;
  const dy = latB - latA;
  const denom = dx * dx + dy * dy || 1;

  let maxOff = 0;
  const proj: { f: number; ox: number; oy: number }[] = [];
  for (const [lon, lat] of slerp) {
    const tx = lon - lonA;
    const ty = lat - latA;
    const f = (tx * dx + ty * dy) / denom;
    const ox = tx - f * dx;
    const oy = ty - f * dy;
    proj.push({ f, ox, oy });
    maxOff = Math.max(maxOff, Math.hypot(ox, oy));
  }
  const scale = maxOff > 0 ? Math.max(1, minSagDeg / maxOff) : 1;
  if (scale <= 1 && side === 1) return slerp;

  return proj.map(({ f, ox, oy }) => [
    lonA + f * dx + ox * scale * side,
    latA + f * dy + oy * scale * side,
  ]);
}
