"""Download the raw route data into scripts/cache/ (about 400 MB, a few minutes).

USGS National Transportation Dataset (public domain): named trail segments.
Overture Maps transportation segments (OpenStreetMap data, ODbL) and the PA boundary.

    pip install geopandas pyarrow pyogrio shapely
    python scripts/fetch_sources.py
"""
import os
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import geopandas as gpd
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import pyarrow.parquet as pq
import shapely

CACHE = Path(__file__).parent / "cache"
USGS_URL = "https://prd-tnm.s3.amazonaws.com/StagedProducts/Tran/GPKG/TRAN_Pennsylvania_State_GPKG.zip"
# Overture keeps only its latest releases: see https://docs.overturemaps.org/release/latest/
OVERTURE = "overturemaps-us-west-2/release/" + os.environ.get("OVERTURE_RELEASE", "2026-12-16.0")
WEST, SOUTH, EAST, NORTH = -80.6, 39.6, -74.6, 42.4
FOOT_CLASSES = ["path", "footway", "track", "bridleway", "steps", "cycleway"]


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


def fetch_overture():
    s = s3()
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
            [g], columns=["names", "class", "bbox", "geometry"])
        box = lambda k: pc.struct_field(t["bbox"], k)
        inside = pc.and_(
            pc.and_(pc.less(box("xmin"), EAST), pc.greater(box("xmax"), WEST)),
            pc.and_(pc.less(box("ymin"), NORTH), pc.greater(box("ymax"), SOUTH)))
        name = pc.fill_null(pc.struct_field(t["names"], "primary"), "")
        trail = pc.or_(pc.is_in(t["class"], pa.array(FOOT_CLASSES)),
                       pc.match_substring_regex(name, "(?i)trail|path"))
        t = t.append_column("name", name)
        return t.filter(pc.and_(inside, pc.fill_null(trail, False))).select(["name", "geometry"])

    with ThreadPoolExecutor(8) as ex:
        hits = [h for group in ex.map(row_groups, files) for h in group]
        table = pa.concat_tables(list(ex.map(read, hits))).to_pandas()
    table = table[table.name != ""]
    gpd.GeoDataFrame(table[["name"]], geometry=shapely.from_wkb(table.geometry), crs=4326).to_parquet(
        CACHE / "osm.parquet")

    f = ds.field
    area = ds.dataset(f"{OVERTURE}/theme=divisions/type=division_area/", filesystem=s, format="parquet").to_table(
        columns=["geometry"],
        filter=(f("country") == "US") & (f("region") == "US-PA") & (f("subtype") == "region")).to_pandas()
    gpd.GeoDataFrame(geometry=shapely.from_wkb(area.geometry), crs=4326).to_parquet(CACHE / "pa.parquet")


if __name__ == "__main__":
    CACHE.mkdir(exist_ok=True)
    with ThreadPoolExecutor(2) as pool:
        for job in [pool.submit(fetch_usgs), pool.submit(fetch_overture)]:
            job.result()
    print("Saved:", ", ".join(sorted(p.name for p in CACHE.iterdir())))
