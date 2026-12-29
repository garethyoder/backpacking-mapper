# Backpacking Mapper

An interactive map of 29 backpacking trails in Pennsylvania and 49 in the states around it: a flat map and a 3D terrain
view, with satellite, topo, road and hill-shading layers you can switch on and off. It also works as a free app on
an iPhone or Android phone, with a walking mode and maps for places without service.

[REQUIREMENTS.md](REQUIREMENTS.md) lists what it has to do and how far along that is. [AGENTS.md](AGENTS.md) is for
working on the code. [CHANGELOG.md](CHANGELOG.md) says what changed in each version.

- **Click a trail** for its page: an elevation chart, climb, walking time, water, camping rules,
  shelters and campsites, parking, food and lodging, connecting trails, notices and phone numbers.
  Drag across the chart, or type two miles, and everything on the page is worked out again for that
  stretch.
- **Pick a state** under *Filters* to see only its trails. You can also ask for "a loop in West Virginia".
- **For a shorter route,** open *Side trails and connectors* and *Paths off the side trails* on a trail's page. The second list has
  paths that do not touch the main trail, but one of its side trails. The map shows them, but it does not add up a loop for you.
- **The main trail stands out, in the color of its blazes.** Pick a trail and it is drawn wide, with a dark edge.
  Its side trails, connectors and alternates are thin lines in the color of their own blazes. A dashed gray line
  is a side trail without blazes, or one whose color no source tells. Click one for its name, length, blazes and
  the miles where it meets the main trail, or find it in the list on the trail's page.
- **Ask the search box** in everyday words: "find me a trail that is a loop and is less than 30 miles", "an easy weekend
  trip", "near Scranton with waterfalls". The list and the map keep only the trails that fit, and the list says why. It
  understands miles, days, loops, difficulty, climbing, water, camping, road walks, sights, towns and parts of the state,
  and it works without service. It is a set of rules, not an AI service, and your questions stay on your device.
- **The most popular trail is first in the list.** Nobody counts the hikers, so this goes by how often people read about a
  trail on Wikipedia. Up to five stars show it. They do not say how good the trail is.
- **Ratings** from hikers, such as 4.3 of 5, take the place of those stars once five people have rated a trail. Their comments are
  on the trail's page from the first one on. They need the accounts, so a copy of the map without those has no ratings.
- **Filters**, under the search box, opens to show only one state, only overnight trails or only your favorites, and to show or hide all trails.
- **Every trail has a direction**: the way most people walk it, or the one its club or a guidebook
  describes. *Reverse* turns the trail around, and then its miles, climb, chart and markers all count from
  the other end.
- **A 3D flyover** follows any trail from above, as a drone would: press *Fly over the trail in 3D* on its
  page. It goes the way the trail runs, so *Reverse* turns it around. Pause it to look around, jump to
  another mile, or pick a stretch and fly only that. Trails over 27 miles are flown faster and from higher
  up; a shorter stretch of one is flown lower and slower. On the way it calls out the steepest climbs, the longest
  water carries, a long road walk and a few sights. The settings and the elevation chart work during the flight.
- **Mile markers** stand every 10 miles when you are zoomed out, and every half mile up close.
- **Road walks** are the parts of a trail with dashes down the middle. Each trail's page lists them,
  with the names of the roads.
- **Points of interest** have their own layers: water, shelters, campsites, parking, vistas,
  waterfalls, landmarks, toilets, food and supplies, and lodging.
- **Water is rated** from a trickle that is often dry in summer to a river that always has water.
- **My trips** has as many trips as you like, also several on one trail. Each has a name, a first day, a goal for each day
  and a note. Pick a trail and press *Plan a trip*. Then right-click the map where you want to stop for the night, or
  click a camp, and choose *Set as goal*. You see the miles, climb, water and camping rules of each day.
- **Mark a trip as completed** when you are back. The map fills in the day and the miles, and you can correct them. *My
  trips* adds up your miles, and the trail shows when you walked it. *Undo* takes it back, and *Walk it again* makes a new
  trip with the same goals.
- **Rate the trail** with one to five stars once a trip is completed, and write some comments. They are saved with the trip.
  With an account, *Post for other hikers* shows them to everyone, without your name. *Stop showing it* takes them back.
