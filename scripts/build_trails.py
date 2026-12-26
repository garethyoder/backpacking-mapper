"""Turn scripts/cache/ into data/trails.js, the route file the map loads.

    python scripts/build_trails.py             all trails
    python scripts/build_trails.py saylor ...  only check these, without writing the file

Every line comes from the group that looks after the trail, OpenStreetMap, Pennsylvania DCNR or USGS.
Nothing is drawn by hand: where no source has a trail's route, the map shows a break and the trail is
marked partial.
"""
import json
import re
import sys
from itertools import combinations
from pathlib import Path

import geopandas as gpd
import numpy as np
import shapely
from scipy.cluster.hierarchy import fcluster, linkage
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial.distance import squareform

from roads import on_roads

ROOT = Path(__file__).parent.parent
CACHE = Path(__file__).parent / "cache"
MILE = 1609.344
METRIC = 32618  # UTM 18N; lengths across PA are within about 0.3%
SAME_ROUTE = 100  # metres: closer than this, the two sources describe the same path
JOIN = 200  # metres: loose ends closer than this are joined; anything wider is a break in the route
STEP = 50  # metres: longest space between points when finding the way along a route
SPARSE = 400  # metres: OpenStreetMap points further apart than this may be hiding bends
BEND = 40  # metres: another source must stray further than this from the straight line to show a bend
SKIP = re.compile(r"historical|planned|road\b|lane\b|\bdrive\b|highway|private|connector|connecting|court|spur", re.I)

KTA = "https://www.kta-hike.org/"
DCNR = "https://www.pa.gov/agencies/dcnr/recreation/"

