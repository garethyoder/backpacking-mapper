"""The trails of the states around Pennsylvania. Used by build_neighbor.py. DATA.md says how to add or change one.

Each trail has:
    name    as its club or agency calls it, with the state if the same trail is on the map more than once
    where   the area it is in
    link    the page of the club or agency that looks after it, or None
    rel     OpenStreetMap route relations that make up its line, or
    ways    names of paths inside a box (south, west, north, east), for a trail that has no relation
    loop    True: the main route is the outside of the loop, and the other lines are side trails. Otherwise it runs from end to end
    states  whose parts are mapped, if that is more than the state of the file
    blaze   only if the relation does not tell it, or if its symbol has letters or a background in another color than the blaze.
            "" if no source does
    go      which of the two ends comes first: "south", "north", "east" or "west". It says nothing about what most people do
    note    a line for the list, if there is something to know
"""
NYNJTC, FLTC = "https://www.nynjtc.org/", "https://fingerlakestrail.org/"
FOREST = "https://www.fs.usda.gov/"
SODS = r"^(red creek|blackbird knob|breathed mountain|big stonecoal|little stonecoal|rocky point|fisher spring run|rohrbaugh|dunkenbarger|bear rocks|raven ridge|dobbin grade|rocky ridge|wildlife|upper red creek|beaver dam|harman|beaver view|cabin mountain) trail"
OTTER = r"^(otter creek|shavers mountain|green mountain|mylius|possession camp|moore run|turkey run|mcgowan mountain|yellow creek|big spring gap|middle point|hedrick camp|baker sods) trail"
SENECA = r"^(seneca creek|huckleberry|allegheny mountain|horton|lumberjack|high meadows|judy springs|swallow rock|bear hunter|tom lick|north prong|big run|elza|leading ridge|spring ridge) trail"
CRANBERRY = r"^(north-south|north fork|middle fork|forks of cranberry|little fork|laurelly branch|rough run|cow pasture|birchlog|big beechy|district line|county line|big rough|kennison mountain|frosty gap|pocahontas|tumbling rock|fork mountain|lick branch) trail"

