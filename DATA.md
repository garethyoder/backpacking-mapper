# Refreshing the trail data

Where the data of each state comes from, how to get it again, and what went wrong last time. For whoever refreshes the map.
[README.md](README.md) names every source.

## In short

The scripts need Python with a few packages, best in an environment of its own:

    pip install geopandas pyarrow pyogrio scipy shapely osmium

| To refresh | Run | Writes |
| --- | --- | --- |
| Pennsylvania | The scripts under *Update the data* in the README, in order | `data/trails.js` and the files beside it |
| Paths off Pennsylvania's side trails | `python scripts/build_neighbor.py PA` | `data/near-pa.js` |
| New York | `python scripts/build_neighbor.py NY` | `data/near-ny.js` |
| New Jersey | `python scripts/build_neighbor.py NJ` | `data/near-nj.js` |
| Maryland, with Delaware | `python scripts/build_neighbor.py MD` | `data/near-md.js` |
| West Virginia | `python scripts/build_neighbor.py WV` | `data/near-wv.js` |
| Ohio | `python scripts/build_neighbor.py OH` | `data/near-oh.js` |
| Where trails of different states meet, and their stars | `python scripts/link_neighbors.py`, after any of the above | `data/near-links.js` |

1. **Delete `scripts/cache/replies/` and `scripts/cache/extracts/` first**, or you get the old data again. The scripts keep everything
   there, so that one that stopped halfway goes on where it was.
2. Run `python scripts/extracts.py` once. It gets OpenStreetMap for all the states, about 3 GB, and picks out what the map needs. Then
   run each state, and `link_neighbors.py` last. A state takes a few minutes, and New York about an hour, because USGS answers slowly. Run
   one state at a time.
3. Read what it prints. Each trail has its miles, side trails, road miles and gaps. Compare them with the table below.
4. Run `npm test`, open the map, and look at each trail that changed.
5. Raise the version, as AGENTS.md says, and put the new date in *Last refreshed*.

To try one trail without writing anything: `python scripts/build_neighbor.py NY devils-path`.

**A refresh can move miles.** Trips, markers and saved stretches are kept by mile. If a main route gets a new line, a camp that
someone planned at mile 12 can end up beside the trail. So refresh when there is a reason, and not for its own sake.

## How it fits together

- `scripts/neighbors.py` is the list of trails: name, area, link, and which OpenStreetMap relations make up the line. **To add a
  trail, add a line there** and run its state. Its id may never change, because trips are saved under it.
- `scripts/build_neighbor.py` does the rest for one state, and writes one file with everything about it.
- `join.js` adds those files to Pennsylvania's when the map opens. Pennsylvania's own files stay as they are.
- `CAMPING` in `neighbors.py` has the camping rules, with their sources. It is written by hand.

### Side trails, and trails off the side trails

For each trail the script asks for every named or blazed path within 5 miles, and sorts them in two steps:

1. Paths that touch a main route. The trail's page lists them with their miles.
2. Paths that touch one of those. They have `via`, the name of the side trail that they branch off. They are there so that people can
   put together shorter loops.

It leaves out bicycle paths, paths over 16 miles, paths under about 260 feet, and those that lie on the main route.

## Sources

| What | Source | Good to know |
| --- | --- | --- |
| Routes, side trails, places, road walks | OpenStreetMap, from the daily state extracts of download.geofabrik.de | `scripts/extracts.py`. A trail that runs through another state needs that state's extract too: see `EXTRACTS` in `build_neighbor.py` |
| Heights | USGS 3DEP | A sample every 0.025 mile |
| Streams, rivers and lakes | USGS NHDPlus HR | Asked for in boxes, which is much quicker than along a line. The ratings were set with stream gauges in Pennsylvania only |
| Whose land it is | USGS PAD-US 4.1, the layer `Fee_Managers_PADUS` | It misses some land. Where it knows nothing, the page says so |
| State borders | US Census Bureau, TIGERweb | Cut trails at the state line |
| Towns in questions | US Census Bureau gazetteer, in `build_towns.py` | A town in Pennsylvania wins over one with the same name elsewhere |
| Stars | Wikipedia page views | Over the same 12 months as Pennsylvania's. Run `build_popularity.py` first |

## The trails

OpenStreetMap's number is that of the route: `https://www.openstreetmap.org/relation/` and the number.

### New York

23 trails, 469 side trails and 257 paths off those. Last refreshed on December 28, 2026.

