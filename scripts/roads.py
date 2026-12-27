"""Which parts of a route follow roads. Part of build_trails.py, and needs the same packages."""
import numpy as np
import shapely

from common import edge, runs

STEP = 0.025  # miles between the spots that are looked at
REACH = 20  # metres between the trail's line and the middle of the road
ALONG = np.cos(np.radians(40))  # a way that turns off more than this is crossed, not followed
WALK = 0.1  # miles: less than this along a road is not worth a mention
NAMED = 0.06  # miles: nor is less than this on one road of a longer walk


def on_roads(line, miles, ways):
    """The parts of a line that follow roads, as [from mile, to mile, name of the road].

    `ways` are the mapped roads and paths, in metres like the line, with the `road` each one is: its name, or
    None for a path. The closest one that runs the same way is the one the trail follows.
    """
    count = max(1, round(miles / STEP))
    spots = shapely.line_interpolate_point(line, np.linspace(0, 1, count + 1), normalized=True)
    at = shapely.get_coordinates(spots)
    heading = at[np.minimum(np.arange(count + 1) + 1, count)] - at[np.maximum(np.arange(count + 1) - 1, 0)]

    close = ways.iloc[ways.sindex.query(shapely.LineString(at).buffer(REACH + 30), predicate="intersects")]
    roads = [name if isinstance(name, str) else None for name in close.road]
    corners, owner = shapely.get_coordinates(close.geometry.values, return_index=True)
    same = owner[:-1] == owner[1:]
    a, b, owner = corners[:-1][same], corners[1:][same], owner[:-1][same]
    pieces = shapely.linestrings(np.stack([a, b], axis=1))
    spot, piece = shapely.STRtree(pieces).query(spots, predicate="dwithin", distance=REACH)
    way = (b - a)[piece]
    alike = np.abs((way * heading[spot]).sum(1)) >= ALONG * np.hypot(*way.T) * np.hypot(*heading[spot].T)
    spot, piece = spot[alike], piece[alike]
    order = np.lexsort((shapely.distance(spots[spot], pieces[piece]), spot))
    first = order[np.unique(spot[order], return_index=True)[1]]
    kinds = [None] * (count + 1)
    for i, p in zip(spot[first], piece[first]):
        kinds[i] = roads[owner[p]]

    found = []
    for i, j, followed in runs([kind is not None for kind in kinds], WALK / STEP):
        if followed:
            # Inside a road walk, a spot that matched no road is on the same one as the spot before it.
            names, last = [], next(kind for kind in kinds[i:j] if kind is not None)
            for kind in kinds[i:j]:
                last = last if kind is None else kind
                names.append(last)
            found += [[edge(i + u, count + 1, miles), edge(i + v, count + 1, miles), name] for u, v, name in runs(names, NAMED / STEP)]
    return found