# id, name, listed miles (number used for the coverage check), miles as listed, type, where, note, link,
# USGS name pattern, OSM name pattern. With both, USGS is used first and OSM fills its gaps.
TRAILS = [
    ("mid-state", "Mid State Trail", 319, "319", "Point to point", "Maryland line to New York line, through central PA", "Longest trail in the list", KTA + "mid-state-trail.html", r"^mid state trail$", r"mid[- ]state trail"),
    ("appalachian", "Appalachian Trail", 230, "230 in PA", "Point to point", "South Mountain to Delaware Water Gap", "Shelters along the route; state game lands restrict camping", KTA + "appalachian-trail.html", r"^appalachian national scenic trail$", None),
    ("north-country", "North Country Trail", None, "180 to 300 in PA", "Point to point", "Allegheny Reservoir to the Ohio line, northwest PA", "Sources disagree on PA mileage; 96 miles are in Allegheny National Forest", KTA + "north-country-national-scenic-trail.html", r"^north country national scenic$", r"north country"),
    ("tuscarora", "Tuscarora Trail", 110, "110 in PA", "Point to point", "Near Carlisle to the Maryland line", "252 miles in all, ending in Virginia", KTA + "tuscarora-trail.html", r"^tuscarora trail$", r"(?<!of )tuscarora trail"),
    ("donut-hole", "Donut Hole Trail", 94.2, "94.2 (DCNR: 90)", "Point to point", "Jericho to Farrandsville, Sproul State Forest", "", KTA + "donut-hole-trail.html", r"^donut hole trail$", r"^donut hole( trail)?$|\(donut hole trail\)"),
    ("susquehannock", "Susquehannock Trail System", 83.4, "83.4 (DCNR: 85)", "Loop", "Mostly Potter County, Susquehannock State Forest", "", KTA + "susquehannock-trail.html", r"^susquehannock trail system$", None),
    ("standing-stone", "Standing Stone Trail", 80, "80+", "Point to point", "Cowans Gap State Park to the Mid State Trail", "Some southern segments close in hunting season", "https://standingstonetrail.org/about", r"^standing stone trail$", r"^standing stone trail"),
    ("quehanna", "Quehanna Trail", 73.7, "73.7 (DCNR: 75)", "Loop", "From Parker Dam State Park, Moshannon and Elk State Forests", "DCNR lists the Mosquito Creek Bridge as temporarily closed", KTA + "quehanna-trail.html", None, r"^quehanna trail"),
    ("laurel-highlands", "Laurel Highlands Hiking Trail", 70, "70", "Point to point", "Ohiopyle to the Conemaugh Gorge near Johnstown", "Camp only at the 8 shelter areas; reservation and fee required", DCNR + "what-to-do/hiking/laurel-highlands-hiking-trail", None, r"laurel highlands hiking"),
    ("loyalsock", "Loyalsock Trail", 59.2, "59.2", "Point to point", "Near Montoursville to near Ringdale, Lycoming and Sullivan Counties", "", KTA + "loyalsock-trail.html", r"^loyalsock trail$", None),
    ("chuck-keiper", "Chuck Keiper Trail", 47.3, "47.3 (DCNR: 52.8)", "Loop", "Sproul State Forest", "Splits into a 31.2-mile west loop and a 22.7-mile east loop", KTA + "chuck-keiper-trail.html", r"chuck keiper", r"chuck keiper"),
    ("black-forest", "Black Forest Trail", 42.8, "42.8 (DCNR: 42.1)", "Loop", "From Slate Run, mainly Lycoming County", "", KTA + "black-forest-trail.html", r"^black forest trail$", None),
    ("allegheny-front", "Allegheny Front Trail", 41.8, "41.8", "Loop", "Around Black Moshannon State Park, Centre County", "", KTA + "allegheny-front-trail.html", r"^allegheny front trail$", None),
    ("gerard", "Gerard Hiking Trail", 36, "36", "Loop", "Oil Creek State Park", "Two shelter areas; reservation and fee required", DCNR + "where-to-go/state-parks/find-a-park/oil-creek-state-park/hiking", None, r"^gerard hiking trail"),
    ("tracy-ridge", "Tracy Ridge Trail System", 33.7, "33.7", "Network", "Allegheny National Forest", "The usual outer loop is only 10.3 miles, and uses part of the North Country Trail", "https://en.wikipedia.org/wiki/Tracy_Ridge_Hiking_Trail_System", r"^(tracy ridge|johnnycake|land of many uses)$", r"^(tracy ridge|johnnycake|gowango|bullis hollow) trail$|^nelse ridge"),
    ("bucktail", "Bucktail Path", 33.5, "33.5 (DCNR: 34)", "Point to point", "Sizerville State Park to Sinnemahoning, Elk State Forest", "", KTA + "bucktail-path.html", r"^bucktail path$", None),
    ("thunder-swamp", "Thunder Swamp Trail", 31.7, "31.7 (DCNR: 45)", "Loop with spurs", "Pike County, Delaware State Forest", "Main loop is 18.3 miles", KTA + "thunder-swamp-trail.html", r"^thunder swamp", r"^thunder swamp"),
    ("west-rim", "West Rim Trail", 30.5, "30.5", "Point to point", "Ansonia to Blackwell, along Pine Creek Gorge", "", KTA + "west-rim-trail.html", r"^west rim trail$", r"^west rim trail$"),
    ("old-loggers", "Old Loggers Path", 27.8, "27.8 (DCNR: 27.1)", "Loop", "Northeastern Lycoming County, Loyalsock State Forest", "", KTA + "old-loggers-path.html", None, r"^old loggers path"),
    ("lost-turkey", "Lost Turkey Trail", 26.3, "26.3 (DCNR: 26)", "Point to point", "Babcock Picnic Area to Blue Knob State Park", "", KTA + "lost-turkey-trail.html", None, r"^lost turkey trail"),
    ("pinchot", "Pinchot Trail", 22.2, "22.2", "Loop", "Southern Lackawanna County, Pinchot State Forest", "Splits into north and south loops", KTA + "pinchot-trail.html", r"^pinchot trail system$", None),
    ("raccoon", "Raccoon Loop", 19.5, "19.5", "Loop", "Raccoon Creek State Park", "Made up of the Forest, Heritage and Appaloosa Trails; two backpacker camping areas", "https://www.publiclands.com/blog/a/backpacking-in-raccoon-creek-state-park", None, r"^(heritage trail \[blue\]|forest trail \[white\]|appaloosa trail \[yellow\])$"),
    ("saylor", "John P. Saylor Trail", 17.5, "17.5 (DCNR: 18)", "Figure eight", "Gallitzin State Forest", "Right at the 18-mile cutoff", KTA + "john-p-saylor-trail.html", r"saylor", None),
    ("mason-dixon", "Mason-Dixon Trail", None, "199 total, PA share not confirmed", "Point to point", "Whiskey Springs to Chadds Ford, through PA, MD and DE", "Only the PA parts are mapped. Camping rules not confirmed", "https://susquehannagreenway.org/land-trails/mason-dixon-trail-system/", r"mason dixon trail", r"mason[- ]dixon trail"),
    ("horse-shoe", "Horse-Shoe Trail", 140, "140", "Point to point", "Valley Forge to the Appalachian Trail on Stony Mountain", "Camping on private land needs the owner's permission; none on state game lands", KTA + "horse-shoe-trail.html", r"horse-?shoe trail", None),
    ("baker", "Baker Trail", 130, "130 to 133 (DCNR: 141)", "Point to point", "Freeport area to near Vowinckel", "Designated shelters only, and some are closed", "https://www.rachelcarsontrails.org/trails/baker-trail/", r"baker trail", r"baker trail"),
    ("conestoga", "Conestoga Trail", 65.8, "65.8", "Point to point", "Lancaster County", "Camping not allowed on most of the trail", KTA + "conestoga-trail.html", r"^conestoga trail$", r"conestoga trail"),
    ("rachel-carson", "Rachel Carson Trail", 46.2, "46.2", "Point to point", "Harrison Hills Park to Wexford, near Pittsburgh", "No camping; meant for day hikes", "http://rachelcarsontrails.org/trails/rachel-carson-trail", None, r"^rachel carson trail"),
    ("warrior", "Warrior Trail", 45, "45 in PA (67 total)", "Point to point", "Greensboro to the West Virginia line", "Three shelters in PA; KTA calls it unsuitable for primitive backpacking", KTA + "warrior-trail.html", r"^warrior trail$", None),
]
LIMITED = {"mason-dixon", "horse-shoe", "baker", "conestoga", "rachel-carson", "warrior"}

