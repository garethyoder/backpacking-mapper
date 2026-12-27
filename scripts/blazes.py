"""Names and blaze colors that were looked up by hand, for build_sides.py. Read in December 2026.

A color is written the way the blaze looks: "yellow/red" is a yellow blaze with some red on it. "no" means that the
source says there are no blazes, which is not the same as a trail that no source describes.
"""

# From the hiking pages of the state parks: https://www.pa.gov/agencies/dcnr/recreation/where-to-go/state-parks
PARKS = {
    "Black Moshannon": {"yellow": "Blueberry, Bog, Hay Road, Indian, Lake Loop, Moss-Hanne, Seneca, Shingle Mill, Sleepy Hollow, Tent Hill", "red": "Ski Slope, Star Mill"},
    "Blue Knob": {"orange": "Chappells Field, Crist Ridge, Homestead, Three Springs", "red": "Mountain View", "no": "Pavia Lookout Loop", "blue": "Rock 'N' Ridge", "yellow": "Sawmill"},
    "Caledonia": {"yellow": "Chambersburg Water Line, Charcoal Hearth, Fire Road, Midland, Ramble, Thaddeus Stevens, Whispering Pine", "blue": "Three Valley", "red": "Trolley"},
    "Colonel Denning": {"yellow": "Doubling Gap, Flat Rock, Rattlesnake"},
    "Colton Point": {"yellow": "Rim, Turkey Path"},
    "Cook Forest": {"yellow/red": "Equestrian", "yellow": "Corduroy, Deer Meadow, Deer Park, Hemlock, Liggett, Mohawk, Ridge, River, Seneca, Sensory, Tobecco, Joyce Kilmer, Tom's Run, Indian, Ancient Forest", "red": "Hefren Run"},
    "Cowans Gap": {"yellow": "Cameron, Doe, Horse, Knobsville Road, Lakeside, North Logging Road, One Mile, Plessinger, South Logging Road, Three Mile", "white": "Geyer, Horseshoe"},
    "Denton Hill": {"no": "Black Bear, Cross Cut Alley, Denton Hill Cross-country Ski System, Doe Run, Elm Hollow Spur, Elm Hollow, Ridge, Sidewinder"},
    "Fowlers Hollow": {"red": "Alfarata, Beaston, Fowlers Hollow, Hart Ridge"},
    "French Creek": {"blue/red": "Blue with Red", "blue": "Boone", "yellow/red": "Buzzards", "no": "Hopewell Big Woods", "brown": "Hopewell Lake Loop", "purple": "Kalmia", "green": "Lenape", "white/red": "Mill Creek", "orange/green": "Orange and Green", "red": "Raccoon", "orange": "Six Penny", "white": "Turtle"},
    "Gifford Pinchot": {"red": "Alpine, Equestrian, Gravel, Oak", "yellow/blue": "Beaver Creek, Midland", "yellow": "Fern, Old Farm, Pinchot, Quaker Race, Ridge", "yellow/red/blue": "Lakeside"},
    "Greenwood Furnace": {"red": "Brush Ridge, Dogtown, Tramway", "yellow": "Chestnut Spring, Lorence, Monsell, Moore, Viantown Spur, Viantown", "white": "Lakeview", "no": "Spencer"},
    "Hills Creek": {"yellow": "Lake Side, Tauschers, Yellow Birch"},
    "Hyner Run": {"yellow/red": "Long Fork"},
    "Joseph E. Ibberson": {"red": "Evergreen", "yellow": "Old Sawmill", "green": "Pine", "blue": "Rock, Victoria", "purple": "Turkey Foot", "pink": "Whitetail"},
    "Kettle Creek": {"yellow/red": "Bearfield Road", "red": "Beaverdam Road, Sugar Camp Road", "orange": "Butler", "yellow": "Nature", "blue": "Wallow Loop"},
    "Leonard Harrison": {"yellow": "Overlook, Turkey Path"},
    "Little Pine": {"yellow": "Button Ball, Carsontown, Lake Shore, Panther Run", "yellow/pink": "Spike Buck Hollow"},
    "Lyman Run": {"yellow": "Beehive, Lyman Run, Rock Run, Spur Line, Wildcat"},
    "McConnells Mill": {"blue": "Alpha Pass, Slippery Rock Gorge", "yellow": "Breakneck Falls, Hells Hollow", "yellow/blue": "Kildoo"},
    "Moraine": {"no": "Butterfly, Multi-use", "yellow": "Five Points, Hilltop", "blue": "Glacier Ridge, Pleasant Valley, Sunken Garden", "red": "Horseback Riding", "yellow/white": "Wyggeston"},
    "Oil Creek": {"no": "Blood Farm Interpretive, Petroleum Centre Walking Tour", "red": "Geology", "green": "Forestry", "white": "Oil History", "blue": "Wetland"},
    "Ole Bull": {"blue/yellow": "Beaver Haven, Hemlock Swamp", "orange/red": "Castle Vista", "red": "Daugherty Loop"},
    "Parker Dam": {"blue": "Beaver Dam, CCC, Skunk", "orange": "Log Slide, Spurline", "yellow": "Souders, Stumpfield, Trail of New Giants"},
    "Pine Grove Furnace": {"yellow": "Buck Ridge, Campground, Creek, Koppenhaver, Swamp", "no": "Hiker Biker, Mountain Creek", "blue": "Pole Steeple"},
    "Poe Paddy": {"yellow": "John Snyder"},
    "Poe Valley": {"yellow": "Deep Low Place, Hunters Path, Little Poe, Loggers Path, Nature", "red": "Tower"},
    "Raccoon Creek": {"yellow": "Appaloosa, Appaloosa Spur, Buckskin, Palomino, Pinto Loop, Art Witt", "orange": "Beach, Heron, Old Field", "white": "Camp, Cross-country Ski, Forest, Mineral Springs Loop, Audubon", "blue": "Heritage, Lake, Jennings, Old Wagon Road", "no": "Nichol Road", "red": "Upland, Valley, Max Henrici", "green": "Wetlands, Esther Allen, Meadow", "purple": "Beaver", "pink": "Hickory"},
    "Ravensburg": {"red": "Raven", "yellow": "Thousand Steps"},
    "Raymond B. Winter": {"orange": "Bake Oven, Brush Hollow", "red": "Boiling Spring, Lakeside", "blue": "Laurel", "yellow": "Old Boundary, Rapid Run, Rocky Corner, West Boundary", "yellow/red": "Overlook"},
    "Susquehanna Cliffs": {"yellow": "Overlook"},
    "Susquehannock": {"yellow": "Chimney, Five Points, Holly, Landis, Overlook, Pine Tree, Pipeline, Rhododendron, Spring"},
    "Swatara": {"no": "Bear Hole, Mifflin, Moonshine, Portage, Round About Loop, Sand Siding, State Park Lane, Trout Run", "red": "PEC, PEC Connector"},
    "White Clay Creek": {"no": "Arc Corner Connector, Charles Bailey, Edwin Leid, PennDel, Tri-state Marker, Wendel Cassel"},
    "Worlds End": {"orange": "Butternut", "blue": "Canyon Vista", "green": "Double Run", "yellow": "Worlds End"},
}

