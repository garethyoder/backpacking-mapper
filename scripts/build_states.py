"""Draw the outlines of the other states. Writes data/states.js.

    python scripts/build_states.py

From the US Census Bureau's boundary files, which are public domain. Two states share one line, so that its dashes
do not lie on top of each other. Pennsylvania's own outline is in data/trails.js, and is left out here.
"""
import json
import urllib.request

import geopandas as gpd
import shapely
from common import CACHE, DATA

URL = "https://www2.census.gov/geo/tiger/GENZ2023/shp/cb_2023_us_state_500k.zip"
FAR = {"AS", "GU", "MP", "PR", "VI"}  # territories, not states
METRIC = 5070  # metres, true to area across the country
# Metres a line may move: little near Pennsylvania, where people zoom in, and more elsewhere. Coasts are full of detail.
NEAR, BORDER, COAST = 60, 400, 1500
AROUND = 60_000  # metres from Pennsylvania that count as near
ISLAND = 40e6  # square metres: smaller islands are left out


def main():
    CACHE.mkdir(exist_ok=True)
    archive = CACHE / "states.zip"
    if not archive.exists():
        urllib.request.urlretrieve(URL, archive)
    states = gpd.read_file(archive)
    states = states[~states.STUSPS.isin(FAR)].to_crs(4326)
    assert len(states) == 51  # with the District of Columbia
    outline = json.loads((DATA / "trails.js").read_text(encoding="utf-8").removeprefix("window.TRAIL_DATA = ").rstrip().rstrip(";"))["outline"]
    ours = gpd.GeoSeries([shapely.MultiLineString(outline)], crs=4326).to_crs(METRIC).iloc[0]

    inside = shapely.union_all(list(shapely.polygonize(list(shapely.get_parts(ours))).geoms))  # reaches into Lake Erie, past the shore

    # Alaska goes on past 180 degrees, where the file cuts it. That cut is not a border.
    cut = shapely.union_all([shapely.box(-180.1, 40, -179.999, 75), shapely.box(179.999, 40, 180.1, 75)])
    rings = []
    for whole in states.to_crs(METRIC).geometry:
        parts = shapely.get_parts(whole)
        largest = max(p.area for p in parts)
        rings.append(shapely.MultiLineString([p.exterior for p in parts if p.area > ISLAND or p.area == largest]))

    # A piece of line that two states have is a border, and the rest is coast (or the edge of the country).
    everything = shapely.node(shapely.union_all(rings))
    borders = shapely.union_all([shapely.intersection(a, b) for i, a in enumerate(rings) for b in rings[i + 1:] if a.intersects(b)])
    borders = shapely.MultiLineString([g for g in shapely.get_parts(borders) if g.geom_type == "LineString"])
    coast = shapely.difference(everything, borders)
    lines = []
    zone = shapely.convex_hull(ours).buffer(AROUND)
    for lot, metres in ((borders.intersection(zone), NEAR), (borders.difference(zone), BORDER), (coast.intersection(zone), NEAR), (coast.difference(zone), COAST)):
        apart = shapely.union_all([lot]).difference(inside.buffer(600))
        merged = shapely.line_merge(shapely.MultiLineString([g for g in shapely.get_parts(apart) if g.geom_type == "LineString"]))
        lines += [g for g in shapely.get_parts(merged.simplify(metres)) if g.length > 1000]
    # The borders that end at Pennsylvania go right up to its line.
    joined = 0
    for i, g in enumerate(lines):
        xy = list(g.coords)
        for end in (0, -1):
            tip = shapely.Point(xy[end])
            if 0 < tip.distance(ours) < 700:
                on = ours.interpolate(ours.project(tip)) if ours.geom_type == "LineString" else shapely.shortest_line(ours, tip).coords[0]
                on = on if isinstance(on, tuple) else on.coords[0]
                xy = [on, *xy] if end == 0 else [*xy, on]
                joined += 1
        lines[i] = shapely.LineString(xy)
    degrees = gpd.GeoSeries(lines, crs=METRIC).to_crs(4326)
    out = []
    for g in degrees:
        for part in shapely.get_parts(g.difference(cut)):
            points = [[round(x, 4), round(y, 4)] for x, y in part.coords]
            if len(points) > 1 and max(abs(a[0] - b[0]) for a, b in zip(points, points[1:])) < 90:
                out.append(points)
    target = DATA / "states.js"
    target.write_text("window.STATE_LINES = " + json.dumps(out, separators=(",", ":")) + ";\n", encoding="utf-8", newline="\n")
    print(f"{len(out)} lines, {sum(map(len, out))} points, {joined} ends at Pennsylvania, {target.stat().st_size / 1000:.0f} kB")


if __name__ == "__main__":
    main()
