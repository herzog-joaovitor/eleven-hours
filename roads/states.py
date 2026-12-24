"""Turns IBGE's state borders into outlines in map coordinates."""

import json
import sys

from shapely.geometry import LineString, shape

from projection import to_map

SMOOTHING = 0.04
SMALLEST_ISLAND = 0.02


def outline(ring):
    points = []
    for lon, lat in LineString(ring.coords).simplify(SMOOTHING).coords:
        point = to_map(lon, lat)
        if not points or points[-1] != point:
            points.append(point)
    return [x for point in points for x in point]


def main(source, target):
    with open(source, encoding="utf-8") as file:
        features = json.load(file)["features"]
    states = []
    for feature in features:
        land = shape(feature["geometry"]).buffer(0).buffer(-SMOOTHING).buffer(SMOOTHING)
        parts = land.geoms if hasattr(land, "geoms") else [land]
        states.append([outline(p.exterior) for p in parts if p.area > SMALLEST_ISLAND])
    with open(target, "w", encoding="utf-8") as file:
        json.dump(states, file, separators=(",", ":"))
    print(f"{len(states)} states")


if __name__ == "__main__":
    main(*sys.argv[1:])