# Trails that go by another name in the map data, or whose parts have names of their own.
ALIASES = {
    "Quehanna Trail West Cross Connector": "West Cross Connector",
    "Quehanna Trail East Cross Connector": "East Cross Connector",
    "Quehanna East Cross Connector Trail": "East Cross Connector",
    "Jack Paulhamus Trail (GARBY)": "Jack Paulhamus and Garby Trail",
    "Little McCloskey Trail": "Jack Paulhamus and Garby Trail",
    "High Water Route (MST)": "High Water Route",
    "Smiths Knob Trail": "Smith's Knob Trail",
    "Charles Baily Trail": "Charles Bailey Trail",
    "Dutchman Faills Trail": "Dutchman Falls Trail",
    "Horsehoe Trail": "Horseshoe Trail",
    "X-C Ski Trail [White]": "Cross-Country Ski Trail [White]",
    "AFT Connector - Beaver Mills": "Beaver Mills Connector",
    "Red Trail [Rachel Carson Connector Trail]": "Rachel Carson Connector Trail [Red]",
}

# Official side trails and connectors that need more than their name: the trails they belong to, their blazes where the
# trail club or the state forest gives them (or, if marked so, hikers who have been there), a note, and lines for short parts that have no name on the map.
# Quehanna, Chuck Keiper, Black Forest and Susquehannock: https://www.kta-hike.org and the state forests' hiking pages.
KNOWN = {
    "West Cross Connector": {"trails": ["quehanna"], "blaze": "blue", "note": "An official connector across the loop. At its south end, Wallace Mine Road leads to the main trail. The public map data does not show how its north end reaches it.",
                             "lines": [[[-78.4217, 41.18716], [-78.42276, 41.18743], [-78.42446, 41.18754], [-78.42533, 41.18737], [-78.42775, 41.18658], [-78.43174, 41.18612], [-78.43253, 41.1857], [-78.43364, 41.18419], [-78.43424, 41.18391]]]},
    "East Cross Connector": {"trails": ["quehanna"], "blaze": "blue", "note": "An official connector across the loop. Between its marked parts it is drawn along Losey Road and Lost Run Road.",
                             "lines": [[[-78.27446, 41.28349], [-78.27254, 41.28551], [-78.27234, 41.28594], [-78.27204, 41.28904]],
                                       [[-78.24196, 41.22132], [-78.24442, 41.21938], [-78.24514, 41.21812], [-78.24509, 41.21763], [-78.24337, 41.21573], [-78.24369, 41.21529], [-78.24543, 41.21479]],
                                       [[-78.25198, 41.20784], [-78.2505, 41.20643]]]},
    "Old Sinnemahoning Trail": {"trails": ["quehanna"], "note": "Goes to Wyside. From there it is less than 2 miles by road to the west end of the Donut Hole Trail."},
    "East Branch Trail": {"trails": ["chuck-keiper"], "blaze": "orange", "by": "forest", "note": "The official connector across the loop. With it, the west half is a loop of 31.2 miles and the east half one of 22.7 miles. It shares a part with the Little Beaver Loop, which has yellow blazes."},
    "Jack Paulhamus and Garby Trail": {"trails": ["chuck-keiper", "donut-hole"], "note": "The official connector between the Chuck Keiper Trail and the Donut Hole Trail, about 8 miles long. The public map data does not show how its ends reach them."},
    "West Branch Trail": {"trails": ["susquehannock"], "blaze": "red/yellow", "by": "hikers", "note": "An official connector across the loop, about 6 miles long. The public map data has only this end of it."},
    "North Link Trail": {"trails": ["black-forest", "susquehannock"], "note": "Part of the official connector between the Black Forest Trail and the Susquehannock Trail System. The public map data has only this part."},
    "T Squared Trail": {"trails": ["black-forest"], "note": "The official connector toward the Donut Hole Trail."},
}
# The same name is also used elsewhere. These are the places meant, as [longitude, latitude] within 15 km.
PLACES = {"East Branch Trail": [-77.77, 41.23], "West Branch Trail": [-77.88, 41.71], "Old Sinnemahoning Trail": [-78.1, 41.27]}