# OpenStreetMap route relations. A trail that has one uses it alone; the others are only for breaks in it.
ROUTES = {
    "mid-state": [1022044], "appalachian": [2007688, 18326382, 18330829], "tuscarora": [10449263],
    "donut-hole": [13780803], "susquehannock": [13079897], "standing-stone": [11360008], "quehanna": [7236114],
    "laurel-highlands": [7192246], "loyalsock": [19820621], "chuck-keiper": [13034776], "black-forest": [3958606],
    "allegheny-front": [6645493], "gerard": [9450955], "tracy-ridge": [12471815, 21134444], "bucktail": [14341937],
    "thunder-swamp": [11369068], "west-rim": [11725240], "old-loggers": [7236088], "pinchot": [6203134],
    "mason-dixon": [1820324], "horse-shoe": [1596895], "conestoga": [6827091],
}
# From Porter Branch to Fork Hill Road the Donut Hole Trail shares the Susquehannock Trail's path for 8.6 miles,
# but its own relation still has the way it went before.
SHARED = {"donut-hole": ("susquehannock", [(41.4587, -77.7523), (41.4716, -77.6733)])}
# Groups that publish the current line of their own trail.
CLUBS = {"north-country": "North Country Trail Association", "baker": "Rachel Carson Trails Conservancy",
         "rachel-carson": "Rachel Carson Trails Conservancy"}
# DCNR's name for a trail, where it differs from ours.
DCNR_NAME = {"mid-state": r"^mid state trail\|", "horse-shoe": r"^horse-shoe trail\|", "raccoon": "^raccoon creek state park trails",
             "tracy-ridge": "^tracy ridge trails", "laurel-highlands": "^laurel highlands hiking trail"}