TRAILS = {
    "MD": {
        "appalachian-md": dict(name="Appalachian Trail (Maryland)", where="South Mountain, from the Pennsylvania line to the Potomac River", link="https://appalachiantrail.org/experience/hike-the-trail/explore-by-state/maryland/", rel=[18330829], go="south"),
        "catoctin": dict(name="Catoctin Trail", where="Catoctin Mountain, Frederick County", link="https://www.nps.gov/cato/planyourvisit/catoctin-national-recreation-trail.htm", rel=[6249386], go="south"),
        "co-canal": dict(name="C&O Canal Towpath", where="Along the Potomac River, from Washington to Cumberland", link="https://www.nps.gov/choh/", ways=(r"chesapeake (and|&) ohio canal|c ?& ?o canal", (38.88, -78.82, 39.72, -77.03)), go="east", blaze=""),
        "green-ridge": dict(name="Green Ridge Trail", where="Green Ridge State Forest, Allegany County", link="http://www.greateasterntrail.net", rel=[11490616], go="south", blaze="", note="Meets the Mid State Trail at the Pennsylvania line"),
        "big-savage": dict(name="Big Savage Mountain Trail", where="Savage River State Forest, Garrett County", link="https://dnr.maryland.gov/forests/Pages/publiclands/savage_bigsavage.aspx", rel=[14870713], go="south", blaze=""),
        "meadow-mountain": dict(name="Meadow Mountain Trail", where="Savage River State Forest, Garrett County", link="https://dnr.maryland.gov/forests/Pages/publiclands/savage_meadowmountain.aspx", rel=[14870804], go="south", blaze=""),
        "tuscarora-south": dict(name="Tuscarora Trail (Maryland and West Virginia)", where="From the Pennsylvania line toward Virginia", link="https://www.patc.net/", rel=[10449263], go="north", states=["MD", "WV"], note="The parts in Virginia are not mapped", blaze="blue"),
        "mason-dixon-south": dict(name="Mason-Dixon Trail (Maryland and Delaware)", where="Along the Susquehanna and across northern Delaware", link="http://www.masondixontrail.org/", rel=[1820324], go="west", states=["MD", "DE"], note="The Pennsylvania parts are a trail of their own on this map"),
    },
    "WV": {
        "north-fork-mountain": dict(name="North Fork Mountain Trail", where="Monongahela National Forest, Grant and Pendleton Counties", link=FOREST + "mnf", ways=(r"^north fork mountain trail", (38.68, -79.47, 38.99, -79.17)), go="south", blaze=""),
        "dolly-sods": dict(name="Dolly Sods Wilderness", where="Monongahela National Forest, Tucker, Grant and Randolph Counties", link=FOREST + "mnf", ways=(SODS, (38.93, -79.46, 39.09, -79.28)), loop=True, blaze=""),
        "otter-creek": dict(name="Otter Creek Wilderness", where="Monongahela National Forest, Tucker and Randolph Counties", link=FOREST + "mnf", ways=(OTTER, (38.90, -79.75, 39.07, -79.58)), loop=True, blaze=""),
        "seneca-creek": dict(name="Seneca Creek Backcountry", where="Monongahela National Forest, near Spruce Knob", link=FOREST + "mnf", ways=(SENECA, (38.62, -79.62, 38.80, -79.44)), loop=True, blaze=""),
        "cranberry": dict(name="Cranberry Wilderness", where="Monongahela National Forest, Pocahontas and Webster Counties", link=FOREST + "mnf", ways=(CRANBERRY, (38.17, -80.52, 38.36, -80.20)), loop=True, blaze=""),
    },
    "OH": {
        "shawnee-backpack": dict(name="Shawnee Backpack Trail", where="Shawnee State Forest, Scioto and Adams Counties", link="https://dam.assets.ohio.gov/image/upload/ohiodnr.gov/documents/forestry/maps/State_Forest_Guide_Update_10082024.pdf", rel=[9690607], loop=True),
        "burr-oak": dict(name="Burr Oak Lakeview Trail", where="Burr Oak State Park, Athens and Morgan Counties", link=None, rel=[17557030], loop=True),
        "wildcat-hollow": dict(name="Wildcat Hollow Trail", where="Wayne National Forest, Perry and Morgan Counties", link=FOREST + "wayne", rel=[17557029], loop=True, blaze=""),
        "zaleski": dict(name="Zaleski Backpack Trail", where="Zaleski State Forest, Vinton and Athens Counties", link="https://dam.assets.ohio.gov/image/upload/ohiodnr.gov/documents/forestry/maps/zaleski_backpack.pdf", rel=[12876085, 12876137, 12876119], loop=True, blaze=""),
        "logan-trail": dict(name="Logan Trail", where="Tar Hollow State Park and Forest", link="https://dam.assets.ohio.gov/image/upload/ohiodnr.gov/documents/forestry/maps/State_Forest_Guide_Update_10082024.pdf", rel=[19442214, 19442276], loop=True),
        "vesuvius": dict(name="Vesuvius Backpack Trail", where="Wayne National Forest, Lawrence County", link=FOREST + "wayne", rel=[9433514], loop=True, blaze="yellow"),
        "archers-fork": dict(name="Archers Fork Trail", where="Wayne National Forest, Washington County", link=FOREST + "wayne", ways=(r"^archer.?s fork", (39.42, -81.30, 39.62, -81.05)), loop=True, blaze=""),
        "east-fork": dict(name="Steve Newman Worldwalker Perimeter Trail", where="East Fork State Park, Clermont County", link=None, rel=[17484306], loop=True, blaze="green"),
        "buckeye-hocking": dict(name="Buckeye Trail (Old Man’s Cave section)", where="Hocking Hills, southeast Ohio", link="https://www.buckeyetrail.org/sections/old-mans-cave", rel=[2104521], go="south", note="One section of a trail around the whole state"),
        "buckeye-straitsville": dict(name="Buckeye Trail (New Straitsville section)", where="Southeast Ohio", link="https://www.buckeyetrail.org/sections/new-straitsville", rel=[7357823], go="west", note="One section of a trail around the whole state"),
    },
    "NJ": {
        "appalachian-nj": dict(name="Appalachian Trail (New Jersey)", where="Delaware Water Gap to the New York line", link="https://appalachiantrail.org/experience/hike-the-trail/explore-by-state/new-jersey/", rel=[2007688, 18326382], go="south"),
        "batona": dict(name="Batona Trail", where="The Pine Barrens, southern New Jersey", link=None, rel=[4129027], go="south"),
        "highlands-nj": dict(name="Highlands Trail (New Jersey)", where="From the Delaware River to the New York line", link=NYNJTC, rel=[6335422], go="west"),
    },
    "NY": {
        "appalachian-ny": dict(name="Appalachian Trail (New York)", where="From the New Jersey line to the Connecticut line", link="https://appalachiantrail.org/experience/hike-the-trail/explore-by-state/new-york/", rel=[2007688], go="south"),
        "northville-placid": dict(name="Northville-Placid Trail", where="The Adirondacks, from Northville to Lake Placid", link="https://www.nptrail.org/", rel=[4286650], go="south", blaze="blue"),
        "cranberry-lake": dict(name="Cranberry Lake 50", where="The Adirondacks, around Cranberry Lake", link="https://cranberrylake50.org/", rel=[7580730], loop=True, blaze=""),
        "finger-lakes-allegany": dict(name="Finger Lakes Trail (Allegany region)", where="From the Pennsylvania line in Allegany State Park eastward", link=FLTC, rel=[12725656], go="west", note="Shared with the North Country Trail", blaze="white"),
        "finger-lakes-west": dict(name="Finger Lakes Trail (western region)", where="Southwestern New York, to Watkins Glen", link=FLTC, rel=[12725657], go="west", blaze="white"),
        "finger-lakes-east": dict(name="Finger Lakes Trail (eastern region)", where="Watkins Glen toward Cortland and Chenango Counties", link=FLTC, rel=[12725658], go="west"),
        "finger-lakes-catskills": dict(name="Finger Lakes Trail (Catskill region)", where="From central New York into the Catskills", link=FLTC, rel=[12725661], go="west"),
        "crystal-hills": dict(name="Crystal Hills Trail", where="Steuben County, from the Pennsylvania line to the Finger Lakes Trail", link=FLTC, rel=[11366018], go="south", note="Meets the Mid State Trail at the Pennsylvania line"),
        "bristol-hills": dict(name="Bristol Hills Trail", where="From the Finger Lakes Trail toward Canandaigua Lake", link=FLTC, rel=[3630775], go="south"),
        "letchworth": dict(name="Letchworth Trail", where="East side of the Genesee River, Letchworth State Park", link=FLTC, rel=[12728272], go="south"),
        "onondaga": dict(name="Onondaga Trail", where="From the Finger Lakes Trail northward, central New York", link=FLTC, rel=[5143274], go="south", blaze=""),
        "link": dict(name="Link Trail", where="Madison County, central New York", link="https://northcountrytrail.org/", rel=[4856726], go="south", blaze=""),
        "long-path": dict(name="Long Path", where="From the New Jersey line through the Catskills toward the Adirondacks", link="https://www.nynjtc.org/long-path/", rel=[919642], go="south", blaze="teal"),
        "devils-path": dict(name="Devil’s Path", where="The Catskills, Greene and Ulster Counties", link="https://dec.ny.gov/", rel=[5461814], go="east"),
        "escarpment": dict(name="Escarpment Trail", where="The Catskills, Greene County", link="https://dec.ny.gov/", rel=[3971080], go="south"),
        "shawangunk-ridge": dict(name="Shawangunk Ridge Trail", where="From High Point in New Jersey to the Shawangunks", link=NYNJTC, rel=[3934864], go="south", states=["NY", "NJ"], blaze="blue"),
        "highlands-ny": dict(name="Highlands Trail (New York)", where="From the New Jersey line to the Hudson River", link=NYNJTC, rel=[6335422], go="west"),
        "ramapo-dunderberg": dict(name="Ramapo-Dunderberg Trail", where="Harriman and Bear Mountain State Parks", link=NYNJTC, rel=[5485397], go="west"),
        "suffern-bear-mountain": dict(name="Suffern-Bear Mountain Trail", where="Harriman and Bear Mountain State Parks", link=NYNJTC, rel=[4266621], go="south"),
        "taconic-crest": dict(name="Taconic Crest Trail", where="Along the New York and Massachusetts line", link="https://www.taconichikingclub.org/", rel=[7041837], go="south", blaze="", note="Only the parts in New York are mapped"),
        "south-taconic": dict(name="South Taconic Trail", where="Taconic State Park, Columbia and Dutchess Counties", link=NYNJTC, rel=[11160927], go="south"),
        "westside-overland": dict(name="Westside Overland Trail", where="Chautauqua County", link="https://tourchautauqua.com/directory/fred-j-cusimano-westside-overland-trail", rel=[18618250], go="south", blaze=""),
        "paumanok": dict(name="Paumanok Path", where="Eastern Long Island, to Montauk Point", link=None, rel=[12900097], go="west", blaze=""),
    },
}

