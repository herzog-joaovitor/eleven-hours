"""Reads the roads a truck may use from one OpenStreetMap extract."""

import pickle
import sys

import osmium

# Assumed average speed of a loaded truck, in km/h, by kind of road.
SPEED = {
    "motorway": 80,
    "trunk": 70,
    "primary": 60,
    "secondary": 50,
    "motorway_link": 45,
    "trunk_link": 40,
    "primary_link": 40,
    "secondary_link": 35,
}
UNPAVED = {"unpaved", "dirt", "ground", "gravel", "earth", "sand", "compacted", "fine_gravel"}
UNPAVED_SPEED = 35


def speed_of(tags):
    speed = SPEED[tags["highway"]]
    limit = tags.get("maxspeed", "")
    if limit.isdigit() and int(limit) >= 20:
        speed = min(speed, int(limit) * 0.9)
    if tags.get("surface") in UNPAVED:
        speed = min(speed, UNPAVED_SPEED)
    return speed


def main(source, target):
    ways, points = [], {}
    for way in osmium.FileProcessor(source).with_locations():
        if not way.is_way():
            continue
        tags = way.tags
        if tags.get("highway") not in SPEED:
            continue
        if tags.get("hgv") == "no" or tags.get("access") in ("no", "private"):
            continue
        ids = []
        for node in way.nodes:
            if node.location.valid():
                ids.append(node.ref)
                points[node.ref] = (node.lon, node.lat)
        if len(ids) > 1:
            ways.append((speed_of(tags), ids))
    with open(target, "wb") as file:
        pickle.dump((ways, points), file, protocol=5)
    print(f"{source}: {len(ways)} roads")


if __name__ == "__main__":
    main(*sys.argv[1:])
