"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  CalendarRange,
  ChevronDown,
  ChevronUp,
  Layers,
  MapIcon,
  Pause,
  Play,
  X,
  Route as RouteIcon,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map as MLMap,
  MapLayerMouseEvent,
  Popup,
  StyleSpecification,
} from "maplibre-gl";

import { useTheme } from "@/components/theme-provider";
import { AirportName } from "@/components/airport-name";
import { PhotoImage } from "@/components/photo-image";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { api, photoImageUrl } from "@/lib/api";
import { clusterByDistance, greatCircle, type LonLat } from "@/lib/geo";
import { useI18n } from "@/lib/i18n";
import { hotelYear, mapYears, photoYear, placeYears, routeYear } from "@/lib/map-years";
import { usePageTitle } from "@/lib/page-title";
import type { MapRoute, PlaceType } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  indexRegions,
  regionCodes,
  visitedRegionIndexes,
  type RegionFeature,
} from "@/lib/visited-regions";

// Basemap defaults to OpenFreeMap — a free, keyless, no-watermark vector map.
// Override per build with:
//   NEXT_PUBLIC_MAP_STYLE_LIGHT / NEXT_PUBLIC_MAP_STYLE_DARK  (vector style URLs)
//   NEXT_PUBLIC_MAP_TILES_LIGHT / NEXT_PUBLIC_MAP_TILES_DARK  (raster {z}/{x}/{y} templates)
// The raster override wins when set, which is handy for region-specific providers.
const STYLE_LIGHT =
  process.env.NEXT_PUBLIC_MAP_STYLE_LIGHT ?? "https://tiles.openfreemap.org/styles/positron";
const STYLE_DARK =
  process.env.NEXT_PUBLIC_MAP_STYLE_DARK ?? "https://tiles.openfreemap.org/styles/dark";
const TILES_LIGHT = process.env.NEXT_PUBLIC_MAP_TILES_LIGHT;
const TILES_DARK = process.env.NEXT_PUBLIC_MAP_TILES_DARK;

const ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

type LayerFilter = "all" | "flights" | "ground" | "places" | "hotels" | "photos";

/** Visited-area detail: follow the zoom, or pin one administrative level. */
type VisitedScale = "auto" | "country" | "province" | "city";

// Colours mirror the map layers, so the filter row doubles as a legend.
const LAYER_FILTERS = [
  { value: "all", key: "map.layers.all" },
  { value: "flights", key: "map.layers.flights", dot: "var(--mode-flight)" },
  { value: "ground", key: "map.layers.ground", dot: "var(--mode-train)" },
  { value: "places", key: "map.layers.places", dot: "var(--map-place)" },
  { value: "hotels", key: "map.layers.hotels", dot: "var(--map-hotel)" },
  { value: "photos", key: "map.layers.photos", dot: "var(--map-photo)" },
] as const satisfies { value: LayerFilter; key: string; dot?: string }[];

// Stops closer than this collapse into one city-level label below DETAIL_ZOOM
// (Beijing South / West / main station are ~10 km apart). Above it, individual
// station names appear and MapLibre's collision detection hides the rest.
const CLUSTER_RADIUS_KM = 45;
const DETAIL_ZOOM = 7;

// Past city zoom, photo dots bloom into thumbnail "instant photos". Icons
// are lazy-loaded for the current viewport only, a few requests at a time.
const PHOTO_THUMB_ZOOM = 9;
const PHOTO_ICON_SIZE = 128; // 2x the largest on-screen size, for retina crispness
const THUMB_LOAD_CONCURRENCY = 6;

const VISITED_SCALES = [
  { value: "auto", key: "map.visitedScaleAuto" },
  { value: "country", key: "map.visitedScaleCountry" },
  { value: "province", key: "map.visitedScaleProvince" },
  { value: "city", key: "map.visitedScaleCity" },
] as const satisfies readonly { value: VisitedScale; key: string }[];

// Country fills hand over to province / state fills as the camera approaches
// city zoom; Chinese provinces then hand over to city fills (the city dataset
// covers China only, so elsewhere provinces remain the finest level). Both
// boundary files are a few megabytes, so they load lazily the first time the
// camera gets close enough to read them.
const PROVINCE_ZOOM = 3.5;
const PROVINCE_FULL_ZOOM = 5;
const CITY_ZOOM = 5.5;
const CITY_FULL_ZOOM = 7.5;

// Bump when the committed boundary data changes: the files are served from
// unversioned URLs, and browsers may hold an old copy until revalidation.
const GEO_VERSION = "3";

// Year playback: a year's routes draw in departure order. Starts overlap so a
// busy year still finishes in a few seconds, then the finished frame is held
// long enough to read before the next year begins.
const ROUTE_DRAW_MS = 900;
const ROUTE_STAGGER_MS = 140;
const YEAR_DRAW_MAX_MS = 3600;
const YEAR_HOLD_MS = 700;

interface StopPoint {
  point: LonLat;
  label: string;
  // City identity used to label a low-zoom cluster. Airports expose both
  // spellings; stations only carry the Chinese city.
  cityKey: string | null;
  degree: number;
}

function isDarkTheme(theme: string): boolean {
  if (theme === "dark") return true;
  if (theme === "light") return false;
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

function rasterStyle(tiles: string): StyleSpecification {
  return {
    version: 8,
    // Raster styles carry no glyphs of their own, but the stop labels are
    // symbol layers. Point them at OpenFreeMap's font server (the same host
    // as the default vector styles) so text renders under a raster basemap.
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: {
      basemap: { type: "raster", tiles: [tiles], tileSize: 256, attribution: ATTRIBUTION },
    },
    layers: [{ id: "basemap", type: "raster", source: "basemap" }],
  };
}

function styleFor(theme: string): string | StyleSpecification {
  const dark = isDarkTheme(theme);
  const tiles = dark ? TILES_DARK : TILES_LIGHT;
  if (tiles) return rasterStyle(tiles);
  return dark ? STYLE_DARK : STYLE_LIGHT;
}

interface MapColors {
  flight: string;
  ground: string;
  hotel: string;
  place: string;
  photo: string;
  /** Visited country / province fills; follows the active palette. */
  visited: string;
  stroke: string;
  label: string;
}

function readMapColors(dark: boolean): MapColors {
  const styles = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) =>
    styles.getPropertyValue(name).trim() || fallback;
  return {
    flight: read("--mode-flight", dark ? "#72c7c3" : "#245b64"),
    ground: read("--mode-train", dark ? "#93c59b" : "#4a7653"),
    hotel: read("--map-hotel", dark ? "#d98a70" : "#c66b4e"),
    place: read("--map-place", dark ? "#7aa2f7" : "#2563eb"),
    photo: read("--map-photo", dark ? "#a78bfa" : "#7c3aed"),
    visited: read("--primary", dark ? "#72c7c3" : "#245b64"),
    stroke: read("--background", dark ? "#12161b" : "#f6f7f8"),
    label: read("--foreground", dark ? "#e8edf2" : "#20252b"),
  };
}

function applyMapColors(map: MLMap, colors: MapColors) {
  const paint = (
    layer: string,
    property: Parameters<MLMap["setPaintProperty"]>[1],
    value: string,
  ) => {
    if (map.getLayer(layer)) map.setPaintProperty(layer, property, value);
  };

  paint("flights-halo", "line-color", colors.stroke);
  paint("flights-line", "line-color", colors.flight);
  paint("ground-line", "line-color", colors.ground);
  paint("visited-country-fill", "fill-color", colors.visited);
  paint("visited-country-line", "line-color", colors.visited);
  paint("visited-province-fill", "fill-color", colors.visited);
  paint("visited-province-line", "line-color", colors.visited);
  paint("stop-clusters-point", "circle-color", colors.flight);
  paint("stop-clusters-point", "circle-stroke-color", colors.stroke);
  paint("stops-point", "circle-color", colors.flight);
  paint("stops-point", "circle-stroke-color", colors.stroke);
  paint("hotels-point", "circle-color", colors.hotel);
  paint("hotels-point", "circle-stroke-color", colors.stroke);
  paint("places-point", "circle-color", colors.place);
  paint("places-point", "circle-stroke-color", colors.stroke);
  paint("photos-point", "circle-color", colors.photo);
  paint("photos-point", "circle-stroke-color", colors.stroke);
  paint("stop-clusters-label", "text-color", colors.label);
  paint("stop-clusters-label", "text-halo-color", colors.stroke);
  paint("stops-label", "text-color", colors.label);
  paint("stops-label", "text-halo-color", colors.stroke);
}

// Opacity ramps for the automatic hand-over: countries stay strongest at world
// zoom and fade out where provinces become readable.
const COUNTRY_FILL_AUTO: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  2,
  0.18,
  PROVINCE_ZOOM,
  0.14,
  PROVINCE_FULL_ZOOM,
  0,
];
const COUNTRY_LINE_AUTO: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  2,
  0.55,
  PROVINCE_FULL_ZOOM,
  0.05,
];
// Provinces outside China: fade in with the country hand-over and stay.
const PROVINCE_FILL_AUTO: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  PROVINCE_ZOOM,
  0,
  PROVINCE_FULL_ZOOM,
  0.18,
];
const PROVINCE_LINE_AUTO: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  PROVINCE_ZOOM,
  0,
  PROVINCE_FULL_ZOOM,
  0.45,
];
// Chinese provinces: fade in like the rest, then hand over to city fills so
// the visited-area highlight actually switches level instead of stacking.
const CN_PROVINCE_FILL_AUTO: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  PROVINCE_ZOOM,
  0,
  PROVINCE_FULL_ZOOM,
  0.18,
  CITY_FULL_ZOOM,
  0,
];
const CN_PROVINCE_LINE_AUTO: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  PROVINCE_ZOOM,
  0,
  PROVINCE_FULL_ZOOM,
  0.45,
  CITY_FULL_ZOOM,
  0,
];
const CITY_FILL_AUTO: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  CITY_ZOOM,
  0,
  CITY_FULL_ZOOM,
  0.22,
  12,
  0.14,
];
const CITY_LINE_AUTO: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  CITY_ZOOM,
  0,
  CITY_FULL_ZOOM,
  0.5,
  12,
  0.3,
];

/**
 * Paint the visited boundaries for the selected detail level. "auto" keeps the
 * zoom ramps; the pinned levels stay readable at any zoom, so a user who wants
 * provinces or cities does not have to zoom in first.
 */