# Checkpoints on the main route: latitude, longitude. They run the way most people walk the trail, where there
# is one: see `way` in data/guide.js. A loop ends where it starts.
# Between two of them the route is the shortest way along the trail's own lines.
WALK = {
    "mid-state": [(39.7228, -78.5459), (40.0258, -78.3965), (41.6863, -77.1569), (41.9997, -77.2038)],
    "appalachian": [(39.7185, -77.5077), (40.9712, -75.1242)],
    "north-country": [(41.9978, -78.8982), (40.7748, -80.5190)],
    "tuscarora": [(40.3005, -77.0890), (39.7209, -78.0318)],
    "donut-hole": [(41.3238, -78.0701), (41.1852, -77.5117)],
    "susquehannock": [(41.7660, -77.8624), (41.5368, -77.7085), (41.5193, -77.8702), (41.7660, -77.8624)],
    "standing-stone": [(40.0018, -77.9253), (40.7152, -77.7510)],
    "quehanna": [(41.1946, -78.5066), (41.1661, -78.2062), (41.2837, -78.2445), (41.1946, -78.5066)],
    "laurel-highlands": [(39.8712, -79.4901), (40.4083, -79.0055)],
    "loyalsock": [(41.3614, -76.8770), (41.4483, -76.4532)],
    "chuck-keiper": [(41.2356, -77.7818), (41.2080, -77.8833), (41.1703, -77.8599), (41.2067, -77.8112), (41.2410, -77.7218),
                     (41.2985, -77.7445), (41.2356, -77.7818)],
    "black-forest": [(41.4729, -77.5054), (41.5044, -77.6008), (41.4555, -77.5442), (41.4729, -77.5054)],
    "allegheny-front": [(40.9170, -77.9770), (40.8552, -78.1076), (40.9549, -78.0806), (40.9170, -77.9770)],
    "gerard": [(41.5148, -79.6805), (41.5940, -79.6407), (41.5357, -79.6629), (41.5148, -79.6805)],
    "tracy-ridge": [(41.9450, -78.8762), (41.9583, -78.9248), (41.9289, -78.9211), (41.9450, -78.8762)],
    "bucktail": [(41.5995, -78.1690), (41.3238, -78.0975)],
    "thunder-swamp": [(41.1478, -75.0803), (41.1870, -75.1161), (41.2050, -75.0550), (41.1478, -75.0803)],
    "west-rim": [(41.5406, -77.4057), (41.7388, -77.4333)],
    "old-loggers": [(41.5280, -76.8311), (41.4733, -76.8349), (41.5183, -76.9035), (41.5280, -76.8311)],
    "lost-turkey": [(40.2175, -78.7605), (40.2875, -78.5657)],
    "pinchot": [(41.2191, -75.6313), (41.1715, -75.6306), (41.2305, -75.6505), (41.2191, -75.6313)],
    "raccoon": [(40.5064, -80.3791), (40.5051, -80.4500), (40.5255, -80.4470), (40.5064, -80.3791)],
    "saylor": [(40.2163, -78.7623), (40.2099, -78.7214), (40.1929, -78.7372), (40.1883, -78.7183), (40.1805, -78.7428),
               (40.1929, -78.7372), (40.1919, -78.7666), (40.2163, -78.7623)],
    "mason-dixon": [(40.0983, -77.1286), (40.0498, -76.5977), (40.0406, -76.5964), (39.8715, -75.5996)],
    "horse-shoe": [(40.0999, -75.4619), (40.4546, -76.7214)],
    "baker": [(40.6829, -79.6636), (41.3376, -79.2140), (41.3463, -79.2183), (41.4610, -79.2355)],
    "conestoga": [(39.8146, -76.3311), (40.2414, -76.3367)],
    "rachel-carson": [(40.6654, -79.7031), (40.6162, -80.0636)],
    "warrior": [(39.7907, -79.9136), (39.8290, -80.5192)],
}


def lines(geom):
    return [g for g in shapely.get_parts(geom) if g.geom_type == "LineString" and g.length > 0]


