#!/usr/bin/env python3
"""Build China's prefecture-level city boundaries for the visited-area layer.

Natural Earth only ships country and province / state boundaries, so the map's
city level needs its own source. DataV.GeoAtlas (Alibaba Cloud) publishes open
GeoJSON for China's administrative divisions; we keep the prefecture-level
cities (and the municipality / SAR outlines, which are city-level themselves)
and simplify them for display.

Taiwan has no entry in that service, so its first-level units come from the
Natural Earth province file (they are already county / city sized).

Usage:
    ./backend/.venv/bin/python scripts/build_cn_cities.py
    ... --refresh             # re-download the source files
    ... --tolerance 0.01      # degrees, default 0.01 (~1 km)

Downloads land in ``tmp/cn`` (gitignored). The committed output keeps builds
and deployments offline.
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))

from build_boundaries import ATTRIBUTION, clean_geometry, write_collection

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_CACHE = ROOT / "tmp" / "cn"
DEFAULT_OUT = ROOT / "web" / "public" / "geo"
ADMIN1 = DEFAULT_OUT / "admin1.geojson"

BASE = "https://geo.datav.aliyun.com/areas_v3/bound"
NATIONAL = "100000_full.json"

# DataV returns the municipality / SAR itself as the city-level unit; Taiwan is
# not served at all and falls back to Natural Earth below.
TAIWAN = 710000


def fetch(name: str, cache_dir: Path, refresh: bool) -> dict[str, Any] | None:
    path = cache_dir / name
    if not path.exists() or refresh:
        cache_dir.mkdir(parents=True, exist_ok=True)
        partial = path.with_suffix(path.suffix + ".part")
        try:
            with urllib.request.urlopen(f"{BASE}/{name}", timeout=120) as response:
                partial.write_bytes(response.read())
        except (urllib.error.HTTPError, urllib.error.URLError) as error:
            print(f"skipping {name}: {error}")
            partial.unlink(missing_ok=True)
            return None
        partial.replace(path)
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        print(f"skipping {name}: not JSON")
        return None


def make_feature(
    properties: dict[str, Any],
    geometry: dict[str, Any] | None,
    tolerance: float,
    decimals: int,
) -> dict[str, Any] | None:
    cleaned = clean_geometry(geometry, tolerance, decimals)
    if cleaned is None or not properties.get("name"):
        return None
    return {"type": "Feature", "properties": properties, "geometry": cleaned}


def taiwan_cities(tolerance: float, decimals: int) -> list[dict[str, Any]]:
    """First-level units of Taiwan from the Natural Earth province file."""
    if not ADMIN1.exists():
        print("admin1.geojson missing; run build_boundaries.py first")
        return []
    features = json.loads(ADMIN1.read_text(encoding="utf-8"))["features"]
    cities = []
    for feature in features:
        properties = feature["properties"]
        if not (properties.get("iso") or "").startswith("TW-"):
            continue
        city = make_feature(
            {
                "name": properties.get("name_zh") or properties.get("name"),
                "province": "台湾省",
                "adcode": None,
            },
            feature["geometry"],
            tolerance,
            decimals,
        )
        if city:
            cities.append(city)
    return cities


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache-dir", type=Path, default=DEFAULT_CACHE)
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--refresh", action="store_true", help="re-download the source files")
    parser.add_argument(
        "--tolerance",
        type=float,
        default=0.01,
        help="simplification tolerance in degrees for city polygons (default 0.01)",
    )
    parser.add_argument("--decimals", type=int, default=3, help="coordinate precision (default 3)")
    args = parser.parse_args()

    national = fetch(NATIONAL, args.cache_dir, args.refresh)
    if national is None:
        raise SystemExit("cannot load the national province list")

    provinces = {
        feature["properties"]["adcode"]: feature
        for feature in national["features"]
        if feature["properties"].get("level") == "province"
    }

    cities: list[dict[str, Any]] = []
    for adcode, province in provinces.items():
        if adcode == TAIWAN:
            continue
        full = fetch(f"{adcode}_full.json", args.cache_dir, args.refresh)
        children = [
            feature
            for feature in (full or {}).get("features", [])
            if feature["properties"].get("level") == "city"
        ]
        if not children:
            # Municipalities (Beijing, Shanghai, Tianjin, Chongqing) and the
            # SARs have no city children: they are the city-level unit.
            children = [province]
        for child in children:
            properties = child["properties"]
            city = make_feature(
                {
                    "name": properties.get("name"),
                    "province": province["properties"].get("name"),
                    "adcode": properties.get("adcode"),
                },
                child.get("geometry"),
                args.tolerance,
                args.decimals,
            )
            if city:
                cities.append(city)

    cities.extend(taiwan_cities(args.tolerance, args.decimals))

    args.out_dir.mkdir(parents=True, exist_ok=True)
    size = write_collection(args.out_dir / "cn-cities.geojson", cities)
    (args.out_dir / "ATTRIBUTION.md").write_text(ATTRIBUTION, encoding="utf-8")
    print(f"cn-cities: {len(cities)} features, {size / 1024 / 1024:.2f} MiB")


if __name__ == "__main__":
    main()