function applyVisitedScale(map: MLMap, scale: VisitedScale) {
  const set = (
    layer: string,
    property: "fill-opacity" | "line-opacity",
    value: number | ExpressionSpecification,
  ) => {
    if (map.getLayer(layer)) map.setPaintProperty(layer, property, value);
  };
  const country = scale !== "province" && scale !== "city";
  const province = scale !== "country" && scale !== "city";
  const city = scale !== "country" && scale !== "province";
  set(
    "visited-country-fill",
    "fill-opacity",
    country ? (scale === "country" ? 0.2 : COUNTRY_FILL_AUTO) : 0,
  );
  set(
    "visited-country-line",
    "line-opacity",
    country ? (scale === "country" ? 0.55 : COUNTRY_LINE_AUTO) : 0,
  );
  set(
    "visited-province-fill",
    "fill-opacity",
    province ? (scale === "province" ? 0.2 : PROVINCE_FILL_AUTO) : 0,
  );
  set(
    "visited-province-line",
    "line-opacity",
    province ? (scale === "province" ? 0.5 : PROVINCE_LINE_AUTO) : 0,
  );
  set(
    "visited-province-cn-fill",
    "fill-opacity",
    province ? (scale === "province" ? 0.2 : CN_PROVINCE_FILL_AUTO) : 0,
  );
  set(
    "visited-province-cn-line",
    "line-opacity",
    province ? (scale === "province" ? 0.5 : CN_PROVINCE_LINE_AUTO) : 0,
  );
  set(
    "visited-city-fill",
    "fill-opacity",
    city ? (scale === "city" ? 0.22 : CITY_FILL_AUTO) : 0,
  );
  set(
    "visited-city-line",
    "line-opacity",
    city ? (scale === "city" ? 0.5 : CITY_LINE_AUTO) : 0,
  );
}

function pointOf(code: string | null, lat: number | null, lon: number | null): LonLat | null {
  if (!code || lat === null || lon === null) return null;
  return [lon, lat];
}

function routeHref(route: MapRoute): string {
  if (route.type === "train") return `/trains/${route.id}`;
  if (route.type === "other") return `/transports/${route.id}`;
  return `/flights/${route.id}`;
}