- **A heart** makes a trail or a place a favorite. *Favorites only*, in the *Filters*, leaves the other trails off the map.
- **Settings**, in the upper right, has the map layers, points of interest, and dark mode. On a computer it also has *Send
  to phone*, which shows a QR code to scan. On a phone it has *Share* instead, which sends the map's link to someone.
- **Dark mode** follows your device until you switch it on or off in the settings.
- **Hide** and **Trail list**, in the upper left on a computer, close and open the list of trails. On a phone, swipe
  down to close the list, *Walk*, *Trips* or *Offline*, and tap its button at the bottom to open it again.
- **Terms and conditions** and the **privacy policy** are under the list of trails, and on a phone in the settings.
- **Report a problem** is in the settings, on every trail's page and on every place you click. It opens a
  GitHub issue with the trail, mile and position already filled in. Without a GitHub account you can copy the
  text and send it another way.
- **Request a feature** is beside it in the settings. It opens a GitHub issue in the same way, with your idea filled in.

## Open it

On a computer, open `index.html` in a browser. There is nothing to install or build, and no API key. An
internet connection is needed for map tiles.

`python scripts/bundle.py map.html` writes the same map as a single file you can send to someone.

## On a phone

On a computer, choose *Settings*, then *Send to phone*, and scan the code. Or open
**https://d3gvwlv945bvuv.cloudfront.net/** on the phone. Then put it on your home screen. It is free, and
it is not in any app store.

Up to version 0.6.0 the map was at garethyoder.github.io/backpacking-mapper. That address now leads to the new one. If
you have the map from there on your home screen, it goes on working, but gets no more updates. Open it, tap *Save my
things* and then *Open the new address*, and open the file there, under *Offline*.

- **iPhone:** open the link in Safari and tap *Show me how* on the map. Apple does not let a button do it.
  Save your maps in the app that you open from the new icon, not in Safari: the two do not share them.
- **Android:** open the link in Chrome and tap *Add to home screen* on the map. Chrome allows that after
  about half a minute on the page.

What it does there:

- **Save for offline**, on each trail's page, keeps the topo map and hill shading on the phone, and satellite if you
  want it. Pick a stretch first to save only that part. The trails, water, camps and notes are always on the phone.
- **Walk** turns the map with you. It shows how far it is to the next water, camp and your goal, warns you when you
  leave the trail, and can record your hike.
- **Trips** is what *My trips* is on a computer. Hold your finger on the map, or tap a camp, to set a goal. The same way
  you can add your own markers. Walking mode counts down to the goals of the trip that you opened last.
- **Offline** has your maps, hikes (as GPX files), favorite places and markers. *Save my things* puts your trips, favorites,
  markers and hikes in one file, to keep or to open on another device. On a computer it is under *My trips*, so you can
  plan there and take the trip to your phone. *Practice walk* shows how walking mode works without leaving the couch, and
  *Phone check* shows what the phone measures.

Things to know:

- GPS works only while the app is open and the screen is on, so a recording pauses when the phone locks. *Keep the
  screen on* helps, but uses battery. On an iPhone it needs iOS 18.4 or later.
- The Roads layer cannot be saved. The topo map has roads on it.
- With an account (*Settings*, *Sign in or sign up*), your trips, favorites and markers are on all your devices. An account
  is optional. Your position and your recorded hikes always stay on the phone.
- Without an account, everything stays on the phone. If you delete the app, only what you saved in a
  file is left. While you have service, the map servers see which tiles you look at.

## Where the data comes from

| What | Source |
| --- | --- |
| Trail routes | OpenStreetMap (ODbL). In Pennsylvania also DCNR, North Country Trail Association, Rachel Carson Trails Conservancy |
| Side trails and their blazes | OpenStreetMap, National Park Service and Appalachian Trail Conservancy, Pennsylvania DCNR, Mid State Trail Association, North Country Trail Association. Colors that only a club's, park's or forest's page tells are copied by hand into `scripts/blazes.py` |
| Road walks | OpenStreetMap, by way of Overture Maps |
| Heights | USGS 3D Elevation Program |
| Streams, rivers and lakes | USGS NHDPlus High Resolution. Polluted ones: Pennsylvania DEP |
| Other points of interest | OpenStreetMap, National Park Service and Appalachian Trail Conservancy, North Country Trail Association, Rachel Carson Trails Conservancy, Pennsylvania DCNR and Game Commission, USGS |
| Whose land it is | Pennsylvania DCNR and Game Commission, US Forest Service, National Park Service. In the other states, USGS PAD-US |
| State borders | US Census Bureau |
| Trail notes, rules and notices | The trails' and agencies' own pages, copied by hand into `data/guide.js` |
| Popularity | Wikimedia page views (CC0): reads of each trail's English Wikipedia article in 12 months, without robots |
| Preferred direction | Trail clubs, agencies and guidebooks. The trail's page links to the one used |
| Satellite, topo, roads | USGS The National Map |
| 3D terrain, hill shading | Terrain Tiles on AWS |

