"""List the towns that a question can name, as in "a loop near Scranton". Writes data/towns.js.

    python scripts/build_towns.py

From the US Census Bureau's gazetteer, which is public domain: every city, borough and town in Pennsylvania, and a few
large cities close to it. Needs only Python itself.
"""
import json
import re
import urllib.request

from common import CACHE, DATA

URL = "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_gaz_place_%s.txt"
NEARBY = {"36": ["New York", "Buffalo", "Rochester", "Syracuse", "Binghamton", "Ithaca", "Elmira", "Corning", "Jamestown", "Olean"],
          "34": ["Newark", "Trenton", "Camden"], "24": ["Baltimore", "Hagerstown", "Frederick", "Cumberland"], "11": ["Washington"],
          "39": ["Cleveland", "Akron", "Youngstown", "Columbus"], "10": ["Wilmington"], "54": ["Morgantown", "Wheeling"]}


def places(state):
    saved = CACHE / f"towns-{state}.txt"
    if not saved.exists():
        CACHE.mkdir(exist_ok=True)
        with urllib.request.urlopen(URL % state, timeout=60) as reply:
            saved.write_bytes(reply.read())
    head, *rows = saved.read_text(encoding="utf-8-sig").splitlines()
    keys = [key.strip() for key in head.split("|")]
    for row in rows:
        yield dict(zip(keys, (cell.strip() for cell in row.split("|"))))


def main():
    towns = {}
    # Pennsylvania comes last, so that its towns win: "Washington" is the one in Pennsylvania, "Washington DC" is not.
    for state in [*NEARBY, "42"]:
        best = {}
        for place in places(state):
            kind = re.search(r" (city|borough|town|municipality)( \(balance\))?$", place["NAME"])
            if not kind:
                continue
            name, size = place["NAME"][:kind.start()], int(place["ALAND"])
            if state != "42" and name not in NEARBY[state]:
                continue
            # A few boroughs share a name. The larger one is meant more often.
            if size > best.get(name, (0,))[0]:
                best[name] = (size, [round(float(place["INTPTLONG"]), 3), round(float(place["INTPTLAT"]), 3)])
        assert state == "42" or len(best) == len(NEARBY[state]), (state, NEARBY[state], best)
        towns.update({f"{name} DC" if state == "11" else name: at for name, (_, at) in best.items()})
    target = DATA / "towns.js"
    text = json.dumps(dict(sorted(towns.items())), ensure_ascii=False, separators=(",", ":"))
    target.write_text(f"window.TOWNS = {text};\n", encoding="utf-8", newline="\n")
    print(f"{len(towns)} towns, {target.stat().st_size / 1000:.0f} kB")


if __name__ == "__main__":
    main()
