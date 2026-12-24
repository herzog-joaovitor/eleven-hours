"""Joins the regions into one graph and keeps the roads worth driving between the places.

Both sides of a highway count as one road, and one-way streets are ignored:
at the scale of a country that changes nothing the planner can see.
"""

import collections
import json
import math
import pickle
import sys

import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree

EARTH_DIAMETER_KM = 12742
NEIGHBOURS = 13
# What a road already in the network costs in each round. First a little less, so
# twin carriageways collapse into one. Then more, to find other ways round, which
# is what gives the planner a detour when a road closes.
ROUNDS = (0.96, 1.35, 1.6)


def distance(a, b):
    lat_a, lat_b = math.radians(a[1]), math.radians(b[1])
    h = (
        math.sin((lat_a - lat_b) / 2) ** 2
        + math.cos(lat_a) * math.cos(lat_b) * math.sin(math.radians(a[0] - b[0]) / 2) ** 2
    )
    return EARTH_DIAMETER_KM * math.asin(math.sqrt(h))


def load(regions):
    ways, points, seen = [], {}, set()
    for region in regions:
        with open(region + ".pickle", "rb") as file:
            region_ways, region_points = pickle.load(file)
        points.update(region_points)
        for speed, ids in region_ways:
            # A road that crosses a border is in both regions.
            key = (ids[0], ids[-1], len(ids))
            if key not in seen:
                seen.add(key)
                ways.append((speed, ids))
    return ways, points


def cut_at_junctions(ways, points):
    """Returns junction coordinates and, for each stretch between two of them, its ends, km, hours and shape."""
    uses = collections.Counter()
    for _, ids in ways:
        uses.update(ids)
        uses[ids[0]] += 1
        uses[ids[-1]] += 1
    number, stretches = {}, []
    for speed, ids in ways:
        start, km = 0, 0.0
        for i in range(1, len(ids)):
            km += distance(points[ids[i - 1]], points[ids[i]])
            if uses[ids[i]] > 1 or i == len(ids) - 1:
                a = number.setdefault(ids[start], len(number))
                b = number.setdefault(ids[i], len(number))
                stretches.append((a, b, km, km / speed, ids[start : i + 1]))
                start, km = i, 0.0
    return [points[node] for node in number], stretches


def fastest_of_each_pair(stretches):
    best = {}
    for a, b, km, hours, ids in stretches:
        if a == b:
            continue
        if a > b:
            a, b, ids = b, a, ids[::-1]
        if (a, b) not in best or hours < best[a, b][1]:
            best[a, b] = (km, hours, ids)
    return best


def main(target, *regions):
    ways, points = load(regions)
    junctions, stretches = cut_at_junctions(ways, points)
    roads = fastest_of_each_pair(stretches)
    pairs = sorted(roads)
    a, b = np.array(pairs).T
    hours = np.array([roads[pair][1] for pair in pairs])
    count = len(junctions)
    print(f"{count} junctions, {len(pairs)} stretches of road")

    def graph(weights):
        return csr_matrix((weights, (a, b)), (count, count))

    weights = hours + 1e-7
    _, part = connected_components(graph(weights), directed=False)
    mainland = np.where(part == np.argmax(np.bincount(part)))[0]
    with open("places.json", encoding="utf-8") as file:
        places = json.load(file)
    nearest = cKDTree(np.array(junctions)[mainland]).query(list(places.values()))[1]
    stops = [int(i) for i in mainland[nearest]]
    index = {pair: i for i, pair in enumerate(pairs)}

    def route(previous, start, end):
        while end != start:
            before = int(previous[end])
            yield index[min(before, end), max(before, end)]
            end = before

    full = dijkstra(graph(weights), directed=False, indices=stops)[:, stops]
    used = np.zeros(len(pairs), bool)
    for number, factor in enumerate(ROUNDS):
        order = np.random.default_rng(1).permutation(len(stops)) if number == 0 else range(len(stops))
        for i in order:
            now = weights * np.where(used, factor, 1)
            previous = dijkstra(graph(now), directed=False, indices=stops[i], return_predecessors=True)[1]
            ends = range(len(stops)) if number == 0 else np.argsort(full[i])[1 : NEIGHBOURS + 1]
            for j in ends:
                if i != j:
                    used[list(route(previous, stops[i], stops[j]))] = True
        print(f"round {number + 1}: {used.sum()} stretches")

    picked = []
    for i in np.where(used)[0]:
        km, time, ids = roads[pairs[i]]
        picked.append((*pairs[i], time, km, [points[node] for node in ids]))
    with open(target, "wb") as file:
        pickle.dump(
            {
                "names": list(places),
                "stops": stops,
                "roads": picked,
                "at": {v: junctions[v] for road in picked for v in road[:2]},
                "full": full,
            },
            file,
            protocol=5,
        )


if __name__ == "__main__":
    main(*sys.argv[1:])
