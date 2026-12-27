"""Find the side trails, connectors and alternates of the routes, with the colors of their blazes. Writes data/sides.js.

    python scripts/build_sides.py           asks every source again
    python scripts/build_sides.py --saved   uses the replies from the last run with --saved

Run it after build_trails.py and build_points.py. Needs only Python itself.

A path counts as a side trail if it has a name or a blaze color, touches a mapped route and is not a road. Where it runs
along a main route, that part is left out, so that the main route is the only line there. Colors come from the first of
these that has one: blazes.py (trail clubs, state forests and state park pages), the state's survey of its park trails,
the Appalachian Trail Conservancy, and OpenStreetMap. No color is ever guessed: a trail without a source gets none.
"""
import colorsys
import math
import re
import sys
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from itertools import accumulate

from blazes import ALIASES, CONNECTORS, KNOWN, PARKS, PLACES, SHELTERS, SYSTEMS, UNNAMED
from common import KX, KY, MILE, OVERPASS, ask, contains, load, main_route, save

SAVED = "--saved" in sys.argv
BOXES = [f"39.65,{west},42.35,{west + 1}" for west in (-80.6, -79.6, -78.6, -77.6, -76.6, -75.6)]
PATHS = "^(path|footway|steps|bridleway|cycleway|track)$"
WAYS = '[out:json][timeout:280][bbox:{}];way[highway~"' + PATHS + '"][~"^(name|colour|osmc:symbol|blaze)$"~"."];out tags geom;'
ROUTES = '[out:json][timeout:280][bbox:39.65,-80.6,42.35,-74.6];rel[route~"^(hiking|foot|walking)$"];out body;'
MEMBERS = '[out:json][timeout:280][bbox:39.65,-80.6,42.35,-74.6];rel[route~"^(hiking|foot|walking)$"][name]->.r;way(r.r)[highway];out tags geom;'
APPALACHIAN = "https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/ANST_Facilities/FeatureServer/6/query"
NORTH_COUNTRY = "https://services2.arcgis.com/UfGVyqUm4GHa2zrj/arcgis/rest/services/trls_other/FeatureServer/2/query"
MID_STATE = "https://services3.arcgis.com/QhHiDuPJvXaEOuSa/arcgis/rest/services/MidState_Trail/FeatureServer/6/query"
PARK_TRAILS = "https://gis.dcnr.pa.gov/agsprod/rest/services/Parks/StateParksTrailsSimplifiedPortal/MapServer/0/query"

STEP, CELL = 10, 50     # metres: how far apart the spots along a line are, and the squares they are filed under
TOUCH = 45              # a path that comes this close to a route touches it: surveys differ by that much
SAME = 25               # lines this close together are the same path
CROSSING = 80           # but not if they stay together for less than this
SHORTEST, LONGEST = 80, 12.6 * MILE
COLORS = ["white", "yellow", "orange", "red", "blue", "green", "teal", "purple", "pink", "brown", "black", "gray"]
OTHER_WORDS = {"grey": "gray", "lavender": "purple", "violet": "purple", "lime": "green", "gold": "yellow"}

ROAD = re.compile(r"\b(road|rd|street|st|lane|ln|drive|dr|avenue|ave|driveway|highway|turnpike|boulevard|pike)\.?( [\[(].*[\])]| #?\d+)?$", re.I)
NOT_FOR_HIKERS = re.compile(r"\b(atv|snowmobiles?|mountain bike|mtb|jeep|zip ?line|private|illegal|power ?line|right.of.way|row|runway|sidewalk|walking track)\b"
                            r"|rail.?trail|railroad$|railway$|^pipeline|pipeline$|greenway|heritage trail|schuylkill river|great allegheny|towpath", re.I)