def pick(source, pattern, state):
    if not pattern:
        return shapely.MultiLineString()
    rows = source[source.name.str.contains(pattern, case=False, regex=True) & ~source.name.str.contains(SKIP)]
    return shapely.union_all(rows.geometry.intersection(state).values)


def groups(parts, reach):
    """Label parts so that those chained together within `reach` metres share a label."""
    if len(parts) == 1:
        return np.array([1]), np.zeros((1, 1))
    a = np.array(parts)
    d = shapely.distance(a[:, None], a[None, :])
    return fcluster(linkage(squareform(d, checks=False), "single"), reach, "distance"), d


def drop_strays(parts):
    """A different trail with the same name elsewhere is short and far from the rest."""
    label, _ = groups(parts, 30_000)
    size = {k: sum(p.length for p, l in zip(parts, label) if l == k) for k in set(label)}
    total = sum(size.values())
    return [p for p, l in zip(parts, label) if size[l] > 0.08 * total]


def beyond(new, base, reach, shortest):
    """The parts of `new` that are not just another drawing of `base`."""
    return [p for p in lines(new.difference(base.buffer(reach))) if p.length > shortest]


def walk(parts, stops):
    """Follow the lines through the stops, in order, by the shortest way.

    Returns the points walked, the positions in them that a break comes before, and the lines not used.
    """
    runs = [np.array(p.segmentize(STEP).coords)[:, :2].round(1) for p in parts]
    points, index = np.unique(np.vstack(runs), axis=0, return_inverse=True)
    runs = np.split(index.ravel(), np.cumsum([len(r) for r in runs])[:-1])
    pairs = np.sort(np.vstack([np.c_[r[:-1], r[1:]] for r in runs]), axis=1)
    pairs = np.unique(pairs[pairs[:, 0] != pairs[:, 1]], axis=0)
    size = lambda p: np.hypot(*(points[p[:, 0]] - points[p[:, 1]]).T)
    n = len(points)

    # A loose end can be joined to another, or to the nearest point of a separate piece. Tenfold
    # cost means that only happens where there is no line to follow.
    ends = np.flatnonzero(np.bincount(pairs.ravel(), minlength=n) == 1)
    piece = connected_components(csr_matrix((np.ones(len(pairs)), pairs.T), shape=(n, n)))[1]
    joins = list(combinations(ends, 2))
    for e in ends:
        others = np.flatnonzero(piece != piece[e])
        if len(others):
            joins.append((e, others[np.argmin(np.hypot(*(points[others] - points[e]).T))]))
    joins = np.sort(np.array(joins, dtype=int).reshape(-1, 2), axis=1)
    both, first = np.unique(np.vstack([pairs, joins]), axis=0, return_index=True)
    cost = np.r_[size(pairs), 10 * size(joins)][first]
    graph = csr_matrix((cost, both.T), shape=(n, n))

    near = [int(np.argmin(np.hypot(*(points - s).T))) for s in stops]
    way = [near[0]]
    for a, b in zip(near, near[1:]):
        before = dijkstra(graph, directed=False, indices=a, return_predecessors=True)[1]
        leg = [b]
        while leg[-1] != a:
            leg.append(before[leg[-1]])
        way += leg[-2::-1]

    key = lambda p: p[:, 0] * n + p[:, 1]
    steps = np.sort(np.array([way[:-1], way[1:]], dtype=int).T, axis=1)
    follows = np.isin(key(steps), key(pairs))
    breaks = [i + 1 for i in np.flatnonzero(~follows & (size(steps) > JOIN))]
    unused = pairs[~np.isin(key(pairs), key(steps))]
    rest = lines(shapely.line_merge(shapely.MultiLineString(list(points[unused])))) if len(unused) else []
    return points[way], breaks, rest