# What agencies and clubs say about camping, read on December 28, 2026. A trail that is not here says on its page that nobody has
# checked. Add one only with a page that says so. `allow` works as in data/guide.js.
ATC = ("Appalachian Trail camping rules", "https://appalachiantrail.org/experience/hike-the-trail/essential-skills/camping-shelters/camping-regulations/")
DEC = ("New York’s rules for state land", "https://dec.ny.gov/things-to-do/camping/state-land-rules")
STATE_LAND = ("On New York’s state forests and forest preserve you may camp at least 150 feet from any road, trail, spring, stream or pond, or at a marked site. "
              "Groups of 10 or more, or more than three nights in one place, need a permit. Some areas have stricter rules. ")
PRIVATE = ("On private land there is no camping or fire unless a sign or the owner allows it. ", ("The trail’s rules on private land", "https://fingerlakestrail.org/plan-hikes-finger-lakes-trail/hiking-the-finger-lakes-trail/private-property/"))
CATSKILLS = "In the Catskills there is no camping above 3,500 feet, except from December 21 to March 21."
SAVAGE = dict(camp="Backpack camping is allowed throughout Savage River State Forest, with a permit. It is at the kiosk of the forest’s headquarters. Register before your trip.", allow={"Savage River State Forest": "yes"},
              links=[("Camping in Savage River State Forest", "https://dnr.maryland.gov/forests/Pages/publiclands/SavageRiver/recreation-trails.aspx")])
