"""Shrinks the picked roads to a file small enough for a phone, and checks that driving times survive."""

import collections
import json
import pickle
import sys

import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
from shapely.geometry import LineString

from projection import to_map

# Junctions closer than this become one, in growing steps so that small ones go first.
MERGE_KM = (1, 2.5, 4)
# The share of a removed stretch that is added to each road that met there.
# Half would be right for a road that always ran through it. A little less keeps
# the times between places closest to those on the full network.
SHARE = 0.4
SHAPE_TOLERANCE = 0.018


class Network:
    def __init__(self, stops):
        self.stops = set(stops)
        self.next_to = collections.defaultdict(dict)
        self.roads = {}
        self.number = 0

    def link(self, a, b, hours, km, shape):
        """Adds a road, unless a faster one already joins the same two junctions."""
        if a == b:
            return
        if b in self.next_to[a]:
            if self.roads[self.next_to[a][b]][2] <= hours:
                return
            self.cut(a, b)
        self.roads[self.number] = (a, b, hours, km, shape)
        self.next_to[a][b] = self.next_to[b][a] = self.number
        self.number += 1

    def cut(self, a, b):
        self.roads.pop(self.next_to[a].pop(b))
        self.next_to[b].pop(a)

    def shape_from(self, road, start):
        a, _, _, _, shape = self.roads[road]
        return shape if a == start else shape[::-1]

    def tidy(self):
        """Drops dead ends and joins the two roads at every junction that is not a real choice."""
        waiting = list(self.next_to)
        while waiting:
            x = waiting.pop()
            if x in self.stops or x not in self.next_to:
                continue
            ends = list(self.next_to[x])
            if not ends:
                self.next_to.pop(x)
            elif len(ends) == 1:
                self.cut(x, ends[0])
                self.next_to.pop(x)
                waiting.append(ends[0])
            elif len(ends) == 2:
                a, b = ends
                first, second = self.next_to[x][a], self.next_to[x][b]
                shape = self.shape_from(first, a) + self.shape_from(second, x)[1:]
                hours = self.roads[first][2] + self.roads[second][2]
                km = self.roads[first][3] + self.roads[second][3]
                self.cut(x, a)
                self.cut(x, b)
                self.next_to.pop(x)
                self.link(a, b, hours, km, shape)
                waiting += [a, b]

    def merge(self, limit):
        changed = True
        while changed:
            changed = False
            for road in sorted(self.roads, key=lambda r: self.roads[r][3]):
                if road not in self.roads or self.roads[road][3] > limit:
                    continue
                gone, stays, hours, km, _ = self.roads[road]
                if gone in self.stops and stays in self.stops:
                    continue
                if gone in self.stops:
                    gone, stays = stays, gone
                self.cut(gone, stays)
                for other in list(self.next_to[gone]):
                    old = self.next_to[gone][other]
                    shape = self.shape_from(old, other)
                    _, _, old_hours, old_km, _ = self.roads[old]
                    self.cut(gone, other)
                    self.link(other, stays, old_hours + hours * SHARE, old_km + km * SHARE, shape)
                self.next_to.pop(gone)
                changed = True
        self.tidy()


def check(network, index, stops, full):
    a = [index[r[0]] for r in network.roads.values()]
    b = [index[r[1]] for r in network.roads.values()]
    hours = [r[2] for r in network.roads.values()]
    at = [index[s] for s in stops]
    times = dijkstra(csr_matrix((hours, (a, b)), (len(index),) * 2), directed=False, indices=at)[:, at]
    ratio = (times / full)[~np.eye(len(at), dtype=bool)]
    print(f"driving time against the full network: median {np.median(ratio):.3f}, {ratio.min():.3f} to {ratio.max():.3f}")


def main(source, target):
    with open(source, "rb") as file:
        data = pickle.load(file)
    stops, at = data["stops"], data["at"]
    network = Network(stops)
    for road in data["roads"]:
        network.link(*road)
    network.tidy()
    for limit in MERGE_KM:
        network.merge(limit)

    junctions = list(network.next_to)
    index = {v: i for i, v in enumerate(junctions)}
    check(network, index, stops, data["full"])

    points = [to_map(*at[v]) for v in junctions]
    edges = []
    for a, b, hours, km, shape in network.roads.values():
        line = LineString([at[a], *shape[1:-1], at[b]]).simplify(SHAPE_TOLERANCE)
        steps, last = [], points[index[a]]
        for x, y in (to_map(*p) for p in line.coords[1:-1]):
            steps += [x - last[0], y - last[1]]
            last = (x, y)
        edges.append([index[a], index[b], round(km, 1), round(hours, 3), *steps])
    result = {
        "places": [[name, index[stop]] for name, stop in zip(data["names"], stops)],
        "nodes": [x for point in points for x in point],
        "edges": edges,
    }
    with open(target, "w", encoding="utf-8") as file:
        json.dump(result, file, separators=(",", ":"), ensure_ascii=False)
    print(f"{len(junctions)} junctions, {len(edges)} roads")


if __name__ == "__main__":
    main(*sys.argv[1:])
