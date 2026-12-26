"""Collect what is worth knowing about along the trails and write data/points.js.

    python scripts/build_points.py

Run it after build_trails.py and build_profiles.py: a point is kept only if it is close to a mapped route.
Needs only Python itself. The first run takes several minutes, most of it for streams (see streams.py). Later runs reuse
the replies saved in scripts/cache/replies/, except for OpenStreetMap, which is asked every time.
"""
import math
import re
from collections import Counter, defaultdict

from common import KX, KY, OVERPASS, PASDA, RCTC, ask, index_routes, load, load_trails, near, save
from streams import NHD, stream_points

APPALACHIAN = "https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/ANST_Facilities/FeatureServer/"
NORTH_COUNTRY = "https://services2.arcgis.com/UfGVyqUm4GHa2zrj/arcgis/rest/services/nct_public/FeatureServer/1"
BOX = "-80.6,39.65,-74.6,42.35"  # west, south, east, north
QUERY = """[out:json][timeout:300][bbox:39.65,-80.6,42.35,-74.6];
(nwr[amenity~"^(parking|shelter|drinking_water|water_point|toilets|post_office|restaurant|fast_food|cafe|pub|fuel)$"];
 nwr[natural~"^(spring|waterfall|arch|rock|stone|cave_entrance|cliff)$"]; nwr[waterway=waterfall]; nwr[highway=trailhead];
 nwr[man_made~"^(water_well|water_tap)$"]; nwr[man_made=tower]["tower:type"~"observation|watchtower"]; nwr[ford=yes];
 nwr[name~"vista|overlook",i][natural=peak]; nwr[name~"vista|overlook",i][tourism=information];
 nwr[tourism~"^(camp_site|camp_pitch|wilderness_hut|viewpoint|hotel|motel|hostel|guest_house)$"];
 nwr[historic~"^(ruins|fort|archaeological_site|monument|charcoal_pile|mine|railway|heritage)$"][name];
 nwr[shop~"^(supermarket|convenience|general|country_store|variety_store|deli|bakery|farm|outdoor)$"];
 node[place~"^(city|town|village|hamlet)$"][name];);
out center tags;"""

# How far from a route, in metres, a point is still useful to someone on it.
REACH = {"parking": 300, "water": 400, "shelter": 1000, "camp": 1000, "toilets": 400, "vista": 400, "waterfall": 400,
         "landmark": 400, "supplies": 3200, "lodging": 3200}
# A restaurant has to be close by, but a store is worth a longer walk, and so is the state's pick of its geology.
FOOD_REACH, GEOLOGY_REACH = 800, 1000
# A parking lot up to this many metres off is shown where a trail on public land has no closer one for this many miles.
FAR_LOT, LOT_GAP = 1600, 3
# The same kind of thing this close together, in metres, is the same place: in two sources, and within one.
SAME = {"parking": 120, "water": 60, "shelter": 120, "camp": 150, "toilets": 80, "vista": 120, "waterfall": 150,
        "landmark": 400, "supplies": 60, "lodging": 60}
TWICE = {"parking": 60, "water": 15, "shelter": 150, "camp": 30, "toilets": 40, "vista": 80, "waterfall": 150,
         "landmark": 30, "supplies": 60, "lodging": 60}
# Shops that sell nothing a hiker eats or burns, places that closed, and boulders named by climbers.
USELESS = re.compile(r"tractor supply|ups store|rent-a-center|smoker|closed|sheepskin|compressed natural|fueling site|five below|penn stone"
                     r"|service (garage|center)|oil seep|^\(|needs confirmed|^ZP\d|boulders?$|^laurel hill$", re.I)