# The blazes that a trail system uses for its own side trails, for those that no other source describes,
SYSTEMS = {"tracy-ridge": "gray", "laurel-highlands": "blue"}
# and for the paths to its shelters.
SHELTERS = {"laurel-highlands": "blue", "baker": "red"}

# Lines that belong to a trail and have no name on any map: the trail, a place on the line, a name and a note.
MOVED = "OpenStreetMap has this as part of the trail as well. It may be an older route, so follow the blazes."
UNNAMED = [
    ("thunder-swamp", [-75.03, 41.22], "Spur to Stillwater Natural Area", "An official side trail, 13.4 miles there and back."),
    ("mason-dixon", [-76.60, 40.04], "Another route of the trail", MOVED),
    ("mid-state", [-78.37, 40.01], "Another route of the trail", MOVED),
]

# The state's map calls all of these "Connector Trail". Their own names are from an older state map (PASDA).
CONNECTORS = [
    ("Miller Farm Falls Connector", -79.65399, 41.57815), ("Pioneer Connector", -79.67908, 41.51475),
    ("Miller Farm Road Connector", -79.65561, 41.56506), ("Petroleum Centre Connector", -79.68321, 41.51777),
    ("Pioneer Bridge Connector", -79.66533, 41.53141), ("Boughton Connector", -79.64491, 41.5978),
]