# What is not a side trail: the mapped trails under all their names, routes of long ago, numbers of forest roads, and
# long-distance trails that are not side trails of anything.
MAIN = re.compile(r"mid.?state trail|appalachian (national scenic )?trail|north country|horse-shoe trail|tuscarora trail|mason.?dixon trail|baker trail"
                  r"|quehanna trail$|donut hole trail|susquehannock trail|standing stone trail|laurel highlands hiking trail$|^loyalsock (canyon vista )?trail|chuck keiper"
                  r"|black forest trail$|allegheny front trail|gerard hiking|tracy ridge|bucktail path|thunder swamp|west rim trail$|old loggers path"
                  r"|lost turkey trail$|pinchot trail( system)?$|raccoon (creek )?loop|saylor trail( - .*)?$|conestoga trail|rachel carson trail|warrior trail$"
                  r"|great eastern|tuscalachian|potomac heritage|finger lakes|enola low grade|abandoned penn|\(historical\)|\(nct\)$|^donut hole$|^(route |t-)?\d+$", re.I)
COLLECTION = re.compile(r"hiki?ing$|hiking trails$|park trails$|trail system$", re.I)


def fetch(url, **form):
    return ask(url, keep=SAVED, **form)


# ---------- colors ----------
def words(text):
    """The colors named in a text, in order."""
    found = [OTHER_WORDS.get(w, w) for w in re.findall(r"[a-z]+", (text or "").lower())]
    return tuple(dict.fromkeys(w for w in found if w in COLORS))


def color_of(value):
    """The blaze color for a color tag, which is a word or a number like #ff6300."""
    if not re.fullmatch(r"#[0-9a-f]{6}", value.strip(), re.I):
        return words(value)[:1]
    r, g, b = (int(value.strip()[i:i + 2], 16) / 255 for i in (1, 3, 5))
    hue, light, much = colorsys.rgb_to_hls(r, g, b)
    if much < 0.15 or light > 0.97:
        return ("white",) if light > 0.9 else ("gray",) if light > 0.35 else ("black",)
    return next((name,) for end, name in [(15, "red"), (43, "orange"), (70, "yellow"), (170, "green"), (256, "blue"), (295, "purple"), (345, "pink"), (361, "red")] if hue * 360 < end)


def tagged(tags):
    """The blaze in OpenStreetMap's tags. A symbol such as yellow:yellow_round::X:red is a red X on a yellow disk."""
    symbol = tags.get("osmc:symbol", "").lower()
    shape, parts = re.search(r"([a-z]+)_\w+", symbol), symbol.split(":")
    main = words(shape[1])[:1] if shape and words(shape[1]) else color_of(tags["colour"]) if tags.get("colour") else color_of(parts[0]) if symbol else words(tags.get("blaze"))[:1]
    letters = words(parts[-1])[:1] if len(parts) >= 5 and parts[-2] else ()
    return tuple(dict.fromkeys(main + letters)) or None


def written(text):
    """A color from blazes.py: () for no blazes, None for not known."""
    return None if not text else () if text == "no" else words(text)


# ---------- names ----------
def apart(a, b):
    """How many metres two places are apart, given as [lon, lat]."""
    return math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY)


def plain(name):
    """A name without the parts that sources write differently."""
    name = re.sub(r"[’'`.]", "", name.lower().replace("&", "and"))
    return " ".join(w for w in re.findall(r"[a-z0-9]+", name) if w not in {"trail", "trails", "the", "path", "loop"}) or name


def tidy(name):
    name = ALIASES.get(name, name)
    name = re.sub(r"^LHHT - ", "", name).replace("’", "'").rstrip("?").strip()
    name = re.sub(r"\s*[\[(](?:%s)[\])]" % "|".join(COLORS), "", name, flags=re.I)
    name = re.sub(r"\btrail\b", "Trail", re.sub(r"\bTraill\b", "Trail", name))
    return re.sub(r"^\(no name\).*$|^(foot|hiking|walking)?\s*(path|trail)$", "", name, flags=re.I)


def same_word(name, trail):
    """Whether a path has the name of the trail that it touches, such as Horseshoe Trail beside the Horse-Shoe Trail."""
    return plain(name).replace(" ", "") == plain(trail).replace(" ", "")


