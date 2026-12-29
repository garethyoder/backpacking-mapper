"""Find out how popular each trail is. Writes data/popularity.js.

    python scripts/build_popularity.py

Nobody publishes how many people walk these trails. What is public, and counted in the same way for all of them, is how
often people read a trail's article on Wikipedia. This adds up the last 12 full months, without robots. The counts are in
the public domain (CC0). Wikipedia allows only few requests at a time, so it takes a few minutes. Needs only Python itself.
"""
import json
import time
import urllib.parse
from datetime import date, timedelta

from common import DATA, ask, load_trails

URL = "https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/%s/monthly/%s00/%s00"
# The articles that are not called what the trail is called here. None: there is no article about the trail. The one about
# the park around the Raccoon Loop would count everyone who wants to know about the park.
ARTICLES = {
    "mid-state": "Mid State Trail (Pennsylvania)", "tracy-ridge": "Tracy Ridge Hiking Trail System",
    "pinchot": "Pinchot Trail System", "mason-dixon": "Mason–Dixon Trail", "raccoon": None,
}


def main():
    last = date.today().replace(day=1) - timedelta(days=1)
    first = date(last.year - (last.month < 12), last.month % 12 + 1, 1)
    views = {}
    for trail in load_trails():
        title = ARTICLES.get(trail["id"], trail["name"])
        if not title:
            continue
        name = urllib.parse.quote(title.replace(" ", "_"), safe="")
        months = ask(URL % (name, f"{first:%Y%m%d}", f"{last:%Y%m%d}"), keep=True)["items"]
        assert len(months) == 12, (title, len(months))
        views[trail["id"]] = sum(month["views"] for month in months)
        print(f"{views[trail['id']]:>8} {title}", flush=True)
        time.sleep(4)
    views = dict(sorted(views.items(), key=lambda item: -item[1]))
    text = json.dumps({"from": f"{first:%Y-%m}", "to": f"{last:%Y-%m}", "views": views}, separators=(",", ":"))
    (DATA / "popularity.js").write_text(f"window.POPULARITY = {text};\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
