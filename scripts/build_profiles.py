"""Measure each trail's main route and write data/profiles.js: its height, whose land it crosses and which
other trails it meets.

    python scripts/build_profiles.py

Run it after build_trails.py. Needs only Python itself. The first run takes a few minutes; later runs
reuse the replies saved in scripts/cache/replies/.
"""
import json
import re
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

from common import KX, KY, PASDA, along, ask, contains, edge, index_routes, load_trails, main_route, near, runs, save

ELEVATION = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/getSamples"
FOREST_SERVICE = "https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_BasicOwnership_01/MapServer/0"
PARK_SERVICE = ("https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/"
                "NPS_Land_Resources_Division_Boundary_and_Tract_Data_Service/FeatureServer/2")
WATER_AREAS = "https://hydro.nationalmap.gov/arcgis/rest/services/NHDPlus_HR/MapServer/9"
NORTH_COUNTRY = "https://services2.arcgis.com/UfGVyqUm4GHa2zrj/arcgis/rest/services/nct_public/FeatureServer/2"
SAMPLE = 0.025  # miles between samples
SHORT = 0.15  # miles: a shorter stretch of different land is within the error of the maps
MEET = 100  # metres: closer than this, two trails meet or share a path

# The state's map layers have old names for these parks and old numbers for these offices.
# These are from the offices' own pages, read 2026-12-25.
RENAMED = {
    "Jennings State Park": "Jennings Environmental Education Center",
    "Joseph E. Ibberson State Park": "Joseph E. Ibberson Conservation Area",
    "White Clay Creek State Park": "White Clay Creek Preserve",
}
PHONES = {
    "Bald Eagle State Forest": "570-922-3344",
    "Blue Knob State Park": "814-608-3034",
    "Joseph E. Ibberson Conservation Area": "717-865-6470",
}

# May you camp there? These are the general rules for each kind of land. A trail's own rules can be stricter.
YES, LIMITED, ASK, NO = STRICTER = "yes", "limited", "ask", "no"


def heights(points):
    """Feet above sea level for up to 1000 points, from the USGS 3D Elevation Program."""
    reply = ask(ELEVATION, keep=True, f="json", geometryType="esriGeometryMultipoint", returnFirstValueOnly="true",
                interpolation="RSP_BilinearInterpolation",
                geometry=json.dumps({"points": points, "spatialReference": {"wkid": 4326}}))
    found = {s["locationId"]: float(s["value"]) * 3.28084 for s in reply["samples"]}
    return [found[i] for i in range(len(points))]


def layer(url, where="1=1", **more):
    form = dict(f="json", where=where, outFields="*", outSR=4326, returnGeometry="true", geometryPrecision=5) | more
    reply = ask(url + "/query", keep=True, **form)
    assert not reply.get("exceededTransferLimit"), f"{url}: too much in one request"
    return reply["features"]


def public_land():
    """Public land as ((camping, name), rings). Where two overlap, the first one listed counts."""
    detail = {"maxAllowableOffset": 0.0002}
    areas = []
    for f in layer(PASDA + "DCNR/MapServer/8", **detail):
        name = f["attributes"]["PARK_NAME"].strip() + " State Park"
        if name != "Bucktail State Park":  # a 75-mile scenic corridor laid over state forest and private land
            areas.append(((LIMITED, RENAMED.get(name, name)), f["geometry"]["rings"]))
    forests = layer(PASDA + "DCNR/MapServer/6", **detail)
    for f in sorted(forests, key=lambda f: f["attributes"]["WnaType"] != "Natural Area"):
        a = f["attributes"]
        name = a["SF_Name"].strip() + " State Forest"
        area = (a["WnaName"] or "").strip()
        natural = a["WnaType"] == "Natural Area"
        # The state asks for a permit to camp anywhere in the Pine Creek Gorge, instead of ruling it out.
        camp = LIMITED if natural and "Pine Creek Gorge" in area else NO if natural else YES
        areas.append(((camp, f"{area}, {name}" if natural else name), f["geometry"]["rings"]))
    for f in layer(PASDA + "PennsylvaniaGameCommission/MapServer/4", **detail):
        areas.append(((NO, f"State Game Lands {f['attributes']['SGL']}"), f["geometry"]["rings"]))
    for f in layer(FOREST_SERVICE, "FORESTNAME LIKE '%Allegheny%' AND OWNERCLASSIFICATION='USDA FOREST SERVICE'", **detail):
        areas.append(((YES, "Allegheny National Forest"), f["geometry"]["rings"]))
    for f in sorted(layer(PARK_SERVICE, "UNIT_CODE IN ('APPA','DEWA','VAFO','HOFU')", **detail), key=lambda f: f["attributes"]["UNIT_CODE"] == "APPA"):
        a = f["attributes"]
        name = "Appalachian Trail land (National Park Service)" if a["UNIT_CODE"] == "APPA" else a["UNIT_NAME"].strip()
        # Valley Forge and Hopewell Furnace do not allow camping.
        areas.append(((NO if a["UNIT_CODE"] in ("VAFO", "HOFU") else LIMITED, name), f["geometry"]["rings"]))
    return areas