| Trail | Id | Miles | Known gaps, in miles | OpenStreetMap |
| --- | --- | --- | --- | --- |
| Appalachian Trail (New York) | `appalachian-ny` | 87.9 | none | 2007688 |
| Northville-Placid Trail | `northville-placid` | 137 | none | 4286650 |
| Cranberry Lake 50 | `cranberry-lake` | 48.8 | none | 7580730 |
| Finger Lakes Trail (Allegany region) | `finger-lakes-allegany` | 97.5 | none | 12725656 |
| Finger Lakes Trail (western region) | `finger-lakes-west` | 133 | none | 12725657 |
| Finger Lakes Trail (eastern region) | `finger-lakes-east` | 155 | none | 12725658 |
| Finger Lakes Trail (Catskill region) | `finger-lakes-catskills` | 182 | none | 12725661 |
| Crystal Hills Trail | `crystal-hills` | 46.7 | none | 11366018 |
| Bristol Hills Trail | `bristol-hills` | 53.5 | none | 3630775 |
| Letchworth Trail | `letchworth` | 24.7 | none | 12728272 |
| Onondaga Trail | `onondaga` | 37.7 | none | 5143274 |
| Link Trail | `link` | 36.0 | 1.27 | 4856726 |
| Long Path | `long-path` | 371 | 4.82, 8.35, 1.97, 0.24 | 919642 |
| Devil’s Path | `devils-path` | 22.0 | none | 5461814 |
| Escarpment Trail | `escarpment` | 22.0 | none | 3971080 |
| Shawangunk Ridge Trail | `shawangunk-ridge` | 64.2 | none | 3934864 |
| Highlands Trail (New York) | `highlands-ny` | 42.0 | none | 6335422 |
| Ramapo-Dunderberg Trail | `ramapo-dunderberg` | 21.2 | 0.35 | 5485397 |
| Suffern-Bear Mountain Trail | `suffern-bear-mountain` | 21.6 | none | 4266621 |
| Taconic Crest Trail | `taconic-crest` | 18.6 | none | 7041837 |
| South Taconic Trail | `south-taconic` | 14.9 | none | 11160927 |
| Westside Overland Trail | `westside-overland` | 27.0 | none | 18618250 |
| Paumanok Path | `paumanok` | 120 | none | 12900097 |

### New Jersey

3 trails, 136 side trails and 87 paths off those. Last refreshed on December 28, 2026.

| Trail | Id | Miles | Known gaps, in miles | OpenStreetMap |
| --- | --- | --- | --- | --- |
| Appalachian Trail (New Jersey) | `appalachian-nj` | 67.9 | none | 2007688, 18326382 |
| Batona Trail | `batona` | 52.7 | none | 4129027 |
| Highlands Trail (New Jersey) | `highlands-nj` | 124 | 0.13, 0.13 | 6335422 |

### Maryland, with Delaware

8 trails, 99 side trails and 54 paths off those. Last refreshed on December 28, 2026.

| Trail | Id | Miles | Known gaps, in miles | OpenStreetMap |
| --- | --- | --- | --- | --- |
| Appalachian Trail (Maryland) | `appalachian-md` | 39.8 | none | 18330829 |
| Catoctin Trail | `catoctin` | 26.6 | none | 6249386 |
| C&O Canal Towpath | `co-canal` | 179 | 0.72, 0.31, 0.56, 0.13 | Paths by name, in a box |
| Green Ridge Trail | `green-ridge` | 22.1 | none | 11490616 |
| Big Savage Mountain Trail | `big-savage` | 16.4 | none | 14870713 |
| Meadow Mountain Trail | `meadow-mountain` | 11.7 | none | 14870804 |
| Tuscarora Trail (Maryland and West Virginia) | `tuscarora-south` | 69.9 | none | 10449263 |
| Mason-Dixon Trail (Maryland and Delaware) | `mason-dixon-south` | 73.1 | 0.86 | 1820324 |

### West Virginia

5 trails, 50 side trails and 6 paths off those. Last refreshed on December 28, 2026.

| Trail | Id | Miles | Known gaps, in miles | OpenStreetMap |
| --- | --- | --- | --- | --- |
| North Fork Mountain Trail | `north-fork-mountain` | 21.6 | 1.29 | Paths by name, in a box |
| Dolly Sods Wilderness | `dolly-sods` | 20.4 | none | Paths by name, in a box |
| Otter Creek Wilderness | `otter-creek` | 23.4 | 0.17 | Paths by name, in a box |
| Seneca Creek Backcountry | `seneca-creek` | 20.4 | none | Paths by name, in a box |
| Cranberry Wilderness | `cranberry` | 17.7 | none | Paths by name, in a box |