CLOSED = {"private", "no", "customers", "employees", "residents", "delivery"}
UNSURE = "Unconfirmed shelter"
SHOPS = {"supermarket": "Supermarket", "deli": "Food store", "bakery": "Food store", "farm": "Food store", "outdoor": "Outdoor store"}
FOOD = {"restaurant": "Restaurant", "fast_food": "Restaurant", "cafe": "Cafe", "pub": "Tavern"}
LODGING = {"hotel": "Hotel", "motel": "Motel", "hostel": "Hostel", "guest_house": "Guest house"}
# Shelter areas in state parks, which are reserved by name: name, what is there, latitude, longitude. Names and rules
# are from the parks' own pages, places from OpenStreetMap. Everything else mapped within 400 m is part of the area.
LAUREL = "5 shelters, room for 25 tents, 2 vault toilets and a water pump. Reservation and fee, one night only. Trail mile marker "
AREAS = [
    ("Ohiopyle Shelter Area", LAUREL + "6.3.", 39.86138, -79.41893),
    ("PA 653 Shelter Area", LAUREL + "18.5.", 39.95448, -79.36174),
    ("Grindle Ridge Shelter Area", LAUREL + "24.", 39.99566, -79.31633),
    ("PA 31 Shelter Area", LAUREL + "32.5.", 40.07311, -79.26027),
    ("Turnpike Shelter Area", LAUREL + "38.2.", 40.10749, -79.18653),
    ("US 30 Shelter Area", LAUREL + "46.5.", 40.18011, -79.11885),
    ("PA 271 Shelter Area", LAUREL + "56.9.", 40.27837, -79.04270),
    ("PA 56 Decker Avenue Shelter Area", LAUREL + "64.9.", 40.36111, -78.97700),
    ("Cow Run", "6 shelters, tent sites, restrooms and seasonal water. Reservation and fee, one night only.", 41.53913, -79.65033),
    ("Wolfkiel Run", "6 shelters, tent sites, restrooms and seasonal water. Reservation and fee, one night only.", 41.57181, -79.66067),
    ("Pioneer", "5 shelters and 5 tent sites for backpackers. Reservation and fee.", 40.53318, -80.46505),
    ("Sioux", "5 shelters and 5 tent sites for backpackers. Reservation and fee.", 40.51422, -80.43395),
]
# What the state forests and trail groups have announced, by the name of the place. Checked December 2026.
NOTICES = {
    "James Fry": "Closed since July 2026 because of overhead hazards.",
    "Baker Trail northern terminus": "Closed April 15 to May 31 every year. Park at the Route 66 crossing then.",
    "Atwood shelter": "Behind an electric fence that you can unhook. Close it after you.",
}


def point(layer, kind, name, note, lon, lat, **more):
    return dict(layer=layer, kind=kind, name=name, note=note, at=[round(lon, 5), round(lat, 5)], xy=(lon * KX, lat * KY)) | more


def classify(g):
    """Return (layer, kind, warning) for a set of OpenStreetMap tags, or None to leave the point out."""
    name = g.get("name", "")
    if USELESS.search(name):
        return None
    if g.get("access") in CLOSED and g.get("tourism") != "camp_site" or g.get("access") in {"private", "no"}:
        return None
    if g.get("shop"):
        return "supplies", SHOPS.get(g["shop"], "Store"), ""
    if g.get("amenity") in FOOD:
        return "supplies", FOOD[g["amenity"]], ""
    if g.get("amenity") == "post_office":
        return "supplies", "Post office", ""
    if g.get("amenity") == "fuel":
        return "supplies", "Gas station", ""
    if g.get("tourism") in LODGING:
        return ("lodging", LODGING[g["tourism"]], "") if name or g.get("brand") else None
    if g.get("amenity") == "shelter" or g.get("tourism") == "wilderness_hut":
        kind = g.get("shelter_type")
        if g.get("tourism") == "wilderness_hut" or kind in {"lean_to", "basic_hut"}:
            return "shelter", "Shelter", ""
        # Most other shelters in OSM are picnic pavilions, bus stops and the like.
        if kind or re.search(r"pavilion|picnic|gazebo", name, re.I):
            return None
        vague = not name or re.fullmatch(r"shelter \d+", name, re.I)
        return "shelter", UNSURE if vague else "Shelter", ""
    if g.get("tourism") == "camp_site":
        if g.get("group_only") == "yes" or re.search(r"\bgroup\b|cabins?$", name, re.I):
            return None
        big = g.get("caravans") == "yes" or re.search(r"campground|resort|state park", name, re.I)
        return "camp", "Campground" if big else "Campsite", ""
    if g.get("tourism") == "camp_pitch":
        return "pitch", "Campsite", ""
    if g.get("natural") == "spring":
        bad = g.get("drinking_water") == "no"
        return "water", "Spring", "Marked as not for drinking." if bad else ""
    if g.get("amenity") in {"drinking_water", "water_point"} or g.get("man_made") == "water_tap" and g.get("drinking_water") != "no":
        return "water", "Drinking water", ""
    if g.get("man_made") == "water_well":
        return None if g.get("drinking_water") == "no" else ("water", "Well", "Not confirmed as safe to drink.")
    if g.get("amenity") == "toilets":
        return "toilets", "Toilets", ""
    if g.get("man_made") == "tower":
        return "vista", "Lookout tower", "Check that it is open before you climb it."
    if g.get("tourism") == "viewpoint":
        return "vista", "Vista", ""
    if "waterfall" in (g.get("waterway"), g.get("natural")):
        return "waterfall", "Waterfall", ""
    if re.search("vista|overlook", name, re.I) and (g.get("natural") == "peak" or g.get("tourism") == "information"):
        return "named vista", "Vista", ""
    if g.get("highway") == "trailhead":
        return "parking", "Trailhead", "Parking not confirmed."
    if g.get("amenity") == "parking" and g.get("parking") not in {"underground", "multi-storey", "street_side", "lane"}:
        return "parking", "Parking", ""
    if g.get("natural") == "cave_entrance":
        return "landmark", "Cave", ""
    if name and g.get("natural") in {"arch", "rock", "stone", "cliff"}:
        return "landmark", "Rock formation", ""
    if name and g.get("historic"):
        return "landmark", "Historic site", ""
    return None


