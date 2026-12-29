"""What the build scripts share. Needs only Python itself."""
import hashlib
import json
import math
import time
import urllib.parse
import urllib.request
from collections import defaultdict
from itertools import accumulate, groupby
from pathlib import Path

DATA = Path(__file__).parent.parent / "data"
CACHE = Path(__file__).parent / "cache"
MILE = 1609.344
# Flat-earth metres per degree at 41 N: within 1% across Pennsylvania, plenty for these distances.
KX, KY = 111_320 * math.cos(math.radians(41)), 111_100
OVERPASS = "https://overpass-api.de/api/interpreter"
PASDA = "https://mapservices.pasda.psu.edu/server/rest/services/pasda/"
RCTC = "https://www.rachelcarsontrails.org/gis/"  # the Baker Trail and the Rachel Carson Trail
CELL = 1000  # metres: the squares the routes are filed under


WAITS, TIMEOUT = (3, 10, 30, 90, None), 300  # seconds before each new try, and for one answer


def ask(url, keep=False, **form):
    """Send a form (or nothing) and return the JSON reply.

    With keep, a reply is saved in scripts/cache/replies/ and used again next time. That is for
    things that rarely change, such as the height of the ground. Delete the folder to start afresh.
    """
    saved = CACHE / "replies" / (hashlib.sha1(json.dumps([url, form]).encode()).hexdigest() + ".json")
    if keep and saved.exists():
        return json.loads(saved.read_text(encoding="utf-8"))
    request = urllib.request.Request(url, urllib.parse.urlencode(form).encode() or None, {"User-Agent": "trail-map-build/1.0"})
    for wait in WAITS:
        try:
            with urllib.request.urlopen(request, timeout=TIMEOUT) as reply:
                data = json.load(reply)
            # These services report most failures inside a normal reply.
            problem = data.get("remark") or data.get("error")
        except (OSError, ValueError) as error:
            problem = error
        if not problem:
            break
        if wait is None:
            raise SystemExit(f"{url} did not answer: {problem}")
        time.sleep(wait)
    if keep:
        saved.parent.mkdir(parents=True, exist_ok=True)
        saved.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    return data


def load(name):
    """What an earlier script saved in the data folder."""
    source = (DATA / name).read_text(encoding="utf-8")
    return json.loads(source[source.index("{"):source.rindex(";")])


def load_trails():
    return load("trails.js")["trails"]


def save(name, variable, body):
    target = DATA / name
    target.write_text(f"window.{variable} = " + json.dumps(body, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(target, round(target.stat().st_size / 1e3), "KB")


def main_route(trail):
    """The trail's main route as [line, mile where it starts, its length in miles], in walking order.

    The lines in trails.js are slightly simplified, so their true lengths are stored beside them.
    """
    start = 0
    for line, miles in zip(trail["lines"], trail["legs"]):
        yield line, start, miles
        start += miles


def along(line, count):
    """count + 1 evenly spaced points along a line of [lon, lat]."""
    reach = [0]
    for (ax, ay), (bx, by) in zip(line, line[1:]):
        reach.append(reach[-1] + math.hypot((ax - bx) * KX, (ay - by) * KY))
    points, j = [], 0
    for i in range(count + 1):
        at = reach[-1] * i / count
        while j < len(line) - 2 and reach[j + 1] < at:
            j += 1
        k = (at - reach[j]) / ((reach[j + 1] - reach[j]) or 1)
        points.append([round(line[j][d] + (line[j + 1][d] - line[j][d]) * k, 6) for d in (0, 1)])
    return points


def runs(kinds, least, rank=lambda kind: kind):
    """Turn what a row of spots is like into [first spot, one past the last, kind].

    A run of fewer than `least` spots joins the longer run beside it. Of two equally long runs, the one with
    the higher rank counts, so that the answer does not depend on which end the row starts from.
    """
    found = [[1, kind] for kind in kinds]
    weight = lambda run: (run[0], rank(run[1]))
    while True:
        found = [[sum(n for n, _ in same), kind] for kind, same in groupby(found, key=lambda run: run[1])]
        small = min(found, key=weight)
        if len(found) == 1 or small[0] >= least:
            break
        i = next(i for i, run in enumerate(found) if run is small)
        max(found[max(0, i - 1):i] + found[i + 1:i + 2], key=weight)[0] += small[0]
        del found[i]
    ends = [0, *accumulate(n for n, _ in found)]
    return [(i, j, kind) for i, j, (_, kind) in zip(ends, ends[1:], found)]


def edge(i, spots, miles):
    """The mile where the i-th of some evenly spaced spots takes over from the one before it."""
    return 0 if i == 0 else miles if i == spots else (i - 0.5) * miles / (spots - 1)


def contains(areas):
    """A function that names the first of the areas, given as (name, rings), that holds a point."""
    boxed = [(name, [(min(y for _, y in r), max(y for _, y in r), max(x for x, _ in r), r) for r in rings]) for name, rings in areas]
    boxed = [(name, min(b[0] for b in rings), max(b[1] for b in rings), max(b[2] for b in rings), rings) for name, rings in boxed]

    def find(x, y):
        for name, south, north, east, rings in boxed:
            if south <= y <= north and x <= east:
                # Count the edges a line drawn due east from the point would cross.
                crossed = sum((ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax
                              for low, high, right, r in rings if low <= y <= high and x <= right
                              for (ax, ay), (bx, by) in zip(r, r[1:]))
                if crossed % 2:
                    return name
        return None
    return find


def index_routes(trails):
    """Every piece of every route, filed by the squares it crosses. A side trail's pieces have no mile."""
    grid = defaultdict(list)
    for t in trails:
        legs = list(main_route(t))
        for n, line in enumerate(t["lines"]):
            at = [(x * KX, y * KY) for x, y in line]
            size = [math.dist(a, b) for a, b in zip(at, at[1:])]
            _, start, miles = legs[n] if n < len(legs) else (None, None, None)
            done = 0
            for (ax, ay), (bx, by), length in zip(at, at[1:], size):
                mile = None if start is None else start + miles * done / sum(size)
                done += length
                piece = (ax, ay, bx, by, t["id"], mile, None if start is None else miles * length / sum(size))
                for i in range(int(min(ax, bx) // CELL), int(max(ax, bx) // CELL) + 1):
                    for j in range(int(min(ay, by) // CELL), int(max(ay, by) // CELL) + 1):
                        grid[i, j].append(piece)
    return grid


def near(grid, x, y, reach):
    """The trails within reach of a point, closest first, as [id, metres, mile].

    The distance is to the main route where that is within reach. Otherwise it is to a side trail,
    and there is no mile.
    """
    main, side = {}, {}
    i, j, span = int(x // CELL), int(y // CELL), math.ceil(reach / CELL)
    for u in range(i - span, i + span + 1):
        for v in range(j - span, j + span + 1):
            for ax, ay, bx, by, tid, mile, miles in grid.get((u, v), ()):
                dx, dy = bx - ax, by - ay
                size = dx * dx + dy * dy
                k = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / size)) if size else 0
                d = math.hypot(x - ax - k * dx, y - ay - k * dy)
                best = side if mile is None else main
                if d <= reach and d < best.get(tid, (math.inf,))[0]:
                    best[tid] = d, None if mile is None else round(mile + miles * k, 1)
    return sorted(([t, round(d), mile] for t, (d, mile) in (side | main).items()), key=lambda r: r[1])
