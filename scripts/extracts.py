"""OpenStreetMap for whole states, from Geofabrik's daily extracts. Part of build_neighbor.py.

    python scripts/extracts.py                 download what is missing, and read it
    python scripts/extracts.py new-york ohio   only these

The public server for questions about OpenStreetMap is not made for whole states, and stops answering who asks for too much. These
files are made for that. A state is 20 to 500 MB. They stay in scripts/cache/extracts/, with a small file beside each that
has only what the map needs: hiking routes, paths, roads and places. Delete the folder to get new data.
"""
import json
import re
import sys
import urllib.request
from concurrent.futures import ProcessPoolExecutor

import geopandas as gpd
import numpy as np
import osmium
import pandas as pd
import shapely

from build_points import QUERY
from common import CACHE

URL = "https://download.geofabrik.de/north-america/us/%s-latest.osm.pbf"
HERE = CACHE / "extracts"
STATES = ["new-york", "new-jersey", "maryland", "delaware", "west-virginia", "ohio", "pennsylvania", "virginia", "massachusetts", "vermont", "connecticut"]
PATHS = {"path", "footway", "steps", "bridleway", "cycleway", "track"}
ROADS = {"trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "service"}
MARKED = {"name", "colour", "osmc:symbol", "blaze"}


def statements():
    """The filters in the query of build_points.py, so that both look for the same places."""
    for kinds, some in re.findall(r"(nwr|node)((?:\[[^\]]+\])+)", QUERY[QUERY.index("("):]):
        tests = []
        for test in re.findall(r"\[([^\]]+)\]", some):
            key, how, value, any_case = re.fullmatch(r'"?([^"~=]+)"?(?:(~|=)"?(.*?)"?(,i)?)?', test).groups()
            tests.append((key, re.compile(value if how == "~" else f"^{re.escape(value)}$", re.I if any_case else 0) if how else None))
        yield kinds, tests


WANTED = list(statements())
KEYS = {key for _, tests in WANTED for key, _ in tests} - {"name"}


def wanted(kind, tags):
    return any((kinds == "nwr" or kind == "node") and all(key in tags and (test is None or test.search(tags[key])) for key, test in tests) for kinds, tests in WANTED)


def fetch(state):
    target = HERE / f"{state}.osm.pbf"
    if not target.exists():
        HERE.mkdir(parents=True, exist_ok=True)
        part = target.with_suffix(".part")
        request = urllib.request.Request(URL % state, headers={"User-Agent": "trail-map-build/1.0"})
        with urllib.request.urlopen(request, timeout=120) as reply, open(part, "wb") as out:
            while chunk := reply.read(1 << 20):
                out.write(chunk)
        part.replace(target)
    return target


def read(state):
    """Save a state's routes, paths, roads and places."""
    done = HERE / f"{state}.places.parquet"
    if done.exists():
        return state
    source = str(fetch(state))
    routes = [dict(type="relation", id=r.id, tags=dict(r.tags), members=[dict(type={"w": "way", "n": "node", "r": "relation"}[m.type], ref=m.ref, role=m.role) for m in r.members])
              for r in osmium.FileProcessor(source, osmium.osm.RELATION).with_filter(osmium.filter.KeyFilter("route")) if r.tags.get("route") in ("hiking", "foot", "walking")]
    members = {m["ref"] for r in routes for m in r["members"] if m["type"] == "way"}
    ways, lines, places, spots = [], [], [], []
    for o in osmium.FileProcessor(source, osmium.osm.NODE | osmium.osm.WAY).with_locations().with_filter(osmium.filter.KeyFilter("highway", "place", *KEYS)):
        tags, node = dict(o.tags), o.is_node()
        at = None if node else [(n.lon, n.lat) for n in o.nodes if n.location.valid()]
        if wanted("node" if node else "way", tags) and (node or at):
            places.append((o.id, "node" if node else "way", json.dumps(tags)))
            spots.append((o.lon, o.lat) if node else tuple((min(v) + max(v)) / 2 for v in zip(*at)))
        kind = tags.get("highway")
        if not node and len(at) > 1 and (kind in ROADS or kind and o.id in members or kind in PATHS and MARKED & set(tags)):
            ways.append((o.id, kind, tags.get("name", ""), json.dumps(tags)))
            lines.append(shapely.LineString(at))
    (HERE / f"{state}.routes.json").write_text(json.dumps(routes), encoding="utf-8")
    gpd.GeoDataFrame(pd.DataFrame(ways, columns=["id", "highway", "name", "tags"]), geometry=lines, crs=4326).to_parquet(HERE / f"{state}.ways.parquet", write_covering_bbox=True)
    gpd.GeoDataFrame(pd.DataFrame(places, columns=["id", "type", "tags"]), geometry=shapely.points(np.array(spots)), crs=4326).to_parquet(done)
    print(f"{state}: {len(routes)} routes, {len(ways)} ways, {len(places)} places", flush=True)
    return state


class Extracts:
    """What the extracts of some states know, in the same words as the public server."""

    def __init__(self, states, metric):
        self.states, self.metric, self.routes = [read(s) for s in states], metric, {}
        for s in states:
            for r in json.loads((HERE / f"{s}.routes.json").read_text(encoding="utf-8")):
                # Each state has the whole list of members, but only the ways that are in it.
                self.routes.setdefault(r["id"], r)
        self.places = pd.concat([gpd.read_parquet(HERE / f"{s}.places.parquet") for s in states]).drop_duplicates(["type", "id"]).to_crs(metric)

    def ways(self, box=None, kinds=None, ids=None):
        """Ways that touch a box of west, south, east, north, are of these kinds, or have these numbers."""
        rules = [("highway", "in", sorted(kinds))] if kinds else [("id", "in", sorted(ids))] if ids else None
        some = [gpd.read_parquet(HERE / f"{s}.ways.parquet", bbox=None if box is None else tuple(box), filters=rules) for s in self.states]
        # A way that crosses a state line is in both states, and whole in both.
        return pd.concat(some).drop_duplicates("id").reset_index(drop=True)

    def around(self, shape, reach):
        """Places within so many metres of a shape in metres, as the server gives them."""
        found = self.places.iloc[self.places.sindex.query(shape, predicate="dwithin", distance=reach)]
        for row, at in zip(found.itertuples(), found.geometry.to_crs(4326)):
            yield dict(type=row.type, id=row.id, tags=json.loads(row.tags), lat=at.y, lon=at.x)


def elements(ways):
    return [dict(type="way", id=int(w.id), tags=json.loads(w.tags), geometry=[dict(lon=x, lat=y) for x, y in w.geometry.coords]) for w in ways.itertuples()]


if __name__ == "__main__":
    states = sys.argv[1:] or STATES
    for state in states:
        fetch(state)
    # Each one takes a few minutes and up to 4 GB of memory.
    with ProcessPoolExecutor(2) as pool:
        list(pool.map(read, states))
