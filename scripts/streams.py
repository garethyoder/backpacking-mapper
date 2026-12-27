"""Find where the trails meet streams, rivers and lakes, and rate how likely each is to have water.

Used by build_points.py. The streams are from USGS NHDPlus HR, which also gives the area of land that
drains into each one. That area is what the rating rests on. The limits below were set with the daily
records of 224 stream gauges in Pennsylvania (USGS, at least five full summers each). This is how often
the gauged streams in each group had a day without any flow between June and October:

    4  river or large stream   0.2% of summers   (93 gauges)
    3  reliable stream         3%                (89 gauges)
    2  small stream            17%               (34 gauges)
    1  trickle                 34%               (8 gauges, so this one is rough)
"""
import json
import math
import re
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

from common import KX, KY, PASDA, ask, contains

NHD = "https://hydro.nationalmap.gov/arcgis/rest/services/NHDPlus_HR/MapServer/"
STREAM_FIELDS = ("nhdplusid,gnis_name,ftype,fcode,streamorde,areasqkm,totdasqkm,divdasqkm,startflag,hwnodesqkm,"
                 "levelpathi,lengthkm,divergence,wbarea_permanent_identifier")
REACH = 60  # metres from the trail to the water
APART = 400  # metres between two points on the same stream, where a trail follows it
CELL = 100  # metres
SQUARE_MILE = 2.58999  # square kilometres
STREAM, CHANNEL, LAKE, INTERMITTENT = 460, 558, 390, 46003  # USGS codes; a channel is the middle line of a wide river
# Parts of the state where gauged streams of 2 to 20 square miles run dry far more often than elsewhere.
DRY = {"Northwestern Glaciated Plateau Section", "Susquehanna Lowland Section", "Waynesburg Hills Section",
       "Glaciated Low Plateau Section"}
# Pollution that boiling or a filter does not take out, and how to name it.
CHEMICAL = [(r"MINE DRAINAGE|MINING", "mine drainage"), (r"LEAD|CADMIUM", "lead and other metals"), (r"PFOS", "PFAS chemicals")]


def rate(miles, intermittent, dry):
    """1 to 4, from the square miles that drain to a spot, the USGS map symbol and the region."""
    if miles >= 20:
        return 4
    if intermittent:
        return 1 if miles < 2 else 2
    if miles >= 2:
        return 2 if dry else 3
    return 2 if miles >= 0.5 and not dry else 1


def batches(trails):
    """The routes in chunks small enough for one request each. Each trail starts a new one, so that
    a change to one route leaves the saved replies for the others usable."""
    out = []
    for t in trails:
        batch, size = [], 0
        for line in t["lines"]:
            for i in range(0, len(line) - 1, 700):
                part = line[i:i + 701]
                if batch and (size + len(part) > 800 or len(batch) == 25):
                    out.append(batch)
                    batch, size = [], 0
                batch.append(part)
                size += len(part)
        out.append(batch)
    return out


def along_routes(chunks, url, reach, fields, **more):
    """Every feature of a map layer within reach of the routes."""
    def one(paths):
        reply = ask(url, keep=True, f="json", geometry=json.dumps({"paths": paths, "spatialReference": {"wkid": 4326}}),
                    geometryType="esriGeometryPolyline", spatialRel="esriSpatialRelIntersects", distance=reach,
                    units="esriSRUnit_Meter", outSR=4326, outFields=fields, returnGeometry="true", geometryPrecision=6, **more)
        assert not reply.get("exceededTransferLimit"), f"{url}: too much in one request"
        return reply["features"]
    with ThreadPoolExecutor(5) as pool:
        found = {json.dumps(f["attributes"], sort_keys=True): f for part in pool.map(one, chunks) for f in part}
    return list(found.values())


def metres(line):
    return [(x * KX, y * KY) for x, y in line]