def describe(g, warning):
    raw = g.get("description", "")
    text = re.sub(r"\s*--\s*g.*$|-gb, \d+", "", raw).strip()  # drops guidebook page references
    text = text[:1].upper() + text[1:]
    if text and 75 <= len(raw) <= 80 and "--g" not in raw and not raw.endswith((".", ")")):
        text += "…"  # an old import to OSM cut descriptions off at 80 characters
    out = [text, warning]
    if g.get("access") == "permit":
        out.append("Permit needed.")
    if g.get("access") == "customers":
        out.append("Customers only.")
    if g.get("reservation") == "required":
        out.append("Reservation required.")
    if g.get("fee") == "yes":
        out.append("Fee.")
    return " ".join(s if s.endswith((".", "…")) else s + "." for s in out if s)


def spring_rate(g):
    """Some mappers say whether a spring keeps flowing. 3 is reliable, 2 may dry up, 0 is not known."""
    said = f"{g.get('description', '')} {g.get('note', '')}".lower()
    if g.get("intermittent") == "yes" or g.get("seasonal") not in (None, "no") or re.search(r"seasonal|unreliable|intermittent", said):
        return 2
    return 3 if g.get("intermittent") == "no" or "reliable" in said else 0


def openstreetmap():
    """Points, fords and towns from OpenStreetMap, and the date they were read."""
    reply = ask(OVERPASS, data=QUERY)
    points, fords, towns = [], [], []
    for e in reply["elements"]:
        g, at = e.get("tags", {}), e.get("center", e)
        if "lat" not in at:
            continue
        if g.get("ford") == "yes":
            fords.append((at["lon"] * KX, at["lat"] * KY))
        if g.get("place") in {"city", "town", "village", "hamlet"} and "name" in g:
            towns.append((g["name"], g["place"] == "hamlet", (at["lon"] * KX, at["lat"] * KY)))
        what = classify(g)
        if not what:
            continue
        layer, kind, warning = what
        name = g.get("name") or (g.get("brand", "") if layer in ("supplies", "lodging") else "")
        extra = {"rate": spring_rate(g) if kind == "Spring" else 0} if layer == "water" else {}
        points.append(point(layer, kind, name, describe(g, warning), at["lon"], at["lat"], **extra))
    return points, fords, towns, reply["osm3s"]["timestamp_osm_base"][:10]


def service(url, where="1=1", **more):
    """Every feature of a map layer, as (its fields, longitude, latitude)."""
    out = []
    while True:
        form = dict(f="json", where=where, outFields="*", outSR=4326, returnGeometry="true", resultOffset=len(out), resultRecordCount=1000) | more
        page = ask(url + "/query", keep=True, **form)["features"]
        for f in page:
            g = f["geometry"]
            out.append((f["attributes"], g["x"], g["y"]) if "x" in g else (f["attributes"], *g["points"][0][:2]))
        if len(page) < 1000:
            return out


