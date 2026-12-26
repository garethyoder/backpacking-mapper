"""Download the raw route data into scripts/cache/ (about 900 MB, a few minutes).

OpenStreetMap hiking routes (ODbL): every way each trail follows, road walks included.
Pennsylvania DCNR's Explore PA Trails, from PASDA: the state's own lines for its trails.
North Country Trail Association and Rachel Carson Trails Conservancy: their current lines for their trails.
USGS National Transportation Dataset (public domain): named trail segments.
Overture Maps transportation segments (OpenStreetMap data, ODbL): named trails, and the roads and paths near
hiking routes. Also the PA boundary.

    pip install geopandas pyarrow pyogrio shapely
    python scripts/fetch_sources.py
"""
import os
import re
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

import geopandas as gpd
import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import pyarrow.parquet as pq
import shapely
import shapely.geometry

from common import CACHE, OVERPASS, PASDA, RCTC, ask

USGS_URL = "https://prd-tnm.s3.amazonaws.com/StagedProducts/Tran/GPKG/TRAN_Pennsylvania_State_GPKG.zip"
# Overture keeps only its latest releases: see https://docs.overturemaps.org/release/latest/
OVERTURE = "overturemaps-us-west-2/release/" + os.environ.get("OVERTURE_RELEASE", "2026-12-16.0")
WEST, SOUTH, EAST, NORTH = -80.6, 39.6, -74.6, 42.4
NCTA = "https://services2.arcgis.com/UfGVyqUm4GHa2zrj/arcgis/rest/services/nct_public/FeatureServer/"
# South, west, north, east. The Raccoon Loop has no route relation, and joins its trails by park roads.
RACCOON = "40.495,-80.49,40.54,-80.37"
FOOT_CLASSES = ["path", "footway", "track", "bridleway", "steps", "cycleway"]
# Tracks are not here: most are forest and farm lanes that are closed to traffic.
ROAD_CLASSES = {"trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "service"}
SIGNS = {"US:PA": "PA", "US:US": "US", "US:I": "I"}
SQUARE = 0.01  # degrees: roads are kept in the squares of this size that a hiking route touches


def fetch_routes():
    reply = ask(OVERPASS, data=f"""[out:json][timeout:240];
        relation[type=route][route~"^(hiking|foot)$"]({SOUTH},{WEST},{NORTH},{EAST});out geom;
        way[highway]({RACCOON});out geom;""")
    rows = [(e["id"] if e["type"] == "relation" else 0, shapely.LineString([(p["lon"], p["lat"]) for p in w["geometry"]]))
            for e in reply["elements"] for w in e.get("members", [e])
            if w.get("type") == "way" and len(w.get("geometry", [])) > 1]
    gpd.GeoDataFrame({"route": [r for r, _ in rows]}, geometry=[g for _, g in rows], crs=4326).to_parquet(
        CACHE / "routes.parquet")


def fetch_dcnr():
    pages = []
    while not pages or pages[-1]:  # an empty page is the end
        pages.append(ask(PASDA + "ExplorePAtrails/MapServer/0/query", where="1=1", outFields="NAME01,NAME02,NAME03", orderByFields="OBJECTID_1", outSR=4326,
                         resultOffset=100 * len(pages), resultRecordCount=100, f="geojson")["features"])
    trails = gpd.GeoDataFrame.from_features([f for page in pages for f in page], crs=4326)
    # A feature can carry up to three trail names.
    trails["name"] = trails[["NAME01", "NAME02", "NAME03"]].fillna("").agg("|".join, axis=1)
    trails[["name", "geometry"]].to_parquet(CACHE / "dcnr.parquet")


def fetch_clubs():
    # By place, not by the layer's state column, which is blank for some parts in Pennsylvania.
    reply = ask(NCTA + "2/query", geometry=f"{WEST},{SOUTH},{EAST},{NORTH}", geometryType="esriGeometryEnvelope", inSR=4326,
                outFields="OBJECTID", outSR=4326, resultRecordCount=2000, f="geojson")
    assert not reply.get("properties", {}).get("exceededTransferLimit"), "The North Country Trail has more parts than one request returns"
    found = [("north-country", f["geometry"]) for f in reply["features"]]
    for trail, name in (("baker", "bt-geojson"), ("rachel-carson", "rct-geojson")):
        # Gray lines are the few steps from a parking lot to the trail.
        found += [(trail, f["geometry"]) for f in ask(RCTC + name)["features"]
                  if f["geometry"]["type"] == "LineString" and f["properties"]["style"]["color"] != "gray"]
    gpd.GeoDataFrame({"trail": [t for t, _ in found]}, geometry=[shapely.force_2d(shapely.geometry.shape(g)) for _, g in found],
                     crs=4326).to_parquet(CACHE / "clubs.parquet")


def s3():
    opts = {}
    if os.environ.get("HTTPS_PROXY"):
        opts["proxy_options"] = os.environ["HTTPS_PROXY"]
    if os.environ.get("AWS_CA_BUNDLE"):
        opts["tls_ca_file_path"] = os.environ["AWS_CA_BUNDLE"]
    return fs.S3FileSystem(anonymous=True, region="us-west-2", **opts)


def fetch_usgs():
    archive = CACHE / "usgs.zip"
    urllib.request.urlretrieve(USGS_URL, archive)
    with zipfile.ZipFile(archive) as z:
        name = next(n for n in z.namelist() if n.endswith(".gpkg"))
        gpkg = z.extract(name, CACHE)
    trails = gpd.read_file(gpkg, layer="Trans_TrailSegment")
    trails[["name", "geometry"]].to_crs(4326).to_parquet(CACHE / "usgs.parquet")
    os.remove(gpkg)
    os.remove(archive)


def near_routes():
    """How many of the squares south and west of each corner of the grid a hiking route touches."""
    touched = np.zeros((round((NORTH - SOUTH) / SQUARE) + 2, round((EAST - WEST) / SQUARE) + 2), int)
    for name in ("routes", "dcnr", "clubs"):
        lines = shapely.force_2d(gpd.read_parquet(CACHE / f"{name}.parquet").geometry.values)
        x, y = shapely.get_coordinates(shapely.segmentize(lines, SQUARE / 2)).T
        inside = (x > WEST) & (x < EAST) & (y > SOUTH) & (y < NORTH)
        touched[((y[inside] - SOUTH) / SQUARE).astype(int), ((x[inside] - WEST) / SQUARE).astype(int)] = 1
    return np.pad(touched, ((1, 0), (1, 0))).cumsum(0).cumsum(1)


def road(kind, name, routes, rules):
    """What a road that is open to cars is called. None for a path, or for a road that is closed or private."""
    if kind not in ROAD_CLASSES:
        return None
    for rule in rules or []:
        when = rule["when"] or {}
        # Rules for one direction, for part of a road or for heavy trucks do not close it.
        if not when.get("heading") and not when.get("vehicle") and not rule["between"] and (
                "motor_vehicle" in (when.get("mode") or ["motor_vehicle"])) and (
                rule["access_type"] == "denied" or "as_private" in (when.get("recognized") or [])):
            return None
    numbers = list(dict.fromkeys(f"{SIGNS[r['network']]} {r['ref']}" for r in routes or [] if r["network"] in SIGNS and r["ref"]))
    if numbers and (not name or any(re.search(rf"\b{n.split()[1]}\b", name) for n in numbers)):
        return "/".join(numbers)
    return f"{name} ({'/'.join(numbers)})" if numbers else name


def fetch_overture():
    s = s3()
    count = near_routes()
    base = f"{OVERTURE}/theme=transportation/type=segment/"
    files = [f.path for f in s.get_file_info(fs.FileSelector(base))]

    def row_groups(path):
        meta = pq.ParquetFile(s.open_input_file(path)).metadata
        cols = [meta.schema.column(i).path for i in range(meta.num_columns)]
        ix = {k: cols.index(f"bbox.{k}") for k in ("xmin", "xmax", "ymin", "ymax")}
        hits = []
        for g in range(meta.num_row_groups):
            st = {k: meta.row_group(g).column(i).statistics for k, i in ix.items()}
            if (st["xmin"].min < EAST and st["xmax"].max > WEST
                    and st["ymin"].min < NORTH and st["ymax"].max > SOUTH):
                hits.append((path, g))
        return hits

    def read(hit):
        path, g = hit
        t = pq.ParquetFile(s.open_input_file(path)).read_row_groups(
            [g], columns=["names", "subtype", "class", "subclass", "routes", "access_restrictions", "bbox", "geometry"])
        box = lambda k: pc.struct_field(t["bbox"], k)
        inside = pc.and_(
            pc.and_(pc.less(box("xmin"), EAST), pc.greater(box("xmax"), WEST)),
            pc.and_(pc.less(box("ymin"), NORTH), pc.greater(box("ymax"), SOUTH)))
        name = pc.fill_null(pc.struct_field(t["names"], "primary"), "")
        trail = pc.or_(pc.is_in(t["class"], pa.array(FOOT_CLASSES)),
                       pc.match_substring_regex(name, "(?i)trail|path"))
        t = t.append_column("name", name)
        west, east = (np.clip((np.asarray(box(k)) - WEST) / SQUARE, 0, count.shape[1] - 2).astype(int) for k in ("xmin", "xmax"))
        south, north = (np.clip((np.asarray(box(k)) - SOUTH) / SQUARE, 0, count.shape[0] - 2).astype(int) for k in ("ymin", "ymax"))
        near = count[north + 1, east + 1] - count[south, east + 1] - count[north + 1, west] + count[south, west] > 0
        # A sidewalk is part of its street.
        ways = t.filter(pc.and_(pc.and_(inside, pa.array(near)), pc.and_(
            pc.equal(t["subtype"], "road"), pc.invert(pc.is_in(t["subclass"], pa.array(["sidewalk", "crosswalk"]))))))
        roads = [road(*r) for r in zip(*(ways[c].to_pylist() for c in ("class", "name", "routes", "access_restrictions")))]
        return (t.filter(pc.and_(inside, pc.fill_null(trail, False))).select(["name", "geometry"]),
                pa.table({"road": pa.array(roads, pa.string()), "geometry": ways["geometry"]}))

    with ThreadPoolExecutor(8) as ex:
        hits = [h for group in ex.map(row_groups, files) for h in group]
        named, ways = (pa.concat_tables(tables).to_pandas() for tables in zip(*ex.map(read, hits)))
    named = named[named.name != ""]
    gpd.GeoDataFrame(named[["name"]], geometry=shapely.from_wkb(named.geometry), crs=4326).to_parquet(
        CACHE / "osm.parquet")
    gpd.GeoDataFrame(ways[["road"]], geometry=shapely.from_wkb(ways.geometry), crs=4326).to_parquet(CACHE / "roads.parquet")

    f = ds.field
    area = ds.dataset(f"{OVERTURE}/theme=divisions/type=division_area/", filesystem=s, format="parquet").to_table(
        columns=["geometry"],
        filter=(f("country") == "US") & (f("region") == "US-PA") & (f("subtype") == "region")).to_pandas()
    gpd.GeoDataFrame(geometry=shapely.from_wkb(area.geometry), crs=4326).to_parquet(CACHE / "pa.parquet")


if __name__ == "__main__":
    CACHE.mkdir(exist_ok=True)
    with ThreadPoolExecutor(4) as pool:
        for job in [pool.submit(f) for f in (fetch_routes, fetch_dcnr, fetch_clubs, fetch_usgs)]:
            job.result()
    fetch_overture()  # last, because it needs to know where the routes are
    print("Saved:", ", ".join(sorted(p.name for p in CACHE.iterdir())))
