"""Turn scripts/cache/ into data/trails.js, the route file the map loads.

Every line comes from USGS or OpenStreetMap. Nothing is drawn by hand: where neither
source has a trail's route, the map shows a gap and the trail is marked partial.
"""
import json
import re
from pathlib import Path

import geopandas as gpd
import numpy as np
import shapely
from scipy.cluster.hierarchy import fcluster, linkage
from scipy.sparse.csgraph import minimum_spanning_tree
from scipy.spatial.distance import squareform

ROOT = Path(__file__).parent.parent
CACHE = Path(__file__).parent / "cache"
MILE = 1609.344
METRIC = 32618  # UTM 18N; lengths across PA are within about 0.3%
SAME_ROUTE = 100  # metres: closer than this, the two sources describe the same path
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
    ("tracy-ridge", "Tracy Ridge Trail System", 33.7, "33.7", "Network", "Allegheny National Forest", "The usual outer loop is only 10.3 miles, and uses part of the North Country Trail", "https://en.wikipedia.org/wiki/Tracy_Ridge_Hiking_Trail_System", r"^(tracy ridge|johnnycake|land of many uses)$", None),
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


def find_gaps(parts):
    """Straight-line miles needed to join the mapped pieces, ignoring breaks under 0.1 mile."""
    label, d = groups(parts, 0.1 * MILE)
    keys = sorted(set(label))
    if len(keys) == 1:
        return []
    between = np.array([[d[np.ix_(label == i, label == j)].min() for j in keys] for i in keys])
    tree = minimum_spanning_tree(between).toarray()
    return sorted((tree[tree > 0] / MILE).tolist(), reverse=True)


def main():
    state = gpd.read_parquet(CACHE / "pa.parquet")
    outline = state.to_crs(METRIC).union_all()
    near = outline.buffer(150)
    usgs, osm = (gpd.read_parquet(CACHE / f"{n}.parquet").to_crs(METRIC) for n in ("usgs", "osm"))
    usgs["name"] = usgs["name"].fillna("")
    wgs = lambda geoms: gpd.GeoSeries(geoms, crs=METRIC).to_crs(4326)

    out = []
    for tid, name, listed, miles, kind, where, note, link, up, op in TRAILS:
        a, b = pick(usgs, up, near), pick(osm, op, near)
        if up and op:
            b = shapely.MultiLineString([p for p in lines(b.difference(a.buffer(SAME_ROUTE))) if p.length > 0.15 * MILE])
        parts = {"USGS": lines(a), "OpenStreetMap": lines(b)}
        merged = lines(shapely.line_merge(shapely.union_all([p for v in parts.values() for p in v])))
        kept = drop_strays(merged)
        mapped = sum(p.length for p in kept) / MILE
        gaps = find_gaps(kept)
        keep_area = shapely.union_all([p.buffer(1) for p in kept])
        sources = [s for s, v in parts.items() if any(p.intersects(keep_area) for p in v)]
        partial = listed is None or mapped < 0.9 * listed or sum(gaps) > 0.05 * listed
        simple = wgs([p.simplify(4) for p in kept])
        coords = [[[round(x, 5), round(y, 5)] for x, y in np.array(g.coords)[:, :2]] for g in simple]
        out.append(dict(id=tid, name=name, miles=miles, kind=kind, where=where, note=note, link=link,
                        limited=tid in LIMITED, mapped=round(mapped, 1), partial=partial,
                        gaps=len(gaps), gapMiles=round(sum(gaps), 1), sources=sources, lines=coords))
        print(f"{name:32}{listed or '-':>7}{mapped:7.1f} mi  gaps {len(gaps):3} = {sum(gaps):5.1f} mi "
              f"{'PARTIAL' if partial else ''} {'+'.join(sources)}")

    edge = [[[round(x, 4), round(y, 4)] for x, y in g.exterior.coords]
            for g in shapely.get_parts(wgs([outline.simplify(60)]).iloc[0])]
    target = ROOT / "data" / "trails.js"
    target.write_text("window.TRAIL_DATA = " + json.dumps({"trails": out, "outline": edge}, separators=(",", ":")) + ";\n")
    print(target, round(target.stat().st_size / 1e6, 2), "MB")


if __name__ == "__main__":
    main()