def patch(a, b, sources):
    """How another source gets from a to b, as (source, line), or None."""
    apart = np.hypot(*(b - a))
    area = shapely.LineString([a, b]).buffer(max(500, apart))
    for source, geom in sources:
        parts = lines(geom.intersection(area))
        if not parts:
            continue
        way, breaks, _ = walk(parts, [a, b])
        reaches = max(np.hypot(*(way[0] - a)), np.hypot(*(way[-1] - b))) <= JOIN
        if reaches and not breaks and len(way) > 1 and shapely.LineString(way).length < 3 * apart + JOIN:
            return source, shapely.LineString([a, *way, b])
    return None


def bend(line, sources):
    """OpenStreetMap draws a few long stretches of trail as straight lines. Where another source shows
    the bends in one, follow that. Returns the line, and the sources that were used for it."""
    at = np.array(line.coords)[:, :2]
    sparse = np.hypot(*np.diff(at, axis=0).T) > SPARSE
    points, used, i = [at[0]], set(), 0
    while i < len(sparse):
        j = i + 1
        while sparse[i] and j < len(sparse) and sparse[j]:
            j += 1
        fix = patch(at[i], at[j], sources) if sparse[i] else None
        if fix and shapely.hausdorff_distance(fix[1], shapely.LineString(at[i:j + 1]), densify=0.02) > BEND:
            points += list(fix[1].coords)[1:]
            used.add(fix[0])
        else:
            points += list(at[i + 1:j + 1])
        i = j
    return shapely.LineString(points), used


def cut(way, breaks, area):
    """Split the walk where it has a break or is outside the area.

    Returns the pieces, and what lies between them as [miles, whether that is outside the area].
    """
    inside = shapely.contains_xy(area, way)
    pieces, between, start = [], [], None
    for i in range(len(way) + 1):
        stop = i == len(way) or not inside[i] or i in breaks
        if stop and start is not None:
            if i - start > 1:
                pieces.append((start, i))
            start = None
        if i < len(way) and inside[i] and start is None:
            start = i
    for (_, a), (b, _) in zip(pieces, pieces[1:]):
        size = np.hypot(*np.diff(way[a - 1:b + 1], axis=0).T).sum() / MILE
        between.append([round(float(size), 2), bool(not inside[a - 1:b + 1].all())])
    return [shapely.LineString(way[a:b]) for a, b in pieces], between


def letters(name):
    return re.sub(r"[^a-z0-9(]", "", name.lower())