def areas():
    for name, note, y, x in AREAS:
        yield point("shelter", "Shelter area", name, note, x, y, whole=400)


def appalachian():
    """The National Park Service and Appalachian Trail Conservancy's own list."""
    here = "State='7'"  # Pennsylvania
    clean = lambda a, *drop: re.sub(r"\s+", " ", re.sub("|".join([r"\(PA\)", *drop]), "", a["Name"])).replace("Mtn", "Mountain").replace("PA Rte", "PA").strip()
    for a, x, y in service(APPALACHIAN + "4", here):
        yield point("shelter", "Shelter", re.sub(r" \d$", "", clean(a)), "", x, y)
    for a, x, y in service(APPALACHIAN + "1", here):
        group = a["Type"] == "1"
        yield point("camp", "Campsite", clean(a), "For groups." if group else "", x, y)
    for a, x, y in service(APPALACHIAN + "2", here):
        yield point("parking", "Parking", clean(a, r" Parking Area( \d)?$"), "", x, y)
    for a, x, y in service(APPALACHIAN + "3", here):
        yield point("toilets", "Privy", clean(a), "", x, y)
    for a, x, y in service(APPALACHIAN + "5", here):
        if a["Status"] == "Primary View":
            yield point("vista", "Vista", clean(a, r" Vista( \d+A?)?$"), "", x, y)


def north_country():
    """The North Country Trail Association's own list. Its streams are left to streams.py."""
    for a, x, y in service(NORTH_COUNTRY, "state='PA'"):
        name = re.sub(r"\s+", " ", re.sub(r"\[poi\]|^(Parking|Shelter|Camping|Campsite|POI|Bridge)$", "", (a["waypointName"] or "").strip(), flags=re.I)).strip()
        note = (a["descriptionText"] or "").strip()
        note = {"Private": "Private campground.", "Fee, Reservation": "Fee. Reservation required.", "No Water": "No water.",
                "Undeveloped": "Undeveloped."}.get(note, note if len(note) > 30 else "")
        kind = a["wptType"]
        if kind == "Parking":
            yield point("parking", "Parking", name, note, x, y)
        elif kind == "Shelter" and "Picnic" not in name:
            yield point("shelter", "Shelter", name, note, x, y)
        elif kind == "Camping":
            big = re.search(r"campground|campgrou$|recreation area|rec area|camping park", name, re.I)
            yield point("camp", "Campground" if big else "Campsite", re.sub("Campgrou$", "Campground", name), note, x, y)
        elif kind == "POI" and re.search(r"spigot", name, re.I):
            yield point("water", "Drinking water", name, "", x, y, rate=0)
        elif kind == "POI" and re.search(r"falls$", name, re.I):
            yield point("waterfall", "Waterfall", name, "", x, y)
        elif kind == "POI" and re.search(r"lookout tower", name, re.I):
            yield point("vista", "Lookout tower", "", "Check that it is open before you climb it.", x, y)
        elif kind == "POI" and re.search(r"rock$|old stone house|schoolhouse$|lime kiln|natural bridge|covered bridge|monument|scenic area|register", name, re.I):
            yield point("landmark", "Landmark", name, "", x, y)


def rachel_carson():
    """The Rachel Carson Trails Conservancy's own list, for the two trails it looks after."""
    short = {r"\bRd\b": "Road", r"\bVly Trl\b": "Valley Trail", r"\bTwp bldg\b": "Township building"}
    for trail, file in (("Baker Trail", "bt-geojson"), ("Rachel Carson Trail", "rct-geojson")):
        for f in ask(RCTC + file, keep=True)["features"]:
            if f["geometry"]["type"] != "Point":
                continue
            (x, y), name = f["geometry"]["coordinates"][:2], f["properties"]["name"]
            for a, b in short.items():
                name = re.sub(a, b, name)
            if name.lower().endswith("terminus"):
                name = f"{trail} {name.lower()}"
            layer, kind = {"parking": ("parking", "Parking"), "shelter": ("shelter", "Shelter")}.get(f["properties"]["type"], ("camp", "Campground"))
            yield point(layer, kind, name, "", x, y)


