"""The map's own coordinates: Mercator, 100 units to a degree of longitude, y going down."""

import math


def to_map(lon, lat):
    mercator = math.degrees(math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)))
    return round((lon + 80) * 100), round((12 - mercator) * 100)