def said(name):
    """The blaze color that is part of a name, such as Lake Trail [Blue] or Teal-Blazed Trail."""
    told = re.search(r"[\[(](%s)[\])]" % "|".join(COLORS), name, re.I) or re.match(r"(%s)([- ]blazed)?( loop)? trail\b" % "|".join(COLORS), name, re.I)
    return words(told[1]) if told else None


PARK_BLAZES = {(park, plain(name)): written(color) for park, rows in PARKS.items() for color, names in rows.items() for name in names.split(", ")}


# ---------- lines ----------
class Spots:
    """Finds which of many spots are close to a place."""
    def __init__(self):
        self.grid = defaultdict(list)

    def add(self, spots, what):
        for (x, y), v in zip(spots, what):
            self.grid[int(x // CELL), int(y // CELL)].append((x, y, v))

    def near(self, x, y, reach):
        i, j = int(x // CELL), int(y // CELL)
        for u in (i - 1, i, i + 1):
            for v in (j - 1, j, j + 1):
                for a, b, what in self.grid.get((u, v), ()):
                    d = math.hypot(a - x, b - y)
                    if d <= reach:
                        yield d, what


def walk(line):
    """A line of [lon, lat] as flat metres, with a spot at least every STEP metres."""
    at, spots = [(x * KX, y * KY) for x, y in line], []
    for a, b in zip(at, at[1:]):
        n = max(1, math.ceil(math.dist(a, b) / STEP))
        spots += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
    return spots + at[-1:]


def size(spots):
    return sum(map(math.dist, spots, spots[1:]))


def chain(lines):
    """Join lines end to end wherever exactly two of them meet."""
    lines = [list(map(tuple, line)) for line in lines]
    ends = defaultdict(set)
    for i, line in enumerate(lines):
        ends[line[0]].add(i)
        ends[line[-1]].add(i)
    for spot in list(ends):
        if len(ends[spot]) != 2:
            continue
        i, j = ends[spot]
        a, b = lines[i], lines[j]
        if a[0] == a[-1] or b[0] == b[-1]:
            continue
        a = a if a[-1] == spot else a[::-1]
        b = b if b[0] == spot else b[::-1]
        lines[i], lines[j] = a + b[1:], None
        ends[b[-1]].discard(j)
        ends[b[-1]].add(i)
    return [line for line in lines if line]


def without(spots, taken):
    """The parts of a line whose spots are not taken. It may cross what is taken, but not run along it."""
    runs = []
    for spot, hit in zip(spots, taken):
        if runs and runs[-1][0] == hit:
            runs[-1][1].append(spot)
        else:
            runs.append([hit, [spot]])
    joined = []
    for n, (hit, some) in enumerate(runs):
        # A short stretch along a main route is a crossing. A short one off it, in between, is a survey that wobbles.
        inner = 0 < n < len(runs) - 1
        hit = hit and not (inner and size(some) < CROSSING) or not hit and inner and size(some) < CROSSING / 2
        if joined and joined[-1][0] == hit:
            joined[-1][1].extend(some)
        else:
            joined.append([hit, list(some)])
    kept = []
    for n, (hit, some) in enumerate(joined):
        if not hit:  # reach back a little, to touch the main route's line
            kept.append((joined[n - 1][1][-3:] if n else []) + some + (joined[n + 1][1][:3] if n + 1 < len(joined) else []))
    return kept


def simple(spots, reach=5):
    """Leave out spots that are within reach of the line without them (Douglas-Peucker)."""
    keep, stack = {0, len(spots) - 1}, [(0, len(spots) - 1)]
    while stack:
        i, j = stack.pop()
        (ax, ay), (bx, by) = spots[i], spots[j]
        dx, dy = bx - ax, by - ay
        long = dx * dx + dy * dy
        far, at = reach, None
        for k in range(i + 1, j):
            x, y = spots[k][0] - ax, spots[k][1] - ay
            t = max(0, min(1, (x * dx + y * dy) / long)) if long else 0
            d = math.hypot(x - t * dx, y - t * dy)
            if d > far:
                far, at = d, k
        if at:
            keep.add(at)
            stack += [(i, at), (at, j)]
    return [[round(spots[k][0] / KX, 5), round(spots[k][1] / KY, 5)] for k in sorted(keep)]


# ---------- sources ----------
def openstreetmap():
    """Named or blazed paths as (name, blaze, lines), the ones from a mapped hiking route first."""
    ways = {}
    for query in [MEMBERS, *(WAYS.format(box) for box in BOXES)]:
        for e in fetch(OVERPASS, data=query)["elements"]:
            if e["type"] == "way" and len(e.get("geometry", [])) > 1:
                ways[e["id"]] = e["tags"], [(p["lon"], p["lat"]) for p in e["geometry"]]
    closed = lambda t: t.get("foot") in {"no", "private"} or t.get("access") in {"no", "private"} and t.get("foot") not in {"yes", "designated", "permissive"}
    ways = {i: (t, line) for i, (t, line) in ways.items() if not closed(t)}
    routes, colors, groups = [], defaultdict(list), defaultdict(list)
    for e in fetch(OVERPASS, data=ROUTES)["elements"]:
        name, blaze = e["tags"].get("name", ""), tagged(e["tags"])
        ids = [m["ref"] for m in e["members"] if m["type"] == "way" and m["ref"] in ways]
        if not name or not ids or MAIN.search(name) or COLLECTION.search(name) or NOT_FOR_HIKERS.search(name):
            continue
        routes.append(plain(tidy(name)))
        for i in ids:
            groups[plain(tidy(name))].append((tidy(name), blaze or said(name), i))
            colors[i].append((plain(tidy(name)), blaze))
    for i, (t, line) in ways.items():
        name = re.sub(r"^.* (hiking|park) trails$", "", t.get("name", ""), flags=re.I)  # the name of all of them together says nothing
        blaze = tagged(t) or said(name)
        if not re.match(PATHS, t["highway"]) or MAIN.search(name) or name in ALIASES and MAIN.search(ALIASES[name]):
            continue
        if not blaze and (not name or ROAD.search(name) or NOT_FOR_HIKERS.search(name) or t.get("informal") == "yes"):
            continue
        blaze = next((c for key, c in colors[i] if c and key == plain(tidy(name))), None) or blaze or (next((c for _, c in colors[i] if c), None) if not colors[i][1:] and name else None)
        groups[plain(tidy(name)) if tidy(name) else f"unnamed {i}"].append((tidy(name), blaze, i))
    out = []
    for key, some in groups.items():
        # The same name is used in several places. Ways whose boxes come within a few hundred metres belong together.
        boxes = {}
        for _, _, i in some:
            xs, ys = [p[0] * KX for p in ways[i][1]], [p[1] * KY for p in ways[i][1]]
            wide = 4000 if some[0][0] in KNOWN else 300
            boxes[i] = min(xs) - wide, min(ys) - wide, max(xs) + wide, max(ys) + wide
        left = set(boxes)
        while left:
            todo, one = [left.pop()], set()
            while todo:
                a = todo.pop()
                one.add(a)
                meets = {b for b in left if boxes[a][0] < boxes[b][2] and boxes[b][0] < boxes[a][2] and boxes[a][1] < boxes[b][3] and boxes[b][1] < boxes[a][3]}
                left -= meets
                todo += meets
            told = Counter()
            for _, blaze, i in some:
                if i in one and blaze:
                    told[blaze] += size(walk(ways[i][1]))
            bike = sum(size(walk(ways[i][1])) for i in one if ways[i][0]["highway"] == "cycleway")
            name = Counter(n for n, _, i in some if i in one).most_common(1)[0][0]
            out.append(dict(name=name, blaze=told.most_common(1)[0][0] if told else None, by="osm", lines=chain(ways[i][1] for i in one), bike=bike, route=key in routes))
    return sorted(out, key=lambda s: not s["route"])


def features(url, fields, **more):
    reply = fetch(url, where="1=1", outFields=fields, outSR=4326, geometryPrecision=6, f="geojson", **more)
    for f in reply["features"]:
        shape = f["geometry"] or {"type": ""}
        lines = [shape["coordinates"]] if shape["type"] == "LineString" else shape["coordinates"] if shape["type"] == "MultiLineString" else []
        yield {k: v.strip() if isinstance(v, str) else v for k, v in f["properties"].items()}, [[(p[0], p[1]) for p in line] for line in lines if len(line) > 1]


def appalachian_trail():
    """The official side trails of the Appalachian Trail."""
    codes, out = [(), ("blue",), ("white",), ("red",), ("orange",), ("yellow",), ("green",), ("purple",), ("black",), None], []
    for f, lines in features(APPALACHIAN, "Name,Blaze,Type,Status,Publish,Comments", geometry="-80.6,39.65,-74.6,42.35", geometryType="esriGeometryEnvelope", inSR=4326):
        name = re.sub(r"\s*S[i]?de Trail$", "", f["Name"] or "").replace(" (PA)", "")
        if not lines or re.search(r"tent pad|privy", name, re.I):
            continue
        blaze = codes[int(f["Blaze"])] if str(f["Blaze"]).isdigit() else None
        blaze = blaze if blaze is not None else words(f["Comments"])[:1] or None
        there = re.search(r"shelters?|campsite|parking area|vista|water source|spring|overlook", name, re.I)
        name = re.sub(r"\bMtn\b", "Mountain", re.sub(r"\bRd\b", "Road", re.sub(r"\s+\d$", "", name)))
        name = f"To {name}".replace("Water Source", "water").replace("Parking Area", "parking") if there else name if re.search(r"trail$|bypass$", name, re.I) else f"{name} Trail"
        out.append(dict(name=name, blaze=blaze, by="atc", lines=chain(lines), lend=f["Publish"] != "Yes", close=8, least=35))
    return sorted(out, key=lambda s: -sum(size(walk(line)) for line in s["lines"]))


def state_parks():
    """The trails in state parks, with the blazes from the park's page or, failing that, from the state's survey."""
    ids = sorted(fetch(PARK_TRAILS, where="1=1", returnIdsOnly="true", f="json")["objectIds"])
    parts = [",".join(map(str, ids[i:i + 150])) for i in range(0, len(ids), 150)]
    read = lambda some: list(features(PARK_TRAILS, "Name,Park_ForestName,BlazeColor,BlazeColor2,Hiking,VisiblePublic", objectIds=some, maxAllowableOffset=0.00001))
    trails = defaultdict(lambda: ([], Counter(), Counter()))
    with ThreadPoolExecutor(3) as pool:
        for f, lines in (row for part in pool.map(read, parts) for row in part):
            name, park = f["Name"] or "", re.sub(r" (State Park|Conservation Area|Preserve|Environmental Education Center).*$", "", f["Park_ForestName"] or "")
            if not lines or f["Hiking"] in {"Prohibited", "Unknown"} or f["VisiblePublic"] == "No" or not name or COLLECTION.search(name) or MAIN.search(name) and park != "Gifford Pinchot" or NOT_FOR_HIKERS.search(name) and not re.search("ski", name, re.I) or re.search(r"unnamed|social|mowed|pave[d]?|grass path|access path|parking|dam$|campground|bike|equestrian|multi-use|lot\b", name, re.I):
                continue
            known, votes, spellings = trails[park, plain(name)]
            known += lines
            spellings[tidy(name)] += 1
            first, second = f["BlazeColor"] or "", f["BlazeColor2"] or ""
            blaze = () if first == "None" and not words(second) else tuple(dict.fromkeys(words(first) + words(second))) or None
            if blaze is not None:
                votes[blaze] += sum(size(walk(line)) for line in lines)
    out = []
    for (park, key), (lines, votes, spellings) in trails.items():
        blaze = PARK_BLAZES.get((park, key), votes.most_common(1)[0][0] if votes else None)
        out.append(dict(name=spellings.most_common(1)[0][0], blaze=blaze, by="park", lines=chain(lines), sure=(park, key) in PARK_BLAZES))
    # Connectors in Oil Creek State Park have one name on the state's map. Take them apart again.
    for s in [s for s in out if s["name"] == "Connector Trail" and s["blaze"] == ("white",) and s["lines"][0][0][0] < -79.6]:
        out.remove(s)
        parts = defaultdict(list)
        for line in s["lines"]:
            x, y = line[len(line) // 2]
            parts[min(CONNECTORS, key=lambda c: math.hypot((c[1] - x) * KX, (c[2] - y) * KY))[0]].append(line)
        out += [dict(s, name=name, lines=lines) for name, lines in parts.items()]
    return out


def clubs():
    """Side trails on the maps of the Mid State Trail Association (2009) and the North Country Trail Association."""
    spurs = defaultdict(list)
    for f, lines in features(MID_STATE, "MST_Name,Blaze_Colo"):
        spurs[f["MST_Name"], words(f["Blaze_Colo"])] += lines
    out = [dict(name=name, blaze=blaze or None, by="club", lines=chain(lines), note="A side trail of the Mid State Trail. This line is from the trail club’s map of 2009.") for (name, blaze), lines in spurs.items() if name]
    for f, lines in features(NORTH_COUNTRY, "seg_name", geometry="-80.6,39.65,-74.6,42.35", geometryType="esriGeometryEnvelope", inSR=4326):
        if lines:
            name = (f["seg_name"] or "").replace("Cemetry", "Cemetery").replace("spur trail", "Spur")
            out.append(dict(name=re.sub(r"^(.*Shelter) Spur$", r"To \1", name), blaze=None, by="club", lines=chain(lines), least=50))
    return out


# ---------- putting them together ----------
def main():
    data = load("trails.js")
    trails = {t["id"]: t for t in data["trails"]}
    points = [p for p in load("points.js")["points"] if p["layer"] in {"shelter", "camp", "parking"}]
    inside = contains([("PA", data["outline"])])
    route, own, taken = Spots(), Spots(), Spots()
    rough = set()  # the square kilometres near a route
    for t in data["trails"]:
        for line, start, miles in main_route(t):
            spots = walk(line)
            done = [0, *accumulate(map(math.dist, spots, spots[1:]))]
            route.add(spots, [(t["id"], start + miles * d / (done[-1] or 1)) for d in done])
            rough |= {(int(x // 1000) + i, int(y // 1000) + j) for x, y in spots for i in (-1, 0, 1) for j in (-1, 0, 1)}
        for line in t["lines"][len(t["legs"]):]:
            spots = walk(line)
            own.add(spots, [t["id"]] * len(spots))
            rough |= {(int(x // 1000), int(y // 1000)) for x, y in spots}
    sides = []

    def add(s):
        """File a side trail, or the part of it that is new, and pass its color on to the one that is there already."""
        s.setdefault("close", SAME)
        known = KNOWN.get(s["name"], {})
        if s["name"] in PLACES and apart(s["lines"][0][0], PLACES[s["name"]]) > 15_000:
            known = {}
        if not known and not any((int(x * KX // 1000), int(y * KY // 1000)) in rough for line in s["lines"] for x, y in line):
            return
        spots = [walk(line) for line in s["lines"] + known.get("lines", [])]
        total = sum(map(size, spots))
        if s.get("bike", 0) > total / 2 and not s["blaze"] or total > LONGEST and s["by"] != "club":
            return
        belongs = Counter(tid for line in spots for x, y in line for tid in {what for _, what in own.near(x, y, SAME)})
        count = sum(map(len, spots))
        part_of = {tid for tid, n in belongs.items() if n > 0.4 * count} | set(known.get("trails", []))
        touched = {tid for line in spots for x, y in line for _, (tid, _) in route.near(x, y, TOUCH)}
        if not part_of and not touched or any(same_word(s["name"], trails[tid]["name"]) for tid in touched):
            return
        covers = Counter(n for line in spots for x, y in line for n in {n for _, n in taken.near(x, y, 15 if s["by"] == "osm" else SAME)})
        parts = [part for line in spots for part in without(line, [any(True for _ in route.near(x, y, s["close"])) for x, y in line])]
        if covers:
            n, share = covers.most_common(1)[0]
            other = sides[n]
            same_name = plain(s["name"]) == plain(other["name"])
            if share > 0.6 * count or same_name:
                # The state's word on its own park trails, and the Conservancy's on theirs, count for more than a volunteer's.
                mutual = sum(1 for part in other["parts"] for x, y in part[::3] if any(math.hypot(x - a, y - b) < 40 for line in spots for a, b in line[::3])) > 0.5 * sum(len(part[::3]) for part in other["parts"])
                if s["blaze"] is not None and (other["blaze"] is None or s["by"] != "osm" and (mutual or same_name) and not other.get("fixed")):
                    if mutual or same_name:
                        other["blaze"], other["by"] = s["blaze"], s["by"]
                if not other["name"] and mutual:
                    other["name"] = s["name"]
                if share > 0.6 * count and s["by"] != "own":
                    return
            parts = [p for part in parts for p in without(part, [any(True for _ in taken.near(x, y, 15 if s["by"] == "osm" else SAME)) for x, y in part])]
        if s.get("lend"):
            return
        parts = [part for part in parts if size(part) >= s.get("least", SHORTEST) and any(inside(x / KX, y / KY) for x, y in part[::20])]
        if not parts:
            return
        blaze, by = (written(known["blaze"]), known.get("by", "club")) if known.get("blaze") else (s["blaze"], s["by"])
        sides.append(dict(s, parts=parts, blaze=blaze, by=by, fixed=bool(known.get("blaze")), note=known.get("note") or s.get("note"), of=part_of, reach=1300 if known.get("trails") else 400 if part_of else TOUCH + 15))
        for part in parts:
            taken.add(part, [len(sides) - 1] * len(part))

    for source in (openstreetmap, appalachian_trail, state_parks, clubs):
        before = len(sides)
        for s in source():
            add(s)
        print(source.__name__, len(sides) - before, "side trails")
    # What is left of the lines that belong to a trail but are not on its main route.
    for t in data["trails"]:
        first = len(sides)
        for line in chain(t["lines"][len(t["legs"]):]):
            add(dict(name="", blaze=None, by="own", lines=[line], least=60))
        sides[first:] = name_the_rest(t, together(sides[first:], lambda a, b: True, 400), sides[:first], points)
    for s in sides:
        s["name"] = s["name"] or leads_to(s, points)[0]
    # Trails of one name that a road, a main route or a gap in the map has cut into parts.
    sides = together(sides, lambda a, b: a["name"] and plain(a["name"]) == plain(b["name"]) and (a["blaze"] == b["blaze"] or None in (a["blaze"], b["blaze"])), 1600)

    out = []
    for s in sides:
        meets = defaultdict(set)
        for part in s["parts"]:
            ends = [part[0], part[-1]]
            for x, y in ends:
                best = {}
                for d, (tid, mile) in route.near(x, y, CELL) if s["reach"] <= 60 else wide(route, x, y, s["reach"], s["of"]):
                    if d < best.get(tid, (1e9,))[0]:
                        best[tid] = d, mile
                for tid, found in best.items():
                    meets[tid].add(found)
            # The places where it crosses a main route.
            last = {}
            for n, (x, y) in enumerate(part):
                for d, (tid, mile) in route.near(x, y, 12):
                    if tid not in last or n - last[tid][0] > 20:
                        last[tid] = [n]
                        meets[tid].add((d, mile))
                    last[tid][0] = n
        blaze, by = s["blaze"], s["by"]
        for tid in s["of"]:
            meets.setdefault(tid, set())
            if blaze is None and tid in SYSTEMS:
                blaze, by = written(SYSTEMS[tid]), "own"
        if not meets:
            continue
        places = []
        for tid, some in meets.items():
            kept, least = [], 0.12 if s["reach"] <= 60 else 1.3
            for _, mile in sorted(some):
                if all(abs(mile - m) > least for m in kept):
                    kept.append(mile)
            places.append([tid, *(round(min(mile, trails[tid]["mapped"]), 2) for mile in sorted(kept))])
        lines = [simple(part) for part in s["parts"]]
        row = dict(name=s["name"], miles=round(sum(map(size, s["parts"])) / MILE, 2), meets=sorted(places, key=lambda p: (len(p) == 1, p[0])), lines=lines)
        if blaze is not None:
            row["blaze"] = "/".join(blaze) or "none"
            row["by"] = by
        if s["note"]:
            row["note"] = s["note"]
        out.append(row)
    out.sort(key=lambda s: (s["meets"][0][0], s["meets"][0][1] if len(s["meets"][0]) > 1 else 0))
    print(len(out), "side trails,", round(sum(s["miles"] for s in out)), "miles,", sum("blaze" in s for s in out), "with a known blaze")
    save("sides.js", "SIDE_DATA", {"sides": out})


def together(sides, alike, reach):
    """Join side trails that are alike and come within reach of each other."""
    left, out = list(sides), []
    while left:
        one, more = left.pop(0), True
        while more:
            more = [s for s in left if alike(one, s) and any(math.dist(a, b) < reach for p in one["parts"] for a in p[::5] + p[-1:] for q in s["parts"] for b in q[::5] + q[-1:])]
            for s in more:
                left.remove(s)
                told = one if one["blaze"] is not None or s["blaze"] is None else s
                one = dict(one, parts=one["parts"] + s["parts"], blaze=told["blaze"], by=told["by"], note=one["note"] or s["note"], of=one["of"] | s["of"], reach=max(one["reach"], s["reach"]))
        out.append(one)
    return out


def name_the_rest(trail, rest, sides, points):
    """Say what the nameless lines of a trail are: paths at one of its shelters, or what blazes.py calls them."""
    kept = []
    for s in rest:
        middle = [[x / KX, y / KY] for part in s["parts"] for x, y in part[::10]]
        name, note = next(((name, note) for tid, place, name, note in UNNAMED if tid == trail["id"] and min(apart(place, at) for at in middle) < 3000), ("", None))
        beside = [o for o in sides if trail["id"] in SHELTERS and "Shelter" in o["name"] and min(math.dist(a, b) for p in s["parts"] for a in p[::3] for q in o["parts"] for b in q[::3] + q[-1:]) < 300]
        if beside and not name:  # the other paths at a shelter area belong to the one that leads there
            beside[0]["parts"] += s["parts"]
            continue
        if not name:
            name, layer = leads_to(s, points)
            if layer == "shelter" and trail["id"] in SHELTERS:
                s = dict(s, blaze=written(SHELTERS[trail["id"]]))
        if name or sum(map(size, s["parts"])) > 160:  # shorter ones are only a second survey of the same path
            kept.append(dict(s, name=name, note=note))
    return kept


def leads_to(s, points):
    """A name for a path that ends at a shelter, a campsite or a parking area, and which of them it is."""
    ends = [[x / KX, y / KY] for part in s["parts"] for x, y in (part[0], part[-1])]
    reach = lambda p: min(apart(p["at"], end) for end in ends)
    close = sorted((p for p in points if reach(p) < 60), key=lambda p: (p["layer"] == "parking", reach(p)))
    if not close:
        return "", ""
    p = close[0]
    return ("To parking" if p["layer"] == "parking" else f"To {p['name']}" if p.get("name") else f"To a {p['kind'].lower()}"), p["layer"]


def wide(route, x, y, reach, of):
    """The closest spot of each of some routes, looking further away than Spots.near does."""
    span = math.ceil(reach / CELL)
    i, j = int(x // CELL), int(y // CELL)
    for u in range(i - span, i + span + 1):
        for v in range(j - span, j + span + 1):
            for a, b, what in route.grid.get((u, v), ()):
                d = math.hypot(a - x, b - y)
                if d <= reach and what[0] in of:
                    yield d, what


if __name__ == "__main__":
    main()