OHIO = dict(camp="Camp only at the walk-in camps along the trail. A free permit is required: you fill it in yourself at the trailhead.", allow={"*": "limited"},
            links=[("Ohio’s state forest guide", "https://dam.assets.ohio.gov/image/upload/ohiodnr.gov/documents/forestry/maps/State_Forest_Guide_Update_10082024.pdf")])
CAMPING = {
    "big-savage": SAVAGE, "meadow-mountain": SAVAGE,
    "shawnee-backpack": OHIO, "zaleski": OHIO, "logan-trail": OHIO,
    "appalachian-md": dict(camp="Camp only at shelters and designated campsites. No camping in Pen Mar Park, Washington Monument State Park or Gathland State Park, or on the C&O Canal path.", allow={"*": "limited"}, links=[ATC]),
    "appalachian-nj": dict(camp="Camp only at places that a sign marks for it.", allow={"*": "limited"}, links=[ATC]),
    "appalachian-ny": dict(camp="Camp only at shelters and designated sites. No camping at Nuclear Lake.", allow={"*": "limited"}, links=[ATC]),
    "co-canal": dict(camp="Camp only at the hiker-biker campsites and other designated sites. The hiker-biker sites are free, cannot be reserved, and are for one night each.", allow={"*": "limited"}, links=[("Camping on the C&O Canal", "https://www.nps.gov/choh/planyourvisit/primitive-campsites.htm")]),
    "northville-placid": dict(camp=STATE_LAND + "In the Adirondacks there is no camping above 4,000 feet.", links=[DEC]),
    "cranberry-lake": dict(camp=STATE_LAND + "In the Adirondacks there is no camping above 4,000 feet.", links=[DEC]),
    "devils-path": dict(camp=STATE_LAND + CATSKILLS, links=[DEC]),
    "escarpment": dict(camp=STATE_LAND + CATSKILLS, links=[DEC]),
    "long-path": dict(camp=STATE_LAND + CATSKILLS + " Parks and private land have rules of their own, and nobody has checked those for this map yet.", links=[DEC]),
    "finger-lakes-catskills": dict(camp=STATE_LAND + PRIVATE[0] + CATSKILLS, allow={"private": "no"}, links=[DEC, PRIVATE[1]]),
} | {tid: dict(camp=STATE_LAND + PRIVATE[0], allow={"private": "no"}, links=[DEC, PRIVATE[1]])
     for tid in ("finger-lakes-allegany", "finger-lakes-west", "finger-lakes-east", "crystal-hills", "bristol-hills", "letchworth", "onondaga")}