def state():
    """Campgrounds, game land parking and notable geology, from Pennsylvania's own maps."""
    for a, x, y in service(PASDA + "DCNR2/MapServer/28", orderByFields="OBJECTID_1"):
        pets = {"Yes": " Pets allowed.", "No": " No pets."}.get(a["PETS_ALLOW"], "")
        yield point("camp", "Campground", a["Name"].strip(), f"{a['NUM_SITES']} sites, state park. {a['RESTROOMS'] or 'No'} restrooms.{pets} Reservation and fee.", x, y)
    for a, x, y in service(PASDA + "PennsylvaniaGameCommission/MapServer/9", orderByFields="OBJECTID"):
        yield point("parking", "Parking", f"State Game Lands {a['SGL']} lot", "", x, y)
    for a, x, y in service(PASDA + "DCNR2/MapServer/36", orderByFields="OBJECTID"):
        kind = re.sub(r"\s+", " ", a["CommonName"] or "").strip(" ,")
        text = re.sub(r"\s+", " ", a["GeneralDescription"] or "").strip()
        if "scenic view" in kind:
            yield point("vista", "Vista", a["SiteName"].strip(), text, x, y)
        elif kind == "waterfall":
            yield point("waterfall", "Waterfall", a["SiteName"].strip(), text, x, y)
        else:
            plain = {"Cultural": "Historic site", "": "Landmark", "pinnacle or spire": "Rock formation", "rock city": "Rock formation",
                     "erosion resistant outcrop": "Rock formation", "invertebrate fossils": "Fossil site", "meander": "River bend"}
            yield point("landmark", plain.get(kind, kind[:1].upper() + kind[1:]), a["SiteName"].strip(), text, x, y, reach=GEOLOGY_REACH)


def usgs():
    for a, x, y in service(NHD + "2", "ftype IN (458,487)", geometry=BOX, geometryType="esriGeometryEnvelope", inSR=4326):
        if a["ftype"] == 458 and not USELESS.search(a["gnis_name"] or ""):
            yield point("water", "Spring", a["gnis_name"] or "", "", x, y, rate=0)
        elif a["ftype"] == 487:
            yield point("waterfall", "Waterfall", a["gnis_name"] or "", "", x, y)


def gap(a, b):
    return math.dist(a["xy"], b["xy"])


def merge_pitches(pitches, sites):
    """Numbered pitches in a campground become one point; a pitch out on its own stays a campsite."""
    left = [p for p in pitches if all(gap(p, s) > 300 for s in sites)]
    out = []
    while left:
        group, queue = [], [left.pop()]
        while queue:
            p = queue.pop()
            group.append(p)
            queue += [q for q in left if gap(p, q) <= 150]
            left = [q for q in left if gap(p, q) > 150]
        if len(group) < 4:
            out += group
        else:
            closest = min(group, key=lambda p: p["near"][0][1])
            out.append(closest | {"name": "", "kind": "Camping area", "note": f"{len(group)} sites mapped."})
    return out


