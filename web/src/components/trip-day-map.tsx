"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FeatureCollection, Point, LineString } from "geojson";
import type { StyleSpecification } from "maplibre-gl";

import { useTheme } from "@/components/theme-provider";
import { api } from "@/lib/api";
import { greatCircle, type LonLat } from "@/lib/geo";
import { useI18n } from "@/lib/i18n";
import type { TripItem } from "@/lib/types";

// Match the main map's basemap overrides so regional deployments that point
// Azmark at a raster tile provider keep working on the trip page too.
const STYLE_LIGHT =
  process.env.NEXT_PUBLIC_MAP_STYLE_LIGHT ?? "https://tiles.openfreemap.org/styles/positron";
const STYLE_DARK =
  process.env.NEXT_PUBLIC_MAP_STYLE_DARK ?? "https://tiles.openfreemap.org/styles/dark";
const TILES_LIGHT = process.env.NEXT_PUBLIC_MAP_TILES_LIGHT;
const TILES_DARK = process.env.NEXT_PUBLIC_MAP_TILES_DARK;
const ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function styleFor(dark: boolean): string | StyleSpecification {
  const tiles = dark ? TILES_DARK : TILES_LIGHT;
  if (tiles) {
    return {
      version: 8,
      sources: {
        basemap: { type: "raster", tiles: [tiles], tileSize: 256, attribution: ATTRIBUTION },
      },
      layers: [{ id: "basemap", type: "raster", source: "basemap" }],
    };
  }
  return dark ? STYLE_DARK : STYLE_LIGHT;
}

export function TripDayMap({ tripId, days }: { tripId: string; days: { date: string; items: TripItem[] }[] }) {
  const { t, locale } = useI18n();
  const { theme } = useTheme();
  const [selected, setSelected] = useState("");
  const day = days.find(d => d.date === selected) ?? days[0];
  const container = useRef<HTMLDivElement>(null);
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["map-routes", "trip", tripId],
    queryFn: () => api.getMapRoutes(tripId),
    enabled: Boolean(day),
    staleTime: 60_000,
  });
  const features = useMemo(() => {
    const points: { point: LonLat; name: string }[] = [];
    const lines: LonLat[][] = [];
    if (data && day) {
      const routes = new Map(data.items.map(r => [r.id, r]));
      const hotels = new Map(data.hotels.map(h => [h.id, h]));
      const places = new Map(data.places.map(p => [p.id, p]));
      for (const item of day.items) {
        const route = item.record && routes.get(item.record.id);
        if (route && route.origin.lon != null && route.origin.lat != null &&
            route.destination.lon != null && route.destination.lat != null) {
          const a: LonLat = [route.origin.lon, route.origin.lat];
          const b: LonLat = [route.destination.lon, route.destination.lat];
          points.push({ point: a, name: route.origin.name_zh || route.origin.name || route.origin.code || "" },
            { point: b, name: route.destination.name_zh || route.destination.name || route.destination.code || "" });
          lines.push(route.type === "flight" ? greatCircle(a, b) : [a, b]);
        }
        const hotel = item.hotel && hotels.get(item.hotel.id);
        const place = item.activity?.place_id && places.get(item.activity.place_id);
        if (hotel) points.push({ point: [hotel.lon, hotel.lat], name: hotel.name });
        if (place) points.push({ point: [place.lon, place.lat], name: place.name });
      }
    }
    return { points, lines };
  }, [data, day]);
  useEffect(() => {
    if (isError || isLoading || !container.current || !features.points.length) return;
    let disposed = false;
    let map: import("maplibre-gl").Map | undefined;
    void import("maplibre-gl").then(ml => {
      if (disposed || !container.current) return;
      // Webpack can only emit the worker as an asset when the specifier is a
      // literal; MapLibre's internal runtime URL is dynamic and 404s in prod,
      // so point it at the emitted file explicitly (vector tiles need it).
      ml.setWorkerUrl(
        new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href,
      );
      const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      map = new ml.Map({
        container: container.current,
        style: styleFor(dark),
        center: features.points[0].point,
        zoom: 10,
        attributionControl: { compact: true },
      });
      const current = map;
      current.addControl(new ml.NavigationControl(), "top-right");
      current.on("load", () => {
        const pointData: FeatureCollection<Point> = {
          type: "FeatureCollection",
          features: features.points.map(p => ({ type: "Feature", properties: { name: p.name },
            geometry: { type: "Point", coordinates: p.point } })),
        };
        const lineData: FeatureCollection<LineString> = {
          type: "FeatureCollection",
          features: features.lines.map(line => ({ type: "Feature", properties: {},
            geometry: { type: "LineString", coordinates: line } })),
        };
        current.addSource("day-lines", { type: "geojson", data: lineData });
        current.addLayer({ id: "day-lines", type: "line", source: "day-lines",
          paint: { "line-color": "#438b91", "line-width": 3, "line-dasharray": [2, 2] } });
        current.addSource("day-points", { type: "geojson", data: pointData });
        current.addLayer({ id: "day-points", type: "circle", source: "day-points",
          paint: { "circle-radius": 6, "circle-color": "#438b91", "circle-stroke-color": "#fff", "circle-stroke-width": 2 } });
        const bounds = new ml.LngLatBounds();
        features.points.forEach(p => bounds.extend(p.point));
        current.fitBounds(bounds, { padding: 48, maxZoom: 13, duration: 0 });
      });
    }).catch(() => {});
    return () => { disposed = true; map?.remove(); };
  }, [features, theme, isError, isLoading]);
  if (!day) return null;
  return <section className="overflow-hidden rounded-2xl border border-border bg-card">
    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
      <h2 className="font-display text-xl font-medium">{t("trips.routeMap")}</h2>
      <select value={day.date} onChange={e => setSelected(e.target.value)} aria-label={t("trips.routeMap")}
        className="rounded-lg border border-border bg-background px-3 py-2 text-sm">
        {days.map(d => <option key={d.date} value={d.date}>
          {new Date(d.date + "T12:00:00Z").toLocaleDateString(locale, { timeZone: "UTC", month: "short", day: "numeric" })}
        </option>)}
      </select>
    </div>
    {isError ? <div className="flex items-center gap-3 p-4 text-sm" role="status">
      <span>{t("trips.mapLoadFailed")}</span>
      <button type="button" disabled={isFetching} onClick={() => void refetch()}
        className="rounded-lg border border-border px-3 py-2">{t("common.retry")}</button>
    </div> : isLoading ? <p className="p-4 text-sm text-muted-foreground">{t("common.loading")}</p> :
      features.points.length ? <div ref={container} className="h-64 w-full md:h-80" /> :
      <p className="p-4 text-sm text-muted-foreground">{t("trips.noCoordinates")}</p>}
    {features.points.length > 0 && <div className="flex flex-wrap gap-2 px-4 pt-3">
      {[...new Set(features.points.map(p => p.name).filter(Boolean))].map(name =>
        <span key={name} className="rounded-full bg-muted px-2.5 py-1 text-xs">{name}</span>)}
    </div>}
    <p className="px-4 py-2 text-xs text-muted-foreground">{t("trips.mapNote")}</p>
  </section>;
}
