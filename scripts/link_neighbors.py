"""Find where the trails of different states meet, and how popular the new ones are. Writes data/near-links.js.

    python scripts/link_neighbors.py

Run it after build_neighbor.py, whenever a state was built again. Wikipedia allows only few requests at a time. Popularity is
counted as in build_popularity.py, over the same 12 months, so that the stars mean the same. Needs only Python itself.
"""
import json
import math
import time
import urllib.parse
from collections import defaultdict

import common
from build_popularity import URL
from build_profiles import SAMPLE, meetings
from common import DATA, along, ask, index_routes, load, main_route, save

STATES = ["ny", "nj", "md", "wv", "oh"]
# Articles about the trail itself, by their exact names, because a redirect is counted apart. A trail with none has no stars. The
# pieces of the Appalachian and the Finger Lakes Trail are left out, because the article is about all of it, and so are North
# Fork Mountain and Devil's Path, whose articles are about the mountains.
ARTICLES = {
    "northville-placid": "Northville–Placid Trail", "long-path": "Long Path", "taconic-crest": "Taconic Crest Trail", "south-taconic": "South Taconic Trail",
    "batona": "Batona Trail", "catoctin": "Catoctin Trail", "paumanok": "Paumanok Path", "cranberry-lake": "Cranberry Lake 50",
}


def near(state):
    source = (DATA / f"near-{state}.js").read_text(encoding="utf-8")
    return json.loads(source[source.index(f"NEAR.{state.upper()} = ") + len(state) + 8:source.rindex(";")])


def views(first, last):
    out = {}
    for tid, title in ARTICLES.items():
        name = urllib.parse.quote(title.replace(" ", "_"), safe="")
        try:
            months = ask(URL % (name, first.replace("-", "") + "01", last.replace("-", "") + "28"), keep=True)["items"]
        except (Exception, SystemExit) as error:
            print("no article:", title, error)
            continue
        if len(months) == 12:
            out[tid] = sum(m["views"] for m in months)
            print(f"{out[tid]:>8} {title}", flush=True)
        time.sleep(3)
    return out


def main():
    home = [("pa", t) for t in load("trails.js")["trails"]]
    away = [(s, t) for s in STATES for t in near(s)["trails"]]
    links = defaultdict(list)
    for state, trail in home + away:
        # What is in the same file, and what a new trail meets in Pennsylvania, is there already.
        others = [t for s, t in away if s != state]
        grid = index_routes(others)
        spots, usual = [], common.KX
        common.KX = 111_320 * math.cos(math.radians(trail.get("north", 41)))  # miles as the trail's own script measured them
        for line, start, miles in main_route(trail):
            points = along(line, max(1, round(miles / SAMPLE / 4)))
            spots += [(start + miles * i / (len(points) - 1), x, y) for i, (x, y) in enumerate(points)]
        common.KX = usual
        if found := meetings(trail["id"], spots, grid):
            links[trail["id"]] = found
            print(trail["id"], found)
    counted = load("popularity.js")
    save("near-links.js", "NEAR = window.NEAR || {}; window.NEAR.links", {"links": links, "views": views(counted["from"], counted["to"])})


if __name__ == "__main__":
    main()