No route is drawn by hand. A trail through several states has an entry for each state or region. Virginia, Massachusetts and
other states farther away are not mapped. Miles are
measured along the line on this map, so they can differ from guidebooks and trail signs.

### How far to trust the water ratings

Each stream is rated by how much land drains into it at the trail, using USGS stream maps. The limits
between the ratings were set with the daily records of 224 stream gauges in Pennsylvania:

| Rating | Summers with a day of no flow |
| --- | --- |
| River or large stream | 0.2% |
| Reliable stream | 3% |
| Small stream | 17% |
| Trickle | 34%, from only 8 gauges |

They are estimates. Nobody has checked every stream, and in a drought even a reliable one can stop.
Most springs, taps and wells have no rating, because no source says how reliable they are.

### How far to trust the blaze colors

No color is guessed. In Pennsylvania the map shows 713 side trails, and a source tells the blazes of 253 of them. In the
other states it shows 1285, with the colors that OpenStreetMap has. Sources can be
out of date, and trails do get new blazes, so trust the ones on the trees. A few official connectors are missing
or have gaps, because no public map has them: the East Fork Trail and the South Link Trail near the Susquehannock
Trail System, for example.

### The states around Pennsylvania

Their trails are newer on this map, and less is known about them. Nobody has read their notices, phone numbers or best direction
yet, and their pages say where the camping rules have not been checked. The map has no list of polluted streams for these
states, and the water ratings were set with Pennsylvania’s gauges. [DATA.md](DATA.md) lists what is missing.

### Everything else

Points of interest are only as complete as the maps they come from. Rules, closures and phone numbers
change: the page of each trail says when its notes were read. Use the map for planning, and carry a
current official one.

## Test and publish

    npm install
    npm test
    npm run test:phones

The first set checks the math and the data. The second one walks a trail on a simulated iPhone and Android phone,
checks eight screen sizes and the computer version, and needs `npx playwright install chromium webkit` once. A real
phone still has to show that the compass, GPS and battery do what they should. If you add a file to `index.html`, add it
to the list in `sw.js` too, or it will be missing without service.

The map is on Amazon Web Services: its files are in S3, and CloudFront hands them out. After every merge into the main
branch, `.github/workflows/publish.yml` tests the map and publishes it. `server/` describes everything that it needs
there, and [AGENTS.md](AGENTS.md) says how to change it.

## Update the data

[DATA.md](DATA.md) is the guide to this: what to run for each state, the sources, what is missing, and the traps. For
Pennsylvania, run these in order. The first two and the last one need the extra packages.

    pip install geopandas pyarrow pyogrio scipy shapely
    python scripts/fetch_sources.py
    python scripts/build_trails.py
    python scripts/build_profiles.py
    python scripts/build_points.py
    python scripts/build_sides.py
    python scripts/build_towns.py
    python scripts/build_popularity.py
    python scripts/build_states.py

`build_trails.py` holds the trail list and prints how much of each trail was found, and how much of it
follows roads. `build_profiles.py` adds heights and land, and `build_points.py` the points of interest,
which can be refreshed on its own. `build_sides.py` finds the side trails and uses what the others wrote.
`build_states.py` draws the outlines of the other states, from the US Census Bureau. `build_towns.py` lists the towns that a
question can name, from the same source. `build_popularity.py` counts the last 12 full months, so run it again now and then.
Replies that rarely change are kept in `scripts/cache/replies/`; delete that folder to ask again. If the
Overture release in `fetch_sources.py` has expired, set `OVERTURE_RELEASE` to a current one.

`data/guide.js` and `scripts/blazes.py` are written by hand. After checking the trails' pages again, change
the `read` date in the guide. Miles run the way its `way` says, so if you change that, turn the trail's
checkpoints in `build_trails.py` around too and run the scripts after it, up to `build_sides.py`, again.