function LongestRoutesPanel({
  routes,
  className,
}: {
  routes: MapRoute[];
  className?: string;
}) {
  const { t, locale } = useI18n();
  const numberFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });

  return (
    <aside
      className={cn(
        "surface-card rounded-[1.5rem] border border-border/80 bg-card/90 p-4 backdrop-blur-xl",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 px-1 pb-3">
        <h2 className="font-display text-2xl font-medium tracking-[-0.035em]">{t("map.longest")}</h2>
        <span className="eyebrow text-muted-foreground">{routes.length}</span>
      </div>
      <div className="flex flex-col">
        {routes.map((route) => (
          <Link
            key={route.id}
            href={routeHref(route)}
            className="group flex min-w-0 items-center justify-between gap-3 border-t border-border/70 py-3.5 transition-colors hover:text-primary"
          >
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
                <span className="min-w-0 truncate">
                  <AirportName value={route.origin.code ?? route.origin.name} />
                </span>
                <span className="shrink-0 text-muted-foreground">→</span>
                <span className="min-w-0 truncate">
                  <AirportName value={route.destination.code ?? route.destination.name} />
                </span>
              </div>
              <div className="mt-1 truncate text-[11px] text-muted-foreground">
                {[route.service_number, route.carrier].filter(Boolean).join(" · ")}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-xs font-medium tabular-nums text-muted-foreground">
                {t("map.km", { value: numberFormat.format(route.distance_km ?? 0) })}
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground/50 transition-[color,transform] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
            </div>
          </Link>
        ))}
      </div>
    </aside>
  );
}

// Keep zoom interpolation at the top level, as required by MapLibre.
function focusWidth(id: string | null, normal: [number, number][], active: number): ExpressionSpecification {
  return [
    "interpolate", ["linear"], ["zoom"],
    ...normal.flatMap(([zoom, width]): [number, ExpressionSpecification] => [
      zoom, id ? ["case", ["==", ["get", "id"], id], active, width] : ["literal", width],
    ]),
  ];
}

function focusOpacity(id: string | null, normal: [number, number][]): ExpressionSpecification {
  return [
    "interpolate", ["linear"], ["zoom"],
    ...normal.flatMap(([zoom, opacity]): [number, ExpressionSpecification] => [
      zoom, id ? ["case", ["==", ["get", "id"], id], 1, opacity * 0.24] : ["literal", opacity],
    ]),
  ];
}

function applyRouteFocus(map: MLMap, id: string | null) {
  const widths: [number, number][] = [[2, 1.25], [6, 1.9], [10, 2.7]];
  const opacity: [number, number][] = [[2, 0.55], [7, 0.9]];
  const colors = readMapColors(document.documentElement.classList.contains("dark"));
  for (const layer of ["flights-line", "ground-line"]) {
    if (!map.getLayer(layer)) continue;
    const base = layer === "flights-line" ? colors.flight : colors.ground;
    map.setPaintProperty(layer, "line-color", id
      ? ["case", ["==", ["get", "id"], id], "#d9a33d", base]
      : base);
    map.setPaintProperty(layer, "line-width", focusWidth(id, widths, 4.5));
    map.setPaintProperty(layer, "line-opacity", focusOpacity(id, opacity));
  }
  if (map.getLayer("flights-halo")) {
    map.setPaintProperty("flights-halo", "line-width", focusWidth(id, [[2, 3], [6, 4.5], [10, 6]], 8));
    map.setPaintProperty("flights-halo", "line-opacity", focusOpacity(id, [[2, 0.3], [7, 0.65]]));
  }
}

function lineFeature(
  route: MapRoute,
  from: LonLat,
  to: LonLat,
  sag: number,
  side: 1 | -1,
  steps: number,
) {
  return {
    type: "Feature" as const,
    properties: {
      id: route.id,
      year: routeYear(route),
      time: route.departure_time && Number.isFinite(Date.parse(route.departure_time))
        ? Date.parse(route.departure_time)
        : 0,
      origin: route.origin.code ?? "",
      destination: route.destination.code ?? "",
      service: route.service_number ?? "",
      carrier: route.carrier ?? "",
    },
    geometry: {
      type: "LineString" as const,
      coordinates: greatCircle(from, to, steps, sag, side),
    },
  };
}

// Compose a thumbnail into a rounded "instant photo" symbol icon: white
// frame around a centre-cropped square. Returned as raw pixels so MapLibre
// can upload it once and re-upload it after every style swap.
function renderPhotoIcon(img: HTMLImageElement): ImageData | null {
  if (img.naturalWidth === 0 || img.naturalHeight === 0) return null;
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_ICON_SIZE;
  canvas.height = PHOTO_ICON_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const frame = 6;
  const radius = 18;
  ctx.beginPath();
  ctx.roundRect(0, 0, PHOTO_ICON_SIZE, PHOTO_ICON_SIZE, radius);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  const inner = PHOTO_ICON_SIZE - frame * 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(frame, frame, inner, inner, radius - frame);
  ctx.clip();
  const scale = Math.max(inner / img.naturalWidth, inner / img.naturalHeight);
  const width = img.naturalWidth * scale;
  const height = img.naturalHeight * scale;
  ctx.drawImage(img, frame + (inner - width) / 2, frame + (inner - height) / 2, width, height);
  ctx.restore();
  return ctx.getImageData(0, 0, PHOTO_ICON_SIZE, PHOTO_ICON_SIZE);
}

export default function MapPage() {
  const { t, locale } = useI18n();
  usePageTitle(t("nav.map"));
  const { theme, palette } = useTheme();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MLMap | null>(null);
  const libRef = useRef<typeof import("maplibre-gl") | null>(null);
  const popupRef = useRef<Popup | null>(null);
  // The route popup is the only popup whose close should clear the highlight.
  const routePopupRef = useRef<Popup | null>(null);
  // Feature-state highlight for the line under the cursor (desktop only).
  const focusedRouteRef = useRef<string | null>(null);
  const hoverRef = useRef<{ source: "flights" | "ground"; id: string } | null>(null);
  const interactionsBoundRef = useRef(false);
  const themeRef = useRef(theme);
  const tRef = useRef(t);
  const layerRef = useRef<LayerFilter>("all");
  const fittedKeyRef = useRef("");
  const playbackProgressRef = useRef({ year: null as number | null, elapsed: 0, duration: 0 });
  const [ready, setReady] = useState(false);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [selectedHotelId, setSelectedHotelId] = useState<string | null>(null);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [layer, setLayer] = useState<LayerFilter>("all");
  const [mapInfoOpen, setMapInfoOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [routesOpen, setRoutesOpen] = useState(false);
  const [year, setYear] = useState<number | "all">("all");
  const [playback, setPlayback] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playIndex, setPlayIndex] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [cumulative, setCumulative] = useState(true);
  // Visited-area boundaries (Natural Earth) load lazily; the toggle controls
  // whether the fills are drawn at all, the scale pins country vs province.
  const [showVisited, setShowVisited] = useState(true);
  const [visitedScale, setVisitedScale] = useState<VisitedScale>("auto");
  const [countriesGeo, setCountriesGeo] = useState<RegionFeature[] | null>(null);
  const [provincesGeo, setProvincesGeo] = useState<RegionFeature[] | null>(null);
  const [citiesGeo, setCitiesGeo] = useState<RegionFeature[] | null>(null);
  const provincesRequestedRef = useRef(false);
  const citiesRequestedRef = useRef(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["map-routes"],
    queryFn: () => api.getMapRoutes(),
  });

  // Years actually present in the data drive the filter options (spec #27).
  const years = useMemo(() => mapYears(data), [data]);
  // A refetch may remove the selected year (e.g. its last record was deleted);
  // fall back to "all" during render instead of cascading through an effect.
  const ascendingYears = useMemo(() => [...years].reverse(), [years]);
  const lastIndex = Math.max(0, ascendingYears.length - 1);
  const currentIndex = Math.min(playIndex, lastIndex);
  const playbackYear = ascendingYears[currentIndex];
  const activeYear = playback && playbackYear !== undefined
    ? playbackYear : year !== "all" && !years.includes(year) ? "all" : year;
  // Playback runs until it stops itself at the last year; keeping the flag
  // derived avoids writing state from an effect.
  const isPlaying = playing && playback;
  const matchesYear = useCallback((value: number | null) =>
    activeYear === "all" || (value !== null &&
      (playback && cumulative ? value <= activeYear : value === activeYear)),
    [activeYear, playback, cumulative],
  );

  // Flight arcs and ground (train / other transport) lines are drawn as
  // separate sources so the map can tell them apart visually (spec #27).
  const flightRoutes = useMemo(
    () =>
      (data?.items ?? []).filter(
        (route) =>
          route.type === "flight" &&
          matchesYear(routeYear(route)) &&
          pointOf(route.origin.code, route.origin.lat, route.origin.lon) &&
          pointOf(route.destination.code, route.destination.lat, route.destination.lon),
      ),
    [data, matchesYear],
  );
  const groundRoutes = useMemo(
    () =>
      (data?.items ?? []).filter(
        (route) =>
          route.type !== "flight" &&
          matchesYear(routeYear(route)) &&
          pointOf(route.origin.code, route.origin.lat, route.origin.lon) &&
          pointOf(route.destination.code, route.destination.lat, route.destination.lon),
      ),
    [data, matchesYear],
  );
  const routes = useMemo(() => [...flightRoutes, ...groundRoutes], [flightRoutes, groundRoutes]);
  const hotels = useMemo(
    () =>
      (data?.hotels ?? []).filter(
        (hotel) =>
          Number.isFinite(hotel.lat) &&
          Number.isFinite(hotel.lon) &&
          matchesYear(hotelYear(hotel)),
      ),
    [data, matchesYear],
  );
  const places = useMemo(
    () =>
      (data?.places ?? []).filter(
        (place) =>
          Number.isFinite(place.lat) &&
          Number.isFinite(place.lon) &&
          (activeYear === "all" || placeYears(place).some(matchesYear)),
      ),
    [data, activeYear, matchesYear],
  );
  const photos = useMemo(
    () =>
      (data?.photos ?? []).filter(
        (photo) =>
          Number.isFinite(photo.lat) &&
          Number.isFinite(photo.lon) &&
          matchesYear(photoYear(photo)),
      ),
    [data, matchesYear],
  );
  const showMap =
    !isLoading &&
    !isError &&
    (routes.length > 0 || hotels.length > 0 || places.length > 0 || photos.length > 0);

  // Every geolocated point the map already knows about. The year filter runs
  // before this, so the visited-area highlight follows the selected year.
  const visitedPoints = useMemo<LonLat[]>(() => {
    const points: LonLat[] = [];
    for (const route of routes) {
      const origin = pointOf(route.origin.code, route.origin.lat, route.origin.lon);
      const destination = pointOf(
        route.destination.code,
        route.destination.lat,
        route.destination.lon,
      );
      if (origin) points.push(origin);
      if (destination) points.push(destination);
    }
    for (const hotel of hotels) points.push([hotel.lon, hotel.lat]);
    for (const place of places) points.push([place.lon, place.lat]);
    for (const photo of photos) points.push([photo.lon, photo.lat]);
    return points;
  }, [routes, hotels, places, photos]);

  const countryIndex = useMemo(
    () => (countriesGeo ? indexRegions(countriesGeo) : null),
    [countriesGeo],
  );
  const provinceIndex = useMemo(
    () => (provincesGeo ? indexRegions(provincesGeo) : null),
    [provincesGeo],
  );
  const visitedCountryIndexes = useMemo(
    () => (countryIndex ? visitedRegionIndexes(visitedPoints, countryIndex) : new Set<number>()),
    [countryIndex, visitedPoints],
  );
  const visitedCountries = useMemo(
    () =>
      countryIndex
        ? [...visitedCountryIndexes].map((index) => countryIndex.features[index]!)
        : [],
    [countryIndex, visitedCountryIndexes],
  );
  const visitedProvinces = useMemo(() => {
    if (!provinceIndex || !countryIndex) return [];
    // Scope the (much larger) province collection to countries with a visit.
    const codes = regionCodes(countryIndex, visitedCountryIndexes);
    if (codes.size === 0) return [];
    const indexes = visitedRegionIndexes(visitedPoints, provinceIndex, codes);
    return [...indexes].map((index) => provinceIndex.features[index]!);
  }, [provinceIndex, countryIndex, visitedCountryIndexes, visitedPoints]);
  const cityIndex = useMemo(
    () => (citiesGeo ? indexRegions(citiesGeo) : null),
    [citiesGeo],
  );
  // Chinese provinces are drawn separately from the rest so the automatic
  // hand-over can fade them out where city boundaries take over, while other
  // countries keep their province highlight at every zoom.
  const visitedProvincesCn = useMemo(
    () => visitedProvinces.filter((feature) => feature.properties.a3 === "CHN"),
    [visitedProvinces],
  );
  const visitedProvincesOther = useMemo(
    () => visitedProvinces.filter((feature) => feature.properties.a3 !== "CHN"),
    [visitedProvinces],
  );
  const visitedCities = useMemo(() => {
    if (!cityIndex) return [];
    // The city collection only covers China, so there is no country to scope
    // by; its handful of polygons are cheap to test directly.
    const indexes = visitedRegionIndexes(visitedPoints, cityIndex);
    return [...indexes].map((index) => cityIndex.features[index]!);
  }, [cityIndex, visitedPoints]);

  // Country boundaries load as soon as the map has data; provinces load the
  // first time the camera reaches city zoom (or the layer is switched on there).
  useEffect(() => {
    if (!showMap) return;
    let cancelled = false;
    void fetch(`/geo/countries.geojson?v=${GEO_VERSION}`)
      .then((response) =>
        response.ok ? response.json() : Promise.reject(new Error("boundaries")),
      )
      .then((data: { features?: RegionFeature[] }) => {
        if (!cancelled) setCountriesGeo(data.features ?? []);
      })
      .catch(() => {
        // The highlight is optional: points and lines still render without it.
      });
    return () => {
      cancelled = true;
    };
  }, [showMap]);

  const loadProvinces = useCallback(() => {
    if (provincesRequestedRef.current) return;
    provincesRequestedRef.current = true;
    void fetch(`/geo/admin1.geojson?v=${GEO_VERSION}`)
      .then((response) =>
        response.ok ? response.json() : Promise.reject(new Error("boundaries")),
      )
      .then((data: { features?: RegionFeature[] }) => setProvincesGeo(data.features ?? []))
      .catch(() => {
        // Country fills stay visible; province detail is best-effort.
      });
  }, []);

  const loadCities = useCallback(() => {
    if (citiesRequestedRef.current) return;
    citiesRequestedRef.current = true;
    void fetch(`/geo/cn-cities.geojson?v=${GEO_VERSION}`)
      .then((response) =>
        response.ok ? response.json() : Promise.reject(new Error("boundaries")),
      )
      .then((data: { features?: RegionFeature[] }) => setCitiesGeo(data.features ?? []))
      .catch(() => {
        // Province fills stay visible; city detail is best-effort.
      });
  }, []);

  // Latest photos for the once-bound map handlers (moveend thumbnail pump).
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  // Processed thumbnail icons, cached across style swaps; per-photo load
  // status and a small worker pool so a dense viewport never fires hundreds
  // of requests at once.
  const thumbCacheRef = useRef(new Map<string, ImageData>());
  const thumbStatusRef = useRef(new Map<string, "loading" | "failed">());
  const thumbQueueRef = useRef<string[]>([]);
  const thumbActiveRef = useRef(0);

  const pumpPhotoThumbs = useCallback(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded() || map.getZoom() < PHOTO_THUMB_ZOOM) return;
    const bounds = map.getBounds();
    for (const photo of photosRef.current) {
      const { id } = photo;
      if (
        thumbCacheRef.current.has(id) ||
        thumbStatusRef.current.has(id) ||
        thumbQueueRef.current.includes(id) ||
        !bounds.contains([photo.lon, photo.lat])
      ) {
        continue;
      }
      thumbQueueRef.current.push(id);
    }
    const startNext = () => {
      while (thumbActiveRef.current < THUMB_LOAD_CONCURRENCY && thumbQueueRef.current.length > 0) {
        const id = thumbQueueRef.current.shift()!;
        thumbActiveRef.current += 1;
        thumbStatusRef.current.set(id, "loading");
        const img = new Image();
        img.onload = () => {
          thumbActiveRef.current -= 1;
          thumbStatusRef.current.delete(id);
          const icon = renderPhotoIcon(img);
          if (icon) {
            thumbCacheRef.current.set(id, icon);
            const live = mapRef.current;
            if (live && live.isStyleLoaded() && !live.hasImage(id)) live.addImage(id, icon);
          } else {
            thumbStatusRef.current.set(id, "failed");
          }
          startNext();
        };
        img.onerror = () => {
          thumbActiveRef.current -= 1;
          thumbStatusRef.current.set(id, "failed");
          startNext();
        };
        img.src = photoImageUrl(id, "thumb");
      }
    };
    startNext();
  }, []);

  const summary = useMemo(() => {
    const stops = new Set<string>();
    const countries = new Set<string>();
    let distance = 0;
    for (const route of routes) {
      if (route.origin.code) stops.add(route.origin.code);
      if (route.destination.code) stops.add(route.destination.code);
      if (route.origin.country) countries.add(route.origin.country);
      if (route.destination.country) countries.add(route.destination.country);
      if (route.distance_km) distance += route.distance_km;
    }
    return { stops: stops.size, countries: countries.size, distance };
  }, [routes]);

  const longestRoutes = useMemo(
    () =>
      routes
        .filter((route) => route.distance_km !== null)
        .sort((a, b) => (b.distance_km ?? 0) - (a.distance_km ?? 0))
        .slice(0, 5),
    [routes],
  );

  const numberFormat = useMemo(
    () => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }),
    [locale],
  );

  // Keep the latest theme available to the (mount-only) map effects.
  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  // Keep translations fresh for handlers bound once at map init.
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  // Keep the pinned detail level available to the redraw (style swaps).
  const visitedScaleRef = useRef<VisitedScale>("auto");
  useEffect(() => {
    visitedScaleRef.current = visitedScale;
  }, [visitedScale]);

  // Keep the layer filter available to the draw effect.
  useEffect(() => {
    layerRef.current = layer;
  }, [layer]);

  // Initialise the map once the container is on screen (client-only).
  useEffect(() => {
    if (!showMap) return;
    const container = containerRef.current;
    if (!container || mapRef.current) return;
    let cancelled = false;

    void (async () => {
      const maplibregl = await import("maplibre-gl");
      if (cancelled || !containerRef.current) return;
      libRef.current = maplibregl;

      // Webpack can only emit the worker as an asset when the specifier is a
      // literal; MapLibre's internal runtime URL is dynamic and 404s in prod,
      // so point it at the emitted file explicitly (vector tiles need it).
      maplibregl.setWorkerUrl(
        new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href,
      );

      const map = new maplibregl.Map({
        container,
        style: styleFor(themeRef.current),
        center: [30, 25],
        zoom: 1.3,
        attributionControl: { compact: true },
      });
      mapRef.current = map;
      map.on("moveend", pumpPhotoThumbs);
      map.on("load", () => {
        map.resize();
        if (!cancelled) setReady(true);
      });
    })();

    return () => {
      cancelled = true;
      interactionsBoundRef.current = false;
      hoverRef.current = null;
      popupRef.current?.remove();
      popupRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, [showMap, pumpPhotoThumbs]);

  // Province and city boundaries are heavy enough to fetch only when they can
  // be read (or when the user pins that level).
  useEffect(() => {
    const map = mapRef.current;
    if (!showVisited || !countriesGeo || !map || !ready) return;
    const maybeLoad = () => {
      const zoom = map.getZoom();
      if (visitedScale === "province" || zoom >= PROVINCE_ZOOM) loadProvinces();
      if (visitedScale === "city" || zoom >= CITY_ZOOM) loadCities();
    };
    maybeLoad();
    map.on("zoomend", maybeLoad);
    return () => {
      map.off("zoomend", maybeLoad);
    };
  }, [showVisited, countriesGeo, ready, visitedScale, loadProvinces, loadCities]);

  // Pin (or release) the visited-area detail level without re-uploading the
  // boundary data.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    applyVisitedScale(map, visitedScale);
  }, [visitedScale, ready]);

  // The playback controls occupy space below the map. Resize the canvas
  // when entering or leaving playback so its viewport follows the container.
  useEffect(() => {
    if (!ready) return;
    const frame = window.requestAnimationFrame(() => mapRef.current?.resize());
    return () => window.cancelAnimationFrame(frame);
  }, [playback, ready]);

  // Swap the basemap when the colour theme changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setStyle(styleFor(theme));
  }, [theme, ready]);

  // Palette swaps are paint-only: keep the basemap, camera and sources intact.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    applyMapColors(map, readMapColors(isDarkTheme(themeRef.current)));
    applyRouteFocus(map, focusedRouteRef.current ?? hoverRef.current?.id ?? null);
  }, [palette, ready]);

  // Draw routes whenever the data changes or a (new) style finishes loading.
  useEffect(() => {
    const map = mapRef.current;
    const maplibregl = libRef.current;
    if (!map || !maplibregl || !ready) return;

    let fadeFrame = 0;
    const draw = () => {
      window.cancelAnimationFrame(fadeFrame);
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // Style swaps drop uploaded images; re-add the cached thumbnail icons
      // so the photos-thumb layer has something to draw.
      for (const [id, icon] of thumbCacheRef.current) {
        if (!map.hasImage(id)) map.addImage(id, icon);
      }

      const active = layerRef.current;
      const showFlights = active === "all" || active === "flights";
      const showGround = active === "all" || active === "ground";
      const showPlaces = active === "all" || active === "places";
      const showHotels = active === "all" || active === "hotels";
      const showPhotos = active === "all" || active === "photos";

      // A redraw (layer toggle, style swap, locale change) invalidates any
      // hover highlight — the feature it pointed at may be gone.
      if (hoverRef.current && map.getSource(hoverRef.current.source)) {
        map.setFeatureState(
          { source: hoverRef.current.source, id: hoverRef.current.id },
          { hover: false },
        );
      }
      hoverRef.current = null;

      // Group routes by unordered endpoint pair to detect overlapping arcs.
      // Round-trips (A→B and B→A) and duplicate routes share the same great
      // circle, so we fan them out: opposite directions curve to opposite
      // sides of the chord; same-direction routes get increasing sag so they
      // spread apart visually.
      const pairGroups = new Map<string, MapRoute[]>();
      for (const route of routes) {
        const codes = [route.origin.code, route.destination.code]
          .filter(Boolean)
          .sort() as string[];
        const key = codes.join("|");
        const group = pairGroups.get(key);
        if (group) group.push(route);
        else pairGroups.set(key, [route]);
      }
      const routeOffsets = new Map<string, { side: 1 | -1; sag: number }>();
      for (const group of pairGroups.values()) {
        if (group.length <= 1) continue;
        const forward = group.filter(
          (r) => (r.origin.code ?? "") <= (r.destination.code ?? ""),
        );
        const reverse = group.filter((r) => (r.origin.code ?? "") > (r.destination.code ?? ""));
        forward.forEach((r, i) => {
          routeOffsets.set(r.id, { side: 1, sag: 2 + (i + 1) * 0.7 });
        });
        reverse.forEach((r, i) => {
          routeOffsets.set(r.id, { side: -1, sag: 2 + (i + 1) * 0.7 });
        });
      }

      const flightFeatures = showFlights
        ? flightRoutes.map((route) => {
            const from = pointOf(route.origin.code, route.origin.lat, route.origin.lon)!;
            const to = pointOf(
              route.destination.code,
              route.destination.lat,
              route.destination.lon,
            )!;
            const offset = routeOffsets.get(route.id);
            return lineFeature(route, from, to, offset?.sag ?? 2, offset?.side ?? 1, 96);
          })
        : [];
      // Ground lines stay close to the chord: rail routes are short enough that
      // the flight-style arc would read as a detour. minSagDeg 0 keeps the true
      // (near-straight) curve; the dashed style carries the distinction instead.
      const groundFeatures = showGround
        ? groundRoutes.map((route) => {
            const from = pointOf(route.origin.code, route.origin.lat, route.origin.lon)!;
            const to = pointOf(
              route.destination.code,
              route.destination.lat,
              route.destination.lon,
            )!;
            const offset = routeOffsets.get(route.id);
            return lineFeature(route, from, to, offset ? offset.sag * 0.3 : 0, offset?.side ?? 1, 48);
          })
        : [];

      // One stop per code, with the two label tiers the map needs: airports
      // keep their IATA code at detail zoom, stations their entered name.
      const stopMap = new Map<string, StopPoint>();
      for (const route of [
        ...(showFlights ? flightRoutes : []),
        ...(showGround ? groundRoutes : []),
      ]) {
        const isAirport = route.type === "flight";
        for (const end of [route.origin, route.destination]) {
          const coords = pointOf(end.code, end.lat, end.lon);
          if (!coords || !end.code) continue;
          const existing = stopMap.get(end.code);
          if (existing) {
            existing.degree += 1;
            continue;
          }
          stopMap.set(end.code, {
            point: coords,
            label: end.code,
            cityKey: isAirport ? (end.city_zh ?? end.city) : end.city,
            degree: 1,
          });
        }
      }
      const stops = Array.from(stopMap.values());

      // Airport city names come in both spellings; reuse them to localise the
      // Chinese city keys that stations carry.
      const cityZhToEn = new Map<string, string>();
      for (const route of routes) {
        if (route.type !== "flight") continue;
        for (const end of [route.origin, route.destination]) {
          if (end.city_zh && end.city) cityZhToEn.set(end.city_zh, end.city);
        }
      }
      const localizedCity = (key: string) =>
        locale === "zh-CN" ? key : (cityZhToEn.get(key) ?? key);

      // Low-zoom tier: nearby stops collapse into one city label so station
      // names never pile up at country/province zoom levels.
      const clusters = clusterByDistance(stops, CLUSTER_RADIUS_KM);
      const clusterFeatures = clusters.map((cluster) => {
        const cityKeys = new Set(
          cluster.members
            .map((member) => member.cityKey)
            .filter((key): key is string => key !== null),
        );
        const sharedCity = cityKeys.size === 1 ? [...cityKeys][0] : null;
        const top = [...cluster.members].sort((a, b) => b.degree - a.degree)[0]!;
        return {
          type: "Feature" as const,
          properties: {
            label: sharedCity ? localizedCity(sharedCity) : top.label,
            degree: cluster.members.reduce((sum, member) => sum + member.degree, 0),
          },
          geometry: { type: "Point" as const, coordinates: cluster.point },
        };
      });
      const stopFeatures = stops.map((stop) => ({
        type: "Feature" as const,
        properties: { label: stop.label, degree: stop.degree },
        geometry: { type: "Point" as const, coordinates: stop.point },
      }));

      const flightData = { type: "FeatureCollection" as const, features: flightFeatures };
      const groundData = { type: "FeatureCollection" as const, features: groundFeatures };
      const clusterData = { type: "FeatureCollection" as const, features: clusterFeatures };
      const stopData = { type: "FeatureCollection" as const, features: stopFeatures };

      // Geocoded stays render as pins beside the route lines (spec #10). Their
      // popup data rides in the feature properties so the click handler never
      // captures a stale `hotels` array.
      const hotelFeatures = (showHotels ? hotels : []).map((hotel) => ({
        type: "Feature" as const,
        properties: {
          id: hotel.id,
          name: hotel.name,
          check_in: hotel.check_in,
          check_out: hotel.check_out ?? "",
        },
        geometry: {
          type: "Point" as const,
          coordinates: [hotel.lon, hotel.lat] as LonLat,
        },
      }));
      const hotelData = { type: "FeatureCollection" as const, features: hotelFeatures };

      const placeFeatures = (showPlaces ? places : []).map((place) => ({
        type: "Feature" as const,
        properties: {
          id: place.id,
          name: place.name,
          place_type: place.type,
          city: place.city ?? "",
        },
        geometry: {
          type: "Point" as const,
          coordinates: [place.lon, place.lat] as LonLat,
        },
      }));
      const placeData = { type: "FeatureCollection" as const, features: placeFeatures };

      // Geotagged photos render as small dots; popup data rides in the feature
      // properties so the click handler never captures a stale array.
      const photoFeatures = (showPhotos ? photos : []).map((photo) => ({
        type: "Feature" as const,
        properties: {
          id: photo.id,
          filename: photo.filename,
          captured: photo.captured_at
            ? new Date(photo.captured_at).toLocaleDateString(locale, {
                year: "numeric",
                month: "short",
                day: "numeric",
              })
            : "",
        },
        geometry: {
          type: "Point" as const,
          coordinates: [photo.lon, photo.lat] as LonLat,
        },
      }));
      const photoData = { type: "FeatureCollection" as const, features: photoFeatures };

      // Visited-area fills sit beneath the routes and points, so they never
      // steal a click from a stop.
      const visitedCountryData = {
        type: "FeatureCollection" as const,
        features: showVisited ? visitedCountries : [],
      };
      const visitedProvinceData = {
        type: "FeatureCollection" as const,
        features: showVisited ? visitedProvincesOther : [],
      };
      const visitedProvinceCnData = {
        type: "FeatureCollection" as const,
        features: showVisited ? visitedProvincesCn : [],
      };
      const visitedCityData = {
        type: "FeatureCollection" as const,
        features: showVisited ? visitedCities : [],
      };

      const dark = isDarkTheme(themeRef.current);
      const colors = readMapColors(dark);

      if (!map.getSource("flights")) {
        // Visited boundaries are added first so every route and point layer
        // stays above them in the paint order.
        map.addSource("visited-countries", {
          type: "geojson",
          data: visitedCountryData,
        });
        map.addSource("visited-provinces", {
          type: "geojson",
          data: visitedProvinceData,
        });
        map.addSource("visited-provinces-cn", {
          type: "geojson",
          data: visitedProvinceCnData,
        });
        map.addSource("visited-cities", {
          type: "geojson",
          data: visitedCityData,
        });
        map.addLayer({
          id: "visited-country-fill",
          type: "fill",
          source: "visited-countries",
          paint: {
            "fill-color": colors.visited,
            // Strongest at world / country zoom, then hands over to provinces.
            "fill-opacity": COUNTRY_FILL_AUTO,
          },
        });
        map.addLayer({
          id: "visited-country-line",
          type: "line",
          source: "visited-countries",
          paint: {
            "line-color": colors.visited,
            "line-width": 0.8,
            "line-opacity": COUNTRY_LINE_AUTO,
          },
        });
        map.addLayer({
          id: "visited-province-fill",
          type: "fill",
          source: "visited-provinces",
          paint: {
            "fill-color": colors.visited,
            "fill-opacity": PROVINCE_FILL_AUTO,
          },
        });
        map.addLayer({
          id: "visited-province-line",
          type: "line",
          source: "visited-provinces",
          paint: {
            "line-color": colors.visited,
            "line-width": 0.7,
            "line-opacity": PROVINCE_LINE_AUTO,
          },
        });
        map.addLayer({
          id: "visited-province-cn-fill",
          type: "fill",
          source: "visited-provinces-cn",
          paint: {
            "fill-color": colors.visited,
            "fill-opacity": CN_PROVINCE_FILL_AUTO,
          },
        });
        map.addLayer({
          id: "visited-province-cn-line",
          type: "line",
          source: "visited-provinces-cn",
          paint: {
            "line-color": colors.visited,
            "line-width": 0.7,
            "line-opacity": CN_PROVINCE_LINE_AUTO,
          },
        });
        map.addLayer({
          id: "visited-city-fill",
          type: "fill",
          source: "visited-cities",
          paint: {
            "fill-color": colors.visited,
            "fill-opacity": CITY_FILL_AUTO,
          },
        });
        map.addLayer({
          id: "visited-city-line",
          type: "line",
          source: "visited-cities",
          paint: {
            "line-color": colors.visited,
            "line-width": 0.6,
            "line-opacity": CITY_LINE_AUTO,
          },
        });
        // promoteId lets feature-state drive the hover highlight without a
        // second source: the route id is the feature id.
        map.addSource("flights", {
          type: "geojson",
          data: flightData,
          tolerance: 0,
          promoteId: "id",
        });
        map.addSource("ground", {
          type: "geojson",
          data: groundData,
          tolerance: 0,
          promoteId: "id",
        });
        map.addSource("stop-clusters", { type: "geojson", data: clusterData });
        map.addSource("stops", { type: "geojson", data: stopData });
        map.addSource("hotels", { type: "geojson", data: hotelData });
        map.addSource("places", { type: "geojson", data: placeData });
        map.addSource("photos", { type: "geojson", data: photoData });
        map.addLayer({
          id: "flights-halo",
          type: "line",
          source: "flights",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": colors.stroke,
            "line-width": focusWidth(null, [[2, 3], [6, 4.5], [10, 6]], 8),
            "line-opacity": focusOpacity(null, [[2, 0.3], [7, 0.65]]),
          },
        });
        map.addLayer({
          id: "flights-line",
          type: "line",
          source: "flights",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": colors.flight,
            "line-width": focusWidth(null, [[2, 1.25], [6, 1.9], [10, 2.7]], 4.5),
            "line-opacity": focusOpacity(null, [[2, 0.55], [7, 0.9]]),
          },
        });
        map.addLayer({
          id: "ground-line",
          type: "line",
          source: "ground",
          layout: { "line-cap": "butt", "line-join": "round" },
          paint: {
            "line-color": colors.ground,
            "line-width": focusWidth(null, [[2, 1.25], [6, 1.9], [10, 2.7]], 4.5),
            "line-opacity": focusOpacity(null, [[2, 0.55], [7, 0.9]]),
            "line-dasharray": [2, 2],
          },
        });
        // Low zoom: one dot per city cluster, sized by how many routes pass
        // through it, so hubs stand out from one-off stops.
        map.addLayer({
          id: "stop-clusters-point",
          type: "circle",
          source: "stop-clusters",
          maxzoom: DETAIL_ZOOM,
          paint: {
            "circle-radius": [
              "interpolate",
              ["linear"],
              ["get", "degree"],
              1,
              4,
              6,
              6.5,
              20,
              9,
            ],
            "circle-color": colors.flight,
            "circle-stroke-color": colors.stroke,
            "circle-stroke-width": 1.5,
          },
        });
        map.addLayer({
          id: "stops-point",
          type: "circle",
          source: "stops",
          minzoom: DETAIL_ZOOM,
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], DETAIL_ZOOM, 3, 12, 4.5],
            "circle-color": colors.flight,
            "circle-stroke-color": colors.stroke,
            "circle-stroke-width": 1.5,
          },
        });
        map.addLayer({
          id: "hotels-point",
          type: "circle",
          source: "hotels",
          paint: {
            "circle-radius": 5,
            "circle-color": colors.hotel,
            "circle-stroke-color": colors.stroke,
            "circle-stroke-width": 1.5,
          },
        });
        map.addLayer({
          id: "places-point",
          type: "circle",
          source: "places",
          paint: {
            "circle-radius": 4.5,
            "circle-color": colors.place,
            "circle-stroke-color": colors.stroke,
            "circle-stroke-width": 1.5,
          },
        });
        map.addLayer({
          id: "photos-point",
          type: "circle",
          source: "photos",
          paint: {
            "circle-radius": 3.5,
            "circle-color": colors.photo,
            "circle-stroke-color": colors.stroke,
            "circle-stroke-width": 1,
          },
        });
        // Zoomed in, each photo blooms into its thumbnail. Collision
        // detection (icon-allow-overlap / icon-ignore-placement default to
        // false) hides crowding icons; the dot underneath stays visible and
        // clickable, and icons appear as their thumbnails finish loading.
        map.addLayer({
          id: "photos-thumb",
          type: "symbol",
          source: "photos",
          minzoom: PHOTO_THUMB_ZOOM,
          layout: {
            "icon-image": ["get", "id"],
            "icon-size": ["interpolate", ["linear"], ["zoom"], PHOTO_THUMB_ZOOM, 0.34, 16, 0.5],
            "icon-padding": 2,
          },
        });
        // Symbol layers let MapLibre hide colliding labels for us instead of
        // stacking opaque DOM markers; variable anchors try several sides of
        // the dot before giving up. Busiest stops win the sort key.
        map.addLayer({
          id: "stop-clusters-label",
          type: "symbol",
          source: "stop-clusters",
          maxzoom: DETAIL_ZOOM,
          layout: {
            "text-field": ["get", "label"],
            "text-font": ["Noto Sans Regular"],
            "text-size": ["interpolate", ["linear"], ["zoom"], 3, 10, DETAIL_ZOOM, 12],
            "text-variable-anchor": ["top", "bottom", "left", "right"],
            "text-radial-offset": 0.7,
            "text-justify": "auto",
            "text-padding": 2,
            "symbol-sort-key": ["-", ["get", "degree"]],
          },
          paint: {
            "text-color": colors.label,
            "text-halo-color": colors.stroke,
            "text-halo-width": 1.4,
          },
        });
        map.addLayer({
          id: "stops-label",
          type: "symbol",
          source: "stops",
          minzoom: DETAIL_ZOOM,
          layout: {
            "text-field": ["get", "label"],
            "text-font": ["Noto Sans Regular"],
            "text-size": 11,
            "text-variable-anchor": ["top", "bottom", "left", "right"],
            "text-radial-offset": 0.7,
            "text-justify": "auto",
            "text-padding": 3,
            "symbol-sort-key": ["-", ["get", "degree"]],
          },
          paint: {
            "text-color": colors.label,
            "text-halo-color": colors.stroke,
            "text-halo-width": 1.4,
          },
        });

        if (!interactionsBoundRef.current) {
          interactionsBoundRef.current = true;
          const routePopup = (event: MapLayerMouseEvent) => {
            const feature = event.features?.[0];
            if (!feature) return;
            const props = feature.properties as Record<string, string>;
            focusedRouteRef.current = props.id;
            applyRouteFocus(map, props.id);
            if (window.matchMedia("(max-width: 767px)").matches) {
              setSelectedRouteId(props.id);
              return;
            }
            const node = document.createElement("div");
            node.className = "text-xs leading-relaxed";
            const title = document.createElement("div");
            title.className = "font-semibold";
            title.textContent = `${props.origin} → ${props.destination}`;
            node.appendChild(title);
            const sub = [props.service, props.carrier].filter(Boolean).join(" · ");
            if (sub) {
              const subNode = document.createElement("div");
              subNode.textContent = sub;
              node.appendChild(subNode);
            }
            popupRef.current?.remove();
            focusedRouteRef.current = props.id;
            applyRouteFocus(map, props.id);
            const popup = new maplibregl.Popup({ closeButton: true, offset: 8, className: "azmap-popup" })
              .setLngLat(event.lngLat)
              .setDOMContent(node)
              .addTo(map);
            popupRef.current = popup;
            routePopupRef.current = popup;
            popup.on("close", () => {
              if (routePopupRef.current === popup) routePopupRef.current = null;
              if (focusedRouteRef.current === props.id) {
                focusedRouteRef.current = null;
                applyRouteFocus(map, hoverRef.current?.id ?? null);
              }
            });
          };
          // Hover highlight: thicken and fully reveal the route under the
          // cursor, so a single line can be picked out of an overlapping bundle.
          const clearHover = () => {
            const hovered = hoverRef.current;
            if (!hovered) return;
            map.setFeatureState({ source: hovered.source, id: hovered.id }, { hover: false });
            hoverRef.current = null;
            applyRouteFocus(map, focusedRouteRef.current);
          };
          const bindHover = (
            lineLayer: "flights-line" | "ground-line",
            source: "flights" | "ground",
          ) => {
            map.on("mousemove", lineLayer, (event) => {
              const id = event.features?.[0]?.id;
              if (id === undefined || id === null) return;
              const next = String(id);
              if (hoverRef.current?.source === source && hoverRef.current.id === next) return;
              clearHover();
              hoverRef.current = { source, id: next };
              map.setFeatureState({ source, id: next }, { hover: true });
              applyRouteFocus(map, next);
              map.getCanvas().style.cursor = "pointer";
            });
            map.on("mouseleave", lineLayer, () => {
              clearHover();
              map.getCanvas().style.cursor = "";
            });
            map.on("click", lineLayer, routePopup);
          };
          bindHover("flights-line", "flights");
          bindHover("ground-line", "ground");

          map.on("click", "hotels-point", (event) => {
            const feature = event.features?.[0];
            if (!feature) return;
            const props = feature.properties as Record<string, string>;
            if (window.matchMedia("(max-width: 767px)").matches) {
              setSelectedHotelId(props.id);
              return;
            }
            const node = document.createElement("div");
            node.className = "text-xs leading-relaxed";
            const title = document.createElement("a");
            title.className = "font-semibold underline-offset-2 hover:underline";
            title.href = `/hotels/${props.id}`;
            title.textContent = props.name;
            node.appendChild(title);
            const dates = [props.check_in, props.check_out].filter(Boolean).join(" → ");
            if (dates) {
              const subNode = document.createElement("div");
              subNode.textContent = dates;
              node.appendChild(subNode);
            }
            popupRef.current?.remove();
            popupRef.current = new maplibregl.Popup({ closeButton: false, offset: 8, className: "azmap-popup" })
              .setLngLat(event.lngLat)
              .setDOMContent(node)
              .addTo(map);
          });
          map.on("mouseenter", "hotels-point", () => {
            map.getCanvas().style.cursor = "pointer";
          });
          map.on("mouseleave", "hotels-point", () => {
            map.getCanvas().style.cursor = "";
          });

          map.on("click", "places-point", (event) => {
            const feature = event.features?.[0];
            if (!feature) return;
            const props = feature.properties as Record<string, string>;
            if (window.matchMedia("(max-width: 767px)").matches) {
              setSelectedPlaceId(props.id);
              return;
            }
            const node = document.createElement("div");
            node.className = "text-xs leading-relaxed";
            const title = document.createElement("a");
            title.className = "font-semibold underline-offset-2 hover:underline";
            title.href = `/places/${props.id}`;
            title.textContent = props.name;
            node.appendChild(title);
            const meta = [
              props.place_type
                ? tRef.current(`places.type.${props.place_type as PlaceType}`)
                : "",
              props.city,
            ]
              .filter(Boolean)
              .join(" · ");
            if (meta) {
              const subNode = document.createElement("div");
              subNode.textContent = meta;
              node.appendChild(subNode);
            }
            popupRef.current?.remove();
            popupRef.current = new maplibregl.Popup({ closeButton: false, offset: 8, className: "azmap-popup" })
              .setLngLat(event.lngLat)
              .setDOMContent(node)
              .addTo(map);
          });
          map.on("mouseenter", "places-point", () => {
            map.getCanvas().style.cursor = "pointer";
          });
          map.on("mouseleave", "places-point", () => {
            map.getCanvas().style.cursor = "";
          });

          // Photo card: the thumbnail is the headline, filename and capture
          // date ride below it, and the whole card opens the photo detail.
          const photoPopup = (event: MapLayerMouseEvent) => {
            const feature = event.features?.[0];
            if (!feature) return;
            const props = feature.properties as Record<string, string>;
            if (window.matchMedia("(max-width: 767px)").matches) {
              setSelectedPhotoId(props.id);
              return;
            }
            const node = document.createElement("div");
            node.className = "w-56";
            const link = document.createElement("a");
            link.href = `/photos/${props.id}`;
            link.className = "group block";
            const frame = document.createElement("div");
            frame.className = "aspect-[4/3] overflow-hidden rounded-lg bg-muted";
            const img = document.createElement("img");
            img.src = photoImageUrl(props.id, "thumb");
            img.alt = props.filename;
            img.className =
              "h-full w-full object-cover transition-transform duration-300 group-hover:scale-105";
            // Missing blob or storage down: fall back to the text-only card.
            img.addEventListener("error", () => frame.remove());
            frame.appendChild(img);
            link.appendChild(frame);
            const title = document.createElement("div");
            title.className = "mt-2 truncate text-xs font-semibold";
            title.textContent = props.filename;
            link.appendChild(title);
            const meta = document.createElement("div");
            meta.className =
              "mt-0.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground";
            const captured = document.createElement("span");
            captured.className = "truncate";
            captured.textContent = props.captured || tRef.current("photos.noDate");
            const open = document.createElement("span");
            open.className = "shrink-0 font-medium text-primary";
            open.textContent = `${tRef.current("map.photoOpen")} →`;
            meta.appendChild(captured);
            meta.appendChild(open);
            link.appendChild(meta);
            node.appendChild(link);
            popupRef.current?.remove();
            popupRef.current = new maplibregl.Popup({
              closeButton: false,
              offset: 12,
              maxWidth: "260px",
              className: "azmap-popup",
            })
              .setLngLat(event.lngLat)
              .setDOMContent(node)
              .addTo(map);
          };
          map.on("click", "photos-point", photoPopup);
          map.on("click", "photos-thumb", photoPopup);
          map.on("mouseenter", "photos-point", () => {
            map.getCanvas().style.cursor = "pointer";
          });
          map.on("mouseleave", "photos-point", () => {
            map.getCanvas().style.cursor = "";
          });
          map.on("mouseenter", "photos-thumb", () => {
            map.getCanvas().style.cursor = "pointer";
          });
          map.on("mouseleave", "photos-thumb", () => {
            map.getCanvas().style.cursor = "";
          });
        }
      } else {
        (map.getSource("visited-countries") as GeoJSONSource).setData(visitedCountryData);
        (map.getSource("visited-provinces") as GeoJSONSource).setData(visitedProvinceData);
        (map.getSource("visited-provinces-cn") as GeoJSONSource).setData(visitedProvinceCnData);
        (map.getSource("visited-cities") as GeoJSONSource).setData(visitedCityData);
        (map.getSource("flights") as GeoJSONSource).setData(flightData);
        (map.getSource("ground") as GeoJSONSource).setData(groundData);
        (map.getSource("stop-clusters") as GeoJSONSource).setData(clusterData);
        (map.getSource("stops") as GeoJSONSource).setData(stopData);
        (map.getSource("hotels") as GeoJSONSource).setData(hotelData);
        (map.getSource("places") as GeoJSONSource).setData(placeData);
        (map.getSource("photos") as GeoJSONSource).setData(photoData);
      }

      // A focused route can disappear when the year filter, layer toggle or
      // source data changes. Clear it then: leaving it set would paint every
      // remaining route as the dimmed "inactive" branch.
      const focusedId = focusedRouteRef.current;
      if (
        focusedId &&
        ![...flightFeatures, ...groundFeatures].some(
          (feature) => feature.properties.id === focusedId,
        )
      ) {
        focusedRouteRef.current = null;
        if (routePopupRef.current && routePopupRef.current === popupRef.current) {
          popupRef.current.remove();
          popupRef.current = null;
        }
        routePopupRef.current = null;
      }

      applyMapColors(map, colors);
      applyRouteFocus(map, focusedRouteRef.current);
      // Re-apply the pinned detail level: a style swap re-adds the visited
      // layers with the automatic zoom ramps.
      applyVisitedScale(map, visitedScaleRef.current);

      // Fit view from the year-filtered dataset (not the layer-filtered view)
      // so toggling layers never jumps the camera, while switching years —
      // a different part of the world — always re-frames. Ground lines use
      // near-chord geometry; fitting their raw endpoints is enough.
      const boundsCoords: LonLat[] = [
        ...flightRoutes.flatMap((route) => [
          pointOf(route.origin.code, route.origin.lat, route.origin.lon)!,
          pointOf(route.destination.code, route.destination.lat, route.destination.lon)!,
        ]),
        ...groundRoutes.flatMap((route) => [
          pointOf(route.origin.code, route.origin.lat, route.origin.lon)!,
          pointOf(route.destination.code, route.destination.lat, route.destination.lon)!,
        ]),
        ...hotels.map((hotel) => [hotel.lon, hotel.lat] as LonLat),
        ...places.map((place) => [place.lon, place.lat] as LonLat),
        ...photos.map((photo) => [photo.lon, photo.lat] as LonLat),
      ];
      const fittedKey = `${activeYear}|${playback}|${cumulative}|${routes.length}|${hotels.length}|${places.length}|${photos.length}`;
      if (boundsCoords.length > 0 && fittedKey !== fittedKeyRef.current) {
        fittedKeyRef.current = fittedKey;
        let minLon = Infinity;
        let minLat = Infinity;
        let maxLon = -Infinity;
        let maxLat = -Infinity;
        for (const [lon, lat] of boundsCoords) {
          minLon = Math.min(minLon, lon);
          maxLon = Math.max(maxLon, lon);
          minLat = Math.min(minLat, lat);
          maxLat = Math.max(maxLat, lat);
        }
        map.fitBounds(
          [
            [minLon, minLat],
            [maxLon, maxLat],
          ],
          {
            padding: playback ? { top: 70, bottom: 48, left: 48, right: 48 } : 64,
            maxZoom: routes.length > 0 ? 6 : 10,
            duration: playback && reduceMotion ? 0 : 600,
          },
        );
      }

      pumpPhotoThumbs();

      if (playback && playbackYear !== undefined) {
        const current = [...flightFeatures, ...groundFeatures]
          .filter(f => f.properties.year === playbackYear)
          .sort((a, b) => a.properties.time - b.properties.time || a.properties.id.localeCompare(b.properties.id));
        const order = new Map(current.map((f, index) => [f.properties.id, index]));
        const progress = playbackProgressRef.current;
        if (progress.year !== playbackYear) {
          progress.year = playbackYear;
          progress.elapsed = 0;
        }
        // Route starts overlap; cap the whole year so a route-heavy year does
        // not stretch one playback step into half a minute.
        const drawSpan = reduceMotion || current.length === 0 ? 0 : Math.min(
          YEAR_DRAW_MAX_MS,
          ROUTE_DRAW_MS + (current.length - 1) * ROUTE_STAGGER_MS,
        );
        const stagger = current.length > 1 ? (drawSpan - ROUTE_DRAW_MS) / (current.length - 1) : 0;
        const duration = drawSpan + YEAR_HOLD_MS;
        progress.duration = duration;
        const fractionOf = (index: number) => reduceMotion
          ? 1
          : Math.max(0, Math.min(1, (progress.elapsed - index * stagger) / ROUTE_DRAW_MS));
        const renderProgress = () => {
          const partial = (features: typeof flightFeatures) => features.flatMap(f => {
            const index = order.get(f.properties.id);
            if (index === undefined) return [f];
            const fraction = fractionOf(index);
            if (fraction <= 0) return [];
            if (fraction >= 1) return [f];
            const coords = f.geometry.coordinates;
            const end = fraction * (coords.length - 1);
            const whole = Math.floor(end);
            const a = coords[whole]!;
            const b = coords[Math.min(whole + 1, coords.length - 1)]!;
            const mix = end - whole;
            const line: LonLat[] = [...coords.slice(0, whole + 1),
              [a[0] + (b[0] - a[0]) * mix, a[1] + (b[1] - a[1]) * mix]];
            return [{ ...f, geometry: { ...f.geometry, coordinates: line } }];
          });
          (map.getSource("flights") as GeoJSONSource).setData({ ...flightData, features: partial(flightFeatures) });
          (map.getSource("ground") as GeoJSONSource).setData({ ...groundData, features: partial(groundFeatures) });
        };
        renderProgress();
        if (isPlaying) {
          let previous = performance.now();
          let lastDraw = -Infinity;
          // Once the year is fully drawn, hold the finished frame without
          // re-uploading the source on every frame.
          let drawnComplete = false;
          const frame = (now: number) => {
            progress.elapsed = Math.min(duration, progress.elapsed + (now - previous) * speed);
            previous = now;
            const complete = progress.elapsed >= drawSpan;
            if (!drawnComplete && (complete || now - lastDraw >= 33)) {
              renderProgress();
              lastDraw = now;
              drawnComplete = complete;
            }
            if (progress.elapsed < duration) fadeFrame = window.requestAnimationFrame(frame);
            else if (currentIndex < lastIndex) setPlayIndex(currentIndex + 1);
            else setPlaying(false);
          };
          fadeFrame = window.requestAnimationFrame(frame);
        }
      } else {
        playbackProgressRef.current = { year: null, elapsed: 0, duration: 0 };
      }
    };

    draw();
    map.on("style.load", draw);
    return () => {
      map.off("style.load", draw);
      window.cancelAnimationFrame(fadeFrame);
    };
  }, [routes, flightRoutes, groundRoutes, hotels, places, photos, ready, layer, activeYear, playback, cumulative, playbackYear, isPlaying, speed, currentIndex, lastIndex, locale, pumpPhotoThumbs, showVisited, visitedCountries, visitedProvincesOther, visitedProvincesCn, visitedCities]);

  const selectedRoute = routes.find((route) => route.id === selectedRouteId);
  const selectedHotel = hotels.find((hotel) => hotel.id === selectedHotelId);
  const selectedPlace = places.find((place) => place.id === selectedPlaceId);
  const selectedPhoto = photos.find((photo) => photo.id === selectedPhotoId);
  const subtitle = !data
    ? undefined
    : (() => {
        const base =
          hotels.length > 0 || places.length > 0
            ? t("map.subtitle", {
                routes: routes.length,
                hotels: hotels.length,
                places: places.length,
              })
            : t("map.routes", { count: routes.length });
        return photos.length > 0
          ? `${base} · ${t("map.subtitlePhotos", { count: photos.length })}`
          : base;
      })();

  const hasGround = groundRoutes.length > 0;

  return (
    <div className="flex w-full min-w-0 max-w-full flex-col gap-3 overflow-x-clip">
      {isLoading ? (
        <Skeleton className="h-[68dvh] min-h-[30rem] w-full rounded-[1.75rem]" />
      ) : null}

      {isError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-danger/30 bg-card p-5"
        >
          <span className="text-sm text-danger">{t("common.error")}</span>
          <Button variant="outline" onClick={() => void refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : null}

      {!isLoading &&
      !isError &&
      routes.length === 0 &&
      hotels.length === 0 &&
      places.length === 0 &&
      photos.length === 0 ? (
        <EmptyState icon={MapIcon} title={t("map.empty")} hint={t("map.emptyHint")} />
      ) : null}

      {showMap && !isError ? (
        <>
          <div className="relative">
            <div className={cn(
              "relative overflow-hidden rounded-[1.75rem] border border-border/80 bg-muted shadow-[0_38px_90px_-64px_color-mix(in_srgb,var(--foreground)_45%,transparent)]",
              playback
                ? "h-[calc(100dvh-21rem)] min-h-[20rem] md:h-[calc(100dvh-17rem)] md:min-h-[26rem]"
                : "h-[calc(100dvh-9.5rem)] min-h-[28rem] md:h-[calc(100dvh-5.5rem)] md:min-h-[34rem]",
            )}>
              <div
                ref={containerRef}
                className="h-full w-full"
                style={{ width: "100%", height: "100%" }}
              />

              <div className="absolute left-3 top-3 z-20 max-w-[calc(100%-7.5rem)] sm:left-5 sm:top-5 sm:max-w-[23rem]">
                {mapInfoOpen ? (
                  <div className="rounded-[1.35rem] border border-border/80 bg-card/92 p-4 shadow-[0_24px_60px_-44px_color-mix(in_srgb,var(--foreground)_50%,transparent)] backdrop-blur-xl sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="eyebrow flex items-center gap-2 text-muted-foreground">
                          <MapIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
                          {t("app.tagline")}
                        </div>
                        <h1 className="mt-2 font-display text-4xl font-medium leading-none tracking-[-0.055em] text-foreground sm:text-5xl">
                          {t("map.title")}
                        </h1>
                      </div>
                      <button
                        type="button"
                        aria-label={t("common.close")}
                        onClick={() => setMapInfoOpen(false)}
                        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <ChevronUp className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted-foreground">
                      {subtitle}
                    </p>

                    {routes.length > 0 ? (
                      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border/75 pt-4">
                        <div>
                          <dd className="font-display text-2xl font-medium leading-none tracking-[-0.035em] tabular-nums">
                            {routes.length}
                          </dd>
                          <dt className="mt-1 text-[10px] font-medium tracking-wide text-muted-foreground">
                            {t("map.stats.routes")}
                          </dt>
                        </div>
                        <div>
                          <dd className="font-display text-2xl font-medium leading-none tracking-[-0.035em] tabular-nums">
                            {summary.stops}
                          </dd>
                          <dt className="mt-1 text-[10px] font-medium tracking-wide text-muted-foreground">
                            {t("map.stats.stops")}
                          </dt>
                        </div>
                        <div>
                          <dd className="font-display text-2xl font-medium leading-none tracking-[-0.035em] tabular-nums">
                            {summary.countries}
                          </dd>
                          <dt className="mt-1 text-[10px] font-medium tracking-wide text-muted-foreground">
                            {t("map.stats.countries")}
                          </dt>
                        </div>
                        <div>
                          <dd className="truncate font-display text-xl font-medium leading-none tracking-[-0.035em] tabular-nums">
                            {t("map.km", { value: numberFormat.format(summary.distance) })}
                          </dd>
                          <dt className="mt-1 text-[10px] font-medium tracking-wide text-muted-foreground">
                            {t("map.stats.distance")}
                          </dt>
                        </div>
                      </dl>
                    ) : null}

                    <p className="mt-4 border-t border-border/75 pt-3 text-[10px] leading-5 text-muted-foreground">
                      {t("map.coverageHint")} {t("map.greatCircleNote")}
                      {hasGround ? ` ${t("map.groundNote")}` : ""}
                      {routes.length > 0 ? ` ${t("map.zoomHint")}` : ""}
                      {photos.length > 0 ? ` ${t("map.photosNote")}` : ""}
                    </p>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setMapInfoOpen(true)}
                    className="flex cursor-pointer items-center gap-2 rounded-full border border-border/80 bg-card/90 px-3.5 py-2.5 text-xs font-medium text-foreground shadow-[0_18px_44px_-34px_color-mix(in_srgb,var(--foreground)_50%,transparent)] backdrop-blur-xl transition-colors hover:bg-card"
                  >
                    <MapIcon className="h-4 w-4 text-primary" strokeWidth={1.75} />
                    <span>{t("map.title")}</span>
                    {routes.length > 0 ? (
                      <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] tabular-nums text-primary">
                        {routes.length}
                      </span>
                    ) : null}
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                )}
              </div>

              {!playback && years.length > 1 && (
                <button type="button" onClick={() => {
                  setPlayIndex(0); setPlayback(true); setPlaying(true);
                }} className="absolute right-3 top-16 z-20 flex items-center gap-2 rounded-full border border-border/80 bg-card/95 px-3.5 py-2.5 text-xs font-medium shadow-lg sm:right-5 sm:top-20"
                  aria-label={t("map.playback")}>
                  <Play className="h-4 w-4 text-primary" />{t("map.playback")}
                </button>
              )}
              {!playback && years.length > 1 ? (
                <div className="absolute right-3 top-3 z-20 flex h-10 items-center rounded-full border border-border/80 bg-card/90 pl-3 shadow-[0_18px_40px_-30px_color-mix(in_srgb,var(--foreground)_50%,transparent)] backdrop-blur-xl sm:right-5 sm:top-5">
                  <CalendarRange className="h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                  <Select
                    className="h-10 w-[6.7rem] border-0 bg-transparent px-2 pr-7 text-xs focus:border-transparent focus:ring-0"
                    value={String(activeYear)}
                    onChange={(event) =>
                      setYear(event.target.value === "all" ? "all" : Number(event.target.value))
                    }
                    aria-label={t("map.yearFilter")}
                  >
                    <option value="all">{t("map.allYears")}</option>
                    {years.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : null}

              <div className="absolute bottom-4 left-3 z-20 sm:bottom-5 sm:left-5">
                {layersOpen ? (
                  <div className="mb-2 rounded-[1.25rem] border border-border/80 bg-card/92 p-2 shadow-[0_22px_54px_-38px_color-mix(in_srgb,var(--foreground)_50%,transparent)] backdrop-blur-xl">
                    <div className="flex max-w-[calc(100vw-3rem)] flex-wrap gap-1.5" role="group" aria-label={t("map.layers")}>
                      {LAYER_FILTERS.map((item) => (
                        <button
                          key={item.value}
                          type="button"
                          onClick={() => {
                            setLayer(item.value);
                            setLayersOpen(false);
                          }}
                          aria-pressed={layer === item.value}
                          className={cn(
                            "flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-[color,background-color] duration-300",
                            layer === item.value
                              ? "bg-primary text-primary-foreground"
                              : "text-muted-foreground hover:bg-muted hover:text-foreground",
                          )}
                        >
                          {"dot" in item ? (
                            <span
                              aria-hidden
                              className={cn(
                                "h-2 w-2 shrink-0 rounded-full",
                                layer === item.value && "ring-2 ring-card/60",
                              )}
                              style={{ backgroundColor: item.dot }}
                            />
                          ) : null}
                          {t(item.key)}
                        </button>
                      ))}
                    </div>
                    <div className="mt-1.5 border-t border-border/70 px-1 pt-1.5">
                      <div className="flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 text-xs font-medium">
                            <span
                              aria-hidden
                              className="h-2.5 w-2.5 shrink-0 rounded-[3px] bg-primary/25 ring-1 ring-primary/50"
                            />
                            {t("map.visitedRange")}
                          </p>
                          <p className="mt-0.5 text-[10px] leading-4 text-muted-foreground">
                            {t("map.visitedRangeHint")}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={showVisited}
                          aria-label={t("map.visitedRange")}
                          onClick={() => setShowVisited((visible) => !visible)}
                          className={cn(
                            "relative h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-200",
                            showVisited ? "bg-primary" : "bg-muted",
                          )}
                        >
                          <span
                            className={cn(
                              "absolute top-0.5 h-4 w-4 rounded-full bg-card shadow transition-[left] duration-200",
                              showVisited ? "left-[1.125rem]" : "left-0.5",
                            )}
                          />
                        </button>
                      </div>
                      {showVisited ? (
                        <div
                          role="group"
                          aria-label={t("map.visitedScale")}
                          className="mt-2 grid grid-cols-4 gap-0.5 rounded-full bg-muted/80 p-0.5"
                        >
                          {VISITED_SCALES.map((item) => (
                            <button
                              key={item.value}
                              type="button"
                              onClick={() => setVisitedScale(item.value)}
                              aria-pressed={visitedScale === item.value}
                              className={cn(
                                "h-6 cursor-pointer rounded-full text-[11px] font-medium transition-colors duration-200",
                                visitedScale === item.value
                                  ? "bg-card text-foreground shadow-sm"
                                  : "text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {t(item.key)}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={() => setLayersOpen((open) => !open)}
                  className="flex cursor-pointer items-center gap-2 rounded-full border border-border/80 bg-card/90 px-3.5 py-2.5 text-xs font-medium text-foreground shadow-[0_18px_44px_-34px_color-mix(in_srgb,var(--foreground)_50%,transparent)] backdrop-blur-xl transition-colors hover:bg-card"
                >
                  <Layers className="h-4 w-4 text-primary" strokeWidth={1.75} />
                  {t("map.layers")}
                  {layersOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                  ) : (
                    <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
                  )}
                </button>
              </div>

              {longestRoutes.length > 0 ? (
                <div className="absolute bottom-4 right-3 z-20 hidden flex-col items-end gap-2 xl:flex sm:bottom-5 sm:right-5">
                  {routesOpen ? (
                    <LongestRoutesPanel
                      routes={longestRoutes}
                      className="max-h-[calc(100dvh-15rem)] w-[22rem] overflow-y-auto"
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setRoutesOpen((open) => !open)}
                    className="flex cursor-pointer items-center gap-2 rounded-full border border-border/80 bg-card/90 px-3.5 py-2.5 text-xs font-medium text-foreground shadow-[0_18px_44px_-34px_color-mix(in_srgb,var(--foreground)_50%,transparent)] backdrop-blur-xl transition-colors hover:bg-card"
                  >
                    <RouteIcon className="h-4 w-4 text-primary" strokeWidth={1.75} />
                    {t("map.longest")}
                    {routesOpen ? (
                      <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                    ) : (
                      <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
                    )}
                  </button>
                </div>
              ) : null}
            </div>

            {playback && playbackYear !== undefined && (
                <section aria-label={t("map.playback")} className="mt-3 rounded-2xl border border-border/80 bg-card p-4 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">{t("map.playback")}</span>
                      <strong className="font-display text-2xl tabular-nums text-primary">{playbackYear}</strong>
                    </div>
                    <button type="button" aria-label={t("common.close")} onClick={() => {
                      setPlaying(false); setPlayback(false);
                    }} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
                  </div>
                  <input type="range" min={0} max={ascendingYears.length - 1} step={1} value={currentIndex}
                    aria-label={t("map.yearFilter")} aria-valuetext={String(playbackYear)}
                    onChange={e => {
                      playbackProgressRef.current = { year: ascendingYears[Number(e.target.value)] ?? null, elapsed: Infinity, duration: 0 };
                      setPlaying(false); setPlayIndex(Number(e.target.value));
                    }}
                    className="mt-2 w-full accent-primary" />
                  <div className="mb-2 flex justify-between text-[10px] text-muted-foreground tabular-nums" aria-hidden>
                    <span>{ascendingYears[0]}</span><span>{ascendingYears[ascendingYears.length - 1]}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button type="button" aria-label={isPlaying ? t("map.pause") : t("map.play")}
                        onClick={() => {
                          if (isPlaying) setPlaying(false);
                          else {
                            if (playbackProgressRef.current.elapsed === Infinity) {
                              playbackProgressRef.current.elapsed = 0;
                            } else if (currentIndex >= lastIndex && playbackProgressRef.current.elapsed >= playbackProgressRef.current.duration) {
                              playbackProgressRef.current = { year: null, elapsed: 0, duration: 0 };
                              setPlayIndex(0);
                            }
                            setPlaying(true);
                          }
                        }} className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      </button>
                      <select value={speed} aria-label={t("map.playbackSpeed")} onChange={e => setSpeed(Number(e.target.value))}
                        className="rounded-lg border border-border bg-background px-2 py-1.5 text-xs">
                        {[1, 2, 4].map(s => <option key={s} value={s}>{s}×</option>)}
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                      <input type="checkbox" checked={cumulative} onChange={e => setCumulative(e.target.checked)} className="accent-primary" />
                      {t("map.cumulative")}
                    </label>
                  </div>
                </section>
              )}
            {longestRoutes.length > 0 ? (
              <LongestRoutesPanel routes={longestRoutes} className="mt-4 xl:hidden" />
            ) : null}
          </div>
          <BottomSheet
            open={selectedRoute !== undefined}
            onClose={() => {
              setSelectedRouteId(null);
              focusedRouteRef.current = null;
              if (mapRef.current) applyRouteFocus(mapRef.current, null);
            }}
            title={t("map.title")}
          >
            {selectedRoute ? (
              <Link
                href={routeHref(selectedRoute)}
                onClick={() => {
                  setSelectedRouteId(null);
                  focusedRouteRef.current = null;
                  if (mapRef.current) applyRouteFocus(mapRef.current, null);
                }}
                className="flex min-w-0 items-center justify-between gap-4 rounded-lg border border-border p-4 text-sm font-medium"
              >
                <span className="min-w-0 truncate">
                  {selectedRoute.origin.code ?? selectedRoute.origin.name} →{" "}
                  {selectedRoute.destination.code ?? selectedRoute.destination.name}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {selectedRoute.service_number}
                </span>
              </Link>
            ) : null}
          </BottomSheet>
          <BottomSheet
            open={selectedHotel !== undefined}
            onClose={() => setSelectedHotelId(null)}
            title={t("hotels.detail")}
          >
            {selectedHotel ? (
              <Link
                href={`/hotels/${selectedHotel.id}`}
                onClick={() => setSelectedHotelId(null)}
                className="flex items-center justify-between gap-4 rounded-lg border border-border p-4 text-sm font-medium"
              >
                <span className="min-w-0 truncate">{selectedHotel.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {[selectedHotel.check_in, selectedHotel.check_out].filter(Boolean).join(" → ")}
                </span>
              </Link>
            ) : null}
          </BottomSheet>
          <BottomSheet
            open={selectedPlace !== undefined}
            onClose={() => setSelectedPlaceId(null)}
            title={t("places.title")}
          >
            {selectedPlace ? (
              <Link
                href={`/places/${selectedPlace.id}`}
                onClick={() => setSelectedPlaceId(null)}
                className="flex items-center justify-between gap-4 rounded-lg border border-border p-4 text-sm font-medium"
              >
                <span className="min-w-0 truncate">{selectedPlace.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {t(`places.type.${selectedPlace.type}`)}
                </span>
              </Link>
            ) : null}
          </BottomSheet>
          <BottomSheet
            open={selectedPhoto !== undefined}
            onClose={() => setSelectedPhotoId(null)}
            title={t("photos.detail")}
          >
            {selectedPhoto ? (
              <Link
                href={`/photos/${selectedPhoto.id}`}
                onClick={() => setSelectedPhotoId(null)}
                className="block overflow-hidden rounded-xl border border-border"
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-muted">
                  <PhotoImage
                    id={selectedPhoto.id}
                    alt={selectedPhoto.filename}
                    eager
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="min-w-0 truncate text-sm font-medium">
                    {selectedPhoto.filename}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {selectedPhoto.captured_at
                      ? new Date(selectedPhoto.captured_at).toLocaleDateString(locale, {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })
                      : t("photos.noDate")}
                  </span>
                </div>
              </Link>
            ) : null}
          </BottomSheet>
        </>
      ) : null}
    </div>
  );
}