def far_lots(lots, kept, grid, profiles):
    """Parking lots that are not beside a trail, but are the closest there is to a stretch of it on public land."""
    names, miles, found = profiles["names"], defaultdict(list), defaultdict(list)
    for p in kept:
        for trail, _, mile in p["near"]:
            if mile is not None:
                miles[trail].append(mile)
    options = [(entry, n) for n, p in enumerate(lots) for entry in near(grid, *p["xy"], FAR_LOT) if entry[2] is not None]
    for (trail, metres, mile), n in sorted(options, key=lambda o: (o[0][1] // 100, not lots[o[1]]["name"], o[0][1])):
        public = any(a <= mile <= b and names[land] for a, b, _, land in profiles["trails"][trail]["land"])
        if public and all(abs(mile - m) >= LOT_GAP for m in miles[trail]):
            miles[trail].append(mile)
            found[n].append([trail, metres, mile])
    there = {tuple(p["at"]): p for p in kept}
    for n, entries in found.items():
        p = there.get(tuple(lots[n]["at"]))
        if p:
            p["near"] = p["near"] + entries  # already shown for another trail
        else:
            yield lots[n] | {"near": entries}


def nearest_town(towns, p):
    """The town a store or motel belongs to: the closest within 4 km, or a hamlet if there is one much closer."""
    best = min(((math.dist(p["xy"], xy) * (3 if hamlet else 1), name) for name, hamlet, xy in towns), default=(9e9, ""))
    return best[1] if best[0] <= 4000 else ""


def merge(sources):
    """One list per layer. The first source comes first; later ones only add what is missing."""
    layers = defaultdict(list)
    for number, source in enumerate(sources):
        for p in source:
            for q in layers[p["layer"]]:
                apart = gap(p, q)
                if q["from"] != number:
                    same = apart < (600 if p["kind"] == q["kind"] == "Campground" else q.get("whole", SAME[p["layer"]]))
                    same = same or p["name"] == q["name"] != "" and apart < (1000 if p["layer"] == "landmark" else 400)
                else:
                    same = apart < TWICE[p["layer"]] and (not p["name"] or not q["name"] or p["name"] == q["name"]
                                                          or p["layer"] == "shelter" or p["kind"] == "Gas station")
                    if same and p["layer"] == "shelter":
                        q["count"] = q.get("count", 1) + 1
                if same:
                    q["name"] = q["name"] or p["name"]
                    q["note"] = q["note"] or p["note"]
                    break
            else:
                layers[p["layer"]].append(p | {"from": number})
    whole = [p for p in layers["shelter"] if "whole" in p]
    layers["camp"] = [p for p in layers["camp"] if all(gap(p, q) > q["whole"] for q in whole)]
    for p in layers["shelter"]:
        many = p.get("count", 1) > 1
        if many:
            p["name"] = "" if re.fullmatch(r"shelter \d+", p["name"], re.I) else p["name"]
            p["note"] = f"{p['count']} shelters here. {p['note']}".strip()
        if p["kind"] == UNSURE:
            p["note"] += (" " if p["note"] else "") + f"Type not recorded. {'They could be picnic shelters' if many else 'It could be a picnic shelter'}."
    return layers


def main():
    trails = load_trails()
    grid = index_routes(trails)

    def close(points):
        for p in points:
            layer = {"pitch": "camp", "named vista": "vista"}.get(p["layer"], p["layer"])
            found = near(grid, *p["xy"], p.pop("reach", None) or (FOOD_REACH if p["kind"] in FOOD.values() else REACH[layer]))
            if found:
                yield p | {"near": found}

    mapped, fords, towns, date = openstreetmap()
    found = defaultdict(list)
    for p in close(mapped):
        found[p["layer"]].append(p)
    found["camp"] += [p | {"layer": "camp"} for p in merge_pitches(found.pop("pitch", []), found["camp"])]
    # Some vistas are only mapped as a peak or a sign with "Vista" in its name.
    found["vista"] += [p | {"layer": "vista", "name": p["name"].split(" - ")[0]} for p in found.pop("named vista", [])]
    # The same place is often mapped twice, as a point and as a building. The one with more to say comes first.
    osm = sorted((p for points in found.values() for p in points),
                 key=lambda p: (p["kind"] in ("Gas station", "Trailhead", UNSURE), -len(p["note"]), not p["name"], p["at"]))
    # The people who look after a place come before everyone else.
    first, last = [list(s()) for s in (areas, appalachian, north_country, rachel_carson)], [list(s()) for s in (usgs, state)]
    points = merge([*(list(close(s)) for s in first), osm, *(list(close(s)) for s in last)])
    lots = [p for source in (*first, mapped, *last) for p in source if p["layer"] == "parking"]
    points["parking"] += list(far_lots(lots, points["parking"], grid, load("profiles.js")))
    for p in points["supplies"] + points["lodging"]:
        p["town"] = nearest_town(towns, p)

    # A stream is worth showing even beside a spring or a tap, so these are simply added.
    streams = list(close(stream_points(trails)))
    for p in streams:
        if p["near"][0][1] <= 40 and any(math.dist(p["xy"], f) < 40 for f in fords):
            p["ford"] = 1
    points["water"] += streams

    out = []
    for layer in REACH:
        for p in points[layer]:
            notice = next((text for name, text in NOTICES.items() if name in p["name"]), "")
            p["note"] = " ".join(s for s in (notice, p["note"]) if s)
        print(f"{layer:9}{len(points[layer]):5}  {dict(Counter(p['kind'] for p in points[layer]))}")
        out += [{k: v for k, v in p.items() if v and k not in ("xy", "from", "count", "whole")} for p in points[layer]]
    print("streams marked as having no bridge:", sum("ford" in p for p in streams))
    save("points.js", "POINT_DATA", {"date": date, "points": out})


if __name__ == "__main__":
    main()