def meetings(trail, spots, grid):
    """Where a route meets the other trails, as [trail id, from mile, to mile], given spots as (mile, x, y)."""
    runs = defaultdict(list)
    for mile, x, y in spots:
        for other, _, _ in near(grid, x * KX, y * KY, MEET):
            if runs[other] and mile - runs[other][-1][1] <= 0.5:
                runs[other][-1][1] = mile
            else:
                runs[other].append([mile, mile])
    return sorted(([other, round(a, 1), round(b, 1)] for other in runs if other != trail for a, b in runs[other]), key=lambda r: r[1:])


def main():
    trails = load_trails()
    legs = [(t, line, start, miles) for t in trails for line, start, miles in main_route(t)]
    points = [along(line, max(1, round(miles / SAMPLE))) for _, line, _, miles in legs]
    batches = [(n, p[i:i + 1000]) for n, p in enumerate(points) for i in range(0, len(p), 1000)]
    feet = defaultdict(list)
    with ThreadPoolExecutor(5) as pool:
        for i, ((n, _), found) in enumerate(zip(batches, pool.map(lambda b: heights(b[1]), batches)), 1):
            feet[n] += found
            if i % 20 == 0:
                print(i, "of", len(batches), "sets of heights", flush=True)

    # The North Country Trail Association records which parts of its trail are closed to camping, some of
    # them on land that is otherwise open.
    closed = [path for f in layer(NORTH_COUNTRY, "state='PA' AND dispersed_camping='Closed'") for path in f["geometry"]["paths"]]
    closed = index_routes([{"id": "closed", "legs": [], "lines": closed}])
    # Forest Service order 09-19-17-09: no camping within 1,500 feet of Allegheny Reservoir, outside campgrounds.
    shore = [ring for f in layer(WATER_AREAS, "gnis_name='Allegheny Reservoir'", maxAllowableOffset=0.0003) for ring in f["geometry"]["rings"]]
    shore = index_routes([{"id": "shore", "legs": [], "lines": shore}])
    owner = contains(public_land())

    def land(x, y):
        camp, name = owner(x, y) or (ASK, "")
        if camp == YES and near(closed, x * KX, y * KY, 30):
            camp = NO
        elif name == "Allegheny National Forest" and near(shore, x * KX, y * KY, 457):
            camp = LIMITED
        return camp, name

    grid = index_routes(trails)
    names, out = [], {}
    for n, (t, _, start, miles) in enumerate(legs):
        whole = [round(z) for z in feet[n]]
        entry = out.setdefault(t["id"], {"feet": [], "land": [], "meets": []})
        step = miles / (len(points[n]) - 1)
        spots = [(start + i * step, x, y) for i, (x, y) in enumerate(points[n])]
        at = lambda i: round(start + edge(i, len(spots), miles), 2)
        entry["meets"] += meetings(t["id"], spots[::4] + spots[-1:], grid)
        # Heights are stored as the change from the one before, which halves the size of the file.
        entry["feet"].append([whole[0]] + [b - a for a, b in zip(whole, whole[1:])])
        # Of two equally long pieces of land that are too short to tell apart, the stricter one counts.
        for i, j, (camp, name) in runs([land(x, y) for x, y in points[n]], SHORT / step, lambda kind: STRICTER.index(kind[0])):
            if name not in names:
                names.append(name)
            entry["land"].append([at(i), at(j), camp, names.index(name)])

    offices = [(f["attributes"]["DistrictNa"].strip() + " State Forest", f["attributes"]["Phone"]) for f in layer(PASDA + "DCNR2/MapServer/1")]
    offices += [(f["attributes"]["PARK_NAME"].strip() + " State Park", f["attributes"]["PHONE"]) for f in layer(PASDA + "DCNR2/MapServer/27")]
    phones = {}
    for name, phone in offices:
        name, digits = RENAMED.get(name, name), re.sub(r"\D", "", phone or "")
        if len(digits) == 10 and any(land.endswith(name) for land in names):
            phones[name] = PHONES.get(name, f"{digits[:3]}-{digits[3:6]}-{digits[6:]}")

    for t in trails:
        total = defaultdict(float)
        for a, b, camp, n in out[t["id"]]["land"]:
            total[camp, names[n]] += b - a
        most = sorted(total.items(), key=lambda kv: -kv[1])[:4]
        print(f"{t['name']:30}", "; ".join(f"{name or 'other'} ({camp}) {miles:.1f}" for (camp, name), miles in most))
        print(" " * 30, "meets", "; ".join(f"{other} {a}" + (f" to {b}" if b > a else "") for other, a, b in out[t["id"]]["meets"]) or "none")
    save("profiles.js", "PROFILE_DATA", {"names": names, "phones": phones, "trails": out})


if __name__ == "__main__":
    main()