### Ohio

10 trails, 84 side trails and 43 paths off those. Last refreshed on December 28, 2026.

| Trail | Id | Miles | Known gaps, in miles | OpenStreetMap |
| --- | --- | --- | --- | --- |
| Shawnee Backpack Trail | `shawnee-backpack` | 36.4 | none | 9690607 |
| Burr Oak Lakeview Trail | `burr-oak` | 21.2 | none | 17557030 |
| Wildcat Hollow Trail | `wildcat-hollow` | 14.5 | none | 17557029 |
| Zaleski Backpack Trail | `zaleski` | 16.6 | none | 12876085, 12876137, 12876119 |
| Logan Trail | `logan-trail` | 16.6 | none | 19442214, 19442276 |
| Vesuvius Backpack Trail | `vesuvius` | 16.1 | none | 9433514 |
| Archers Fork Trail | `archers-fork` | 13.1 | 0.18 | Paths by name, in a box |
| Steve Newman Worldwalker Perimeter Trail | `east-fork` | 31.3 | none | 17484306 |
| Buckeye Trail (Old Man’s Cave section) | `buckeye-hocking` | 52.7 | none | 2104521 |
| Buckeye Trail (New Straitsville section) | `buckeye-straitsville` | 61.0 | none | 7357823 |

### Pennsylvania

The list of its 29 trails is in `scripts/build_trails.py`. 335 paths that branch off its side trails are in `data/near-pa.js`, last refreshed on December 28, 2026.

## What is missing, and why

- **Virginia and Massachusetts.** Virginia does not border Pennsylvania, so the Tuscarora Trail stops at its line.
- **Allegheny Trail (West Virginia).** OpenStreetMap has it only in scattered pieces. Look again at a refresh.
- **The rest of the Buckeye Trail (Ohio).** It goes around the whole state in sections, much of it on roads. Two sections in the
  southeast are here. Each other one has a relation of its own and can be added with one line.
- **Harriman's many trails.** Two are main trails here. The others are side trails.
- **Finger Lakes Trail.** It is in OpenStreetMap by region, and so it is here.
- **Polluted streams.** Only Pennsylvania's list is used. The pages of the other states say that there is none.
- **Notices, closures, phone numbers and best direction.** Nobody has read the pages of the new trails for these yet.

## Camping rules

Checked on December 28, 2026, each with its page in `CAMPING`: the Appalachian Trail in three states, the C&O Canal, New York's
state land, private land on the Finger Lakes Trail, Maryland's Savage River State Forest, and Ohio's three backpack trails in state
forests (Shawnee, Zaleski, Logan).

Not checked yet, so their pages say that you have to ask:

- **Monongahela and Wayne National Forests.** The Forest Service's site refuses scripts. Open it in a browser.
- **Green Ridge State Forest in Maryland, and Ohio's state parks (Burr Oak, East Fork).** We did not find a page with the rule. The site
  ohiodnr.gov answers scripts with *404*, so those two trails have no link.
- **Batona Trail, Harriman and Bear Mountain, Long Island and the Taconics.** Not found yet.

To add one, read the agency's own page, put the rule and the link into `CAMPING`, and run the state again.

## Traps

- A mapped loop often has a small gap. The script closes gaps of up to 650 feet to find the outside of a loop, but it does not count them
  as trail.
- A wilderness has no official main trail. The main route of Dolly Sods, Otter Creek, Seneca Creek and Cranberry is the outside of the
  network of named paths. All other paths are side trails.
- **Do not use overpass-api.de for whole states.** We tried, and it stopped answering. Pennsylvania's older scripts still use it, for a few
  requests. It answers *406* to a program that does not say what it is.
- An extract ends at the state line. A trail's way through a state without an extract shows up as a gap in this one.
- **The stream maps of USGS are often slow or down.** With `nowater` at the end, `build_neighbor.py` leaves the streams out, so that you can
  go on with the rest. Run it again without that before you publish: a test fails if a state has no streams.
- Wikipedia counts a redirect apart. Use the exact name of the article. *Link Trail* leads to Pennsylvania's Standing Stone Trail, and *North
  Fork Mountain* and *Devil's Path* are about mountains, so those trails have no stars.
