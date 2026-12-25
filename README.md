# Backpacking Mapper

An interactive map of 29 Pennsylvania backpacking trails: a flat state map and a 3D terrain
view, with satellite, topo and hill-shading layers you can switch on and off.

## Open it

Open `index.html` in a browser. There is nothing to install or build, and no API key. An internet
connection is needed for map tiles.

`python scripts/bundle.py map.html` writes the same map as a single file you can send to someone.

## Where the data comes from

| What | Source |
| --- | --- |
| Trail routes | USGS National Transportation Dataset, and OpenStreetMap (ODbL) via Overture Maps |
| Satellite, topo | USGS The National Map |
| 3D terrain, hill shading | Terrain Tiles on AWS |

No route is drawn by hand. Where neither source has a trail's route, the map shows a gap and the
trail's card says it is incomplete. "Mapped" miles can exceed the listed length when a source
includes alternates. Only the Pennsylvania parts of multi-state trails are mapped.

Use it for planning, and carry a current official map.

## Update the routes

    pip install geopandas pyarrow pyogrio scipy shapely
    python scripts/fetch_sources.py
    python scripts/build_trails.py

`build_trails.py` holds the trail list and prints how much of each trail was found. If the Overture
release in `fetch_sources.py` has expired, set `OVERTURE_RELEASE` to a current one.