def closest(a, b, c, d):
    """How near segment c-d comes to segment a-b, and how far along c-d that is, from 0 to 1."""
    (ax, ay), (bx, by), (cx, cy), (dx, dy) = a, b, c, d
    ux, uy, vx, vy = bx - ax, by - ay, dx - cx, dy - cy
    cross = ux * vy - uy * vx
    if cross:
        s = ((cx - ax) * vy - (cy - ay) * vx) / cross
        t = ((cx - ax) * uy - (cy - ay) * ux) / cross
        if 0 <= s <= 1 and 0 <= t <= 1:
            return 0, t
    best = math.inf, 0
    size = vx * vx + vy * vy
    for x, y in (a, b):
        t = max(0, min(1, ((x - cx) * vx + (y - cy) * vy) / size)) if size else 0
        best = min(best, (math.hypot(x - cx - t * vx, y - cy - t * vy), t))
    size = ux * ux + uy * uy
    for t, x, y in ((0, cx, cy), (1, dx, dy)):
        s = max(0, min(1, ((x - ax) * ux + (y - ay) * uy) / size)) if size else 0
        best = min(best, (math.hypot(x - ax - s * ux, y - ay - s * uy), t))
    return best


def cells(a, b, reach=0):
    x, X = sorted((a[0], b[0]))
    y, Y = sorted((a[1], b[1]))
    return ((i, j) for i in range(int((x - reach) // CELL), int((X + reach) // CELL) + 1)
            for j in range(int((y - reach) // CELL), int((Y + reach) // CELL) + 1))


def meetings(trails, shapes):
    """Where the routes come within REACH of the shapes: (distance, shape, metres along it, x, y), nearest first."""
    grid = defaultdict(list)
    for n, lines in enumerate(shapes):
        start = 0
        for line in lines:
            for c, d in zip(line, line[1:]):
                size = math.dist(c, d)
                for cell in cells(c, d):
                    grid[cell].append((n, start, size, c, d))
                start += size
    found = {}
    for t in trails:
        for line in t["lines"]:
            line = metres(line)
            for a, b in zip(line, line[1:]):
                for item in {id(s): s for cell in cells(a, b, REACH) for s in grid.get(cell, ())}.values():
                    n, start, size, c, d = item
                    gap, k = closest(a, b, c, d)
                    if gap <= REACH:
                        x, y = c[0] + (d[0] - c[0]) * k, c[1] + (d[1] - c[1]) * k
                        found[n, round(x), round(y)] = min(found.get((n, round(x), round(y)), (math.inf,)), (round(gap, 1), n, start + size * k, x, y))
    return sorted(found.values())


def spread(found, river, apart=APART):
    """Thin the meetings out to one for each stretch of the same river, keeping the nearest."""
    kept, taken = [], defaultdict(list)
    for m in found:
        name = river(m[1])
        if all(math.dist(m[3:], p) >= apart for p in taken[name]):
            taken[name].append(m[3:])
            kept.append(m)
    return kept


def drained(a, share):
    """Square miles that drain to a spot which is this share of the way down a mapped stretch of stream."""
    top = a["hwnodesqkm"] if a["startflag"] else a["divdasqkm"] - a["areasqkm"]
    top = max(0, min(top or 0, a["divdasqkm"]))
    return (top + (a["divdasqkm"] - top) * share) / SQUARE_MILE


def pollution(listed, name, x, y):
    """What the state says is wrong with the stream at a spot, as (hazard a filter leaves in, other problem)."""
    causes = set()
    for a, c, d in (s for cell in cells((x, y), (x, y), REACH) for s in listed.get(cell, ())):
        same = name and a["GNIS_NAME"] and name.lower() == a["GNIS_NAME"].lower()
        # The two maps are up to this far apart, and a differently named stream is another stream.
        reach = REACH if same else 0 if name and a["GNIS_NAME"] else 25
        if reach and closest((x, y), (x, y), c, d)[0] <= reach:
            causes |= {c.strip() for c in (a["SOURCE_CAU"] or "").split(";")}
    chemical = [label for pattern, label in CHEMICAL if any(re.search(pattern, c) and not c.endswith("SILTATION") for c in causes)]
    dirty = any(re.search(r"PATHOGENS|COLI|AGRICULTURE|SEWER|SEPTIC|NUTRIENTS", c) for c in causes)
    return " and ".join(chemical), dirty


def stream_points(trails):
    """Points for data/points.js, without the trails they are near."""
    chunks = batches(trails)
    streams = [f for f in along_routes(chunks, NHD + "3/query", 80, STREAM_FIELDS)
               if f["attributes"]["ftype"] in (STREAM, CHANNEL) and f["attributes"]["divdasqkm"]]
    polluted = defaultdict(list)
    for f in along_routes(chunks, PASDA + "DEP/MapServer/17/query", 80, "OBJECTID,GNIS_NAME,STR_ASSESS,SOURCE_CAU", maxAllowableOffset=0.00005):
        for line in map(metres, f["geometry"]["paths"]):
            for c, d in zip(line, line[1:]):
                for cell in cells(c, d):
                    polluted[cell].append((f["attributes"], c, d))
    water = along_routes(chunks, NHD + "9/query", 80, "permanent_identifier,gnis_name,ftype,fcode,areasqkm", maxAllowableOffset=0.00005)
    lakes = [f for f in water if f["attributes"]["ftype"] == LAKE and (f["attributes"]["gnis_name"] or f["attributes"]["areasqkm"] >= 0.01)]
    wide = [f for f in along_routes(chunks, NHD + "8/query", 60, "permanent_identifier,gnis_name,ftype,fcode,areasqkm", maxAllowableOffset=0.00005)
            if f["attributes"]["ftype"] == STREAM]
    regions = ask(PASDA + "DCNR2/MapServer/25/query", keep=True, f="json", where="1=1", outFields="SECTION_", outSR=4326,
                  maxAllowableOffset=0.002, geometryPrecision=4, returnGeometry="true")["features"]
    region = contains([(f["attributes"]["SECTION_"], f["geometry"]["rings"]) for f in regions])

    points = []

    def add(kind, name, level, x, y, miles=None):
        chemical, dirty = pollution(polluted, name, x, y)
        note = f"The state lists it as polluted by {chemical}. Boiling or filtering does not remove that." if chemical else \
            "The state lists it for farm or sewage pollution." if dirty else ""
        points.append(dict(layer="water", kind=kind, name=name or "", note=note, rate=level, at=[round(x / KX, 5), round(y / KY, 5)], xy=(x, y))
                      | ({"drains": float(f"{miles:.2g}") if miles < 10 else round(miles)} if miles else {}) | ({"bad": 1} if chemical else {}))

    # A mapped line through a lake is not a stream, so those are left to the lakes.
    in_lake = {f["attributes"]["permanent_identifier"] for f in water}
    streams = [f for f in streams if f["attributes"]["wbarea_permanent_identifier"] not in in_lake]
    shapes = [[metres(p) for p in f["geometry"]["paths"]] for f in streams]
    length = [sum(math.dist(c, d) for line in s for c, d in zip(line, line[1:])) for s in shapes]
    info = [f["attributes"] for f in streams]
    river = lambda n: info[n]["levelpathi"]
    taken = defaultdict(list)
    for _, n, at, x, y in spread(meetings(trails, shapes), river):
        miles = drained(info[n], at / length[n] if length[n] else 1)
        level = rate(miles, info[n]["fcode"] == INTERMITTENT, region(x / KX, y / KY) in DRY)
        add({4: "River or large stream", 3: "Reliable stream", 2: "Small stream", 1: "Trickle"}[level], info[n]["gnis_name"], level, x, y, miles)
        taken[river(n)].append((x, y))

    # The middle of a wide river can be far from a trail along its bank, so look for the banks too. They
    # have no name or size of their own: those come from the middle line.
    banks = [[metres(r) for r in f["geometry"]["rings"]] for f in wide]
    shore = spread(meetings(trails, banks), lambda n: 0, 2 * APART)

    def middle(m):
        _, n, _, x, y = m
        lines = ask(NHD + "3/query", keep=True, f="json", geometry=f"{x / KX:.5f},{y / KY:.5f}", inSR=4326, geometryType="esriGeometryPoint",
                    distance=600, units="esriSRUnit_Meter", outFields=STREAM_FIELDS, returnGeometry="false",
                    where=f"wbarea_permanent_identifier='{wide[n]['attributes']['permanent_identifier']}'")["features"]
        return max((f["attributes"] for f in lines), key=lambda a: a["divdasqkm"] or 0, default=None)

    with ThreadPoolExecutor(5) as pool:
        for (_, _, _, x, y), a in zip(shore, pool.map(middle, shore)):
            miles = (a and a["divdasqkm"] or 0) / SQUARE_MILE
            if miles >= 20 and all(math.dist((x, y), p) > 2 * APART for p in taken[a["levelpathi"]]):
                add("River or large stream", a["gnis_name"], 4, x, y, miles)
                taken[a["levelpathi"]].append((x, y))

    shores = [[metres(r) for r in f["geometry"]["rings"]] for f in lakes]
    for _, n, _, x, y in spread(meetings(trails, shores), lambda n: n, 2 * APART):
        add("Lake or pond", lakes[n]["attributes"]["gnis_name"], 4, x, y)
    return points