def main():
    outline = gpd.read_parquet(CACHE / "pa.parquet").to_crs(METRIC).union_all()
    near = outline.buffer(150)
    shapely.prepare(near)
    usgs, osm, dcnr, routes, clubs = (gpd.read_parquet(CACHE / f"{n}.parquet").to_crs(METRIC)
                                      for n in ("usgs", "osm", "dcnr", "routes", "clubs"))
    ways, roads = gpd.read_parquet(CACHE / "roads.parquet").to_crs(METRIC), []
    # One road can be spelled several ways, such as Horseshoe and Horse Shoe. Use the most common spelling.
    spelled = ways.road.value_counts()
    usual = dict(zip(map(letters, spelled.index[::-1]), spelled.index[::-1]))
    ways["road"] = ways.road.map(lambda name: usual[letters(name)], na_action="ignore")
    usgs["name"] = usgs["name"].fillna("")
    wgs = lambda geoms: gpd.GeoSeries(geoms, crs=METRIC).to_crs(4326)
    metric = lambda spots: np.array([g.coords[0] for g in gpd.GeoSeries([shapely.Point(x, y) for y, x in spots], crs=4326).to_crs(METRIC)])

    out = []
    for tid, name, listed, miles, kind, where, note, link, up, op in TRAILS:
        if sys.argv[1:] and tid not in sys.argv[1:]:
            continue
        stops = metric(WALK[tid])
        named = [("OpenStreetMap", pick(osm, op, near)), ("DCNR", pick(dcnr, DCNR_NAME.get(tid, "^" + name), near)),
                 ("USGS", pick(usgs, up, near))]
        named = [(source, geom) for source, geom in named if not geom.is_empty]
        if tid in ROUTES:
            relation = routes[routes.route.isin(ROUTES[tid])]
            assert set(ROUTES[tid]) <= set(relation.route), f"{name}: route relation not found in OpenStreetMap"
            base = shapely.union_all(relation.geometry.values)
            others = [(source, geom) for source, geom in named if source != "OpenStreetMap"]
            bent = [bend(p, others) for p in lines(base)]
            parts = [p for p, _ in bent]
            sources = ["OpenStreetMap", *sorted(set().union(*(used for _, used in bent)))]
            if tid in SHARED:
                other, ends = SHARED[tid]
                other = lines(shapely.union_all(routes[routes.route.isin(ROUTES[other])].geometry.values))
                old, now = (shapely.LineString(walk(p, metric(ends))[0]) for p in (parts, other))
                parts = lines(shapely.union_all(parts).difference(old.buffer(1))) + [now]
            if tid == "chuck-keiper":  # the relation covers only the west loop
                parts += beyond(dict(named)["DCNR"], base, SAME_ROUTE, MILE)
                sources = ["OpenStreetMap", "DCNR"]
            if tid == "tracy-ridge":  # the relation leaves out some trails of the network
                parts += beyond(dict(named)["OpenStreetMap"], base, 5, 0.15 * MILE)
        elif tid in CLUBS:
            parts, sources = lines(shapely.line_merge(shapely.union_all(clubs[clubs.trail == tid].geometry.values))), [CLUBS[tid]]
        else:
            source, base = named[0]
            parts, sources = drop_strays(lines(shapely.line_merge(base))), [source]
        if tid == "raccoon":
            named.append(("OpenStreetMap", shapely.union_all(routes[routes.route == 0].geometry.values)))

        way, breaks, rest = walk(parts, stops)
        for i in breaks:
            fix = patch(way[i - 1], way[i], named)
            if fix:
                sources = list(dict.fromkeys([*sources, fix[0]]))
                parts.append(fix[1])
        if breaks:
            way, breaks, rest = walk(parts, stops)
        main_line, between = cut(way, breaks, near)
        side = [p for p in lines(shapely.union_all(rest).intersection(near)) if p.length > 0.05 * MILE] if rest else []

        legs = [p.length / MILE for p in main_line]
        missing = [size for size, outside in between if not outside]
        drawn = [p.simplify(4) for p in main_line + side]
        coords = [[[round(x, 5), round(y, 5)] for x, y in np.array(g.coords)[:, :2]] for g in wgs(drawn)]
        followed = []
        for i, size in enumerate(legs):
            for a, b, road in on_roads(drawn[i], size, ways):
                if road not in roads:
                    roads.append(road)
                followed.append([round(sum(legs[:i]) + a, 2), round(sum(legs[:i]) + b, 2), roads.index(road)])
        out.append(dict(id=tid, name=name, miles=miles, kind=kind, where=where, note=note, link=link,
                        limited=tid in LIMITED, mapped=round(sum(legs), 1), side=round(sum(p.length for p in side) / MILE, 1),
                        partial=sum(missing) >= 0.25, legs=[round(m, 3) for m in legs], between=between,
                        sources=sources, roads=followed, lines=coords))
        print(f"{name:32}{listed or '-':>7}{sum(legs):7.1f} mi  side {out[-1]['side']:5.1f}  "
              f"on roads {sum(b - a for a, b, _ in followed):5.1f}  between {between} "
              f"{'PARTIAL ' if out[-1]['partial'] else ''}{'+'.join(sources)}")
    if sys.argv[1:]:
        return

    edge = [[[round(x, 4), round(y, 4)] for x, y in g.exterior.coords]
            for g in shapely.get_parts(wgs([outline.simplify(60)]).iloc[0])]
    target = ROOT / "data" / "trails.js"
    target.write_text("window.TRAIL_DATA = " + json.dumps({"trails": out, "roads": roads, "outline": edge}, separators=(",", ":")) + ";\n",
                      encoding="utf-8")
    print(target, round(target.stat().st_size / 1e6, 2), "MB")


if __name__ == "__main__":
    main()
