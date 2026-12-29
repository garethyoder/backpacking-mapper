# Product requirements

What Backpacking Mapper has to do, for whom, and how far along each part is. This is a living document: every new
or changed requirement goes in here as it comes up. [README.md](README.md) explains how to use the map, and
[AGENTS.md](AGENTS.md) how to work on it.

Last updated: 2026-12-29

## The problem

What a backpacker wants to know before a trip is spread over many club and agency pages and maps: where there is water
and whether it can be trusted, where to sleep and park, how much climbing there is, and which line is the main trail.

The trail map worked on a computer and needed a connection. On the trail it has to be in a pocket, know where
someone is, and work without service. Listing an app in a store costs more than this project can spend.

## Who it is for

People who plan and walk backpacking trips in Pennsylvania and the states around it. They plan at home on a computer, and carry an iPhone or
an Android phone on the trail.

## Goals

1. At home, a click on a trail answers what a backpacker wants to know about it.
2. It is always clear which line is the main trail, and what the others are.
3. Anyone who finds a mistake can easily report it.
4. On the trail, one look answers: which way, how far to water, how far to a place to camp, how far to today's goal.
5. All of that works without service, once a trail is saved.
6. It costs nothing to install and nothing to publish.
7. Getting it from the computer to the phone takes a scan and a few taps.
8. People can keep their favorites and trips in an account, share them, and tell others what they found on the trail.

## Not part of it

- A paid listing in an app store (P2).
- Trails outside Pennsylvania and the six states around it.
- Replacing an official map. The water ratings are estimates, and rules and closures change.

## Requirements

| Status | Meaning |
| --- | --- |
| Planned | Asked for, not built yet |
| Built | Works, and passed the tests on this computer |
| Check on a phone | Built, but only a real phone can show that it works |
| Dropped | No longer wanted. It stays listed, with the reason |

### The map and the trail pages

The wording follows the original requests. M1 is the first version of the map, from before those requests.

| ID | Requirement | Status | Asked |
| --- | --- | --- | --- |
| M1 | An interactive map of 29 Pennsylvania backpacking trails, flat and in 3D, with satellite, topo and hill shading layers | Built | First version, 2026-12-25 |
| M2 | Roads can be switched on and off | Built | 2026-12-25 |
| M3 | A click on a trail shows an elevation chart and all the other details that a backpacker would like to know | Built | 2026-12-25 |
| M4 | All of that can be worked out for a chosen stretch of the trail | Built | Not asked for, added while building |
| M5 | Points of interest, such as parking, water and shelters, have layers of their own | Built | 2026-12-25 |
| M6 | Mile markers are a layer, with half miles up close | Built | 2026-12-25 |
| M7 | The preferred direction of each trail is shown, and the user can reverse it | Built | 2026-12-25 |
| M8 | Every trail has a 3D flyover. The first one was a sample, for the Old Loggers Path | Built | 2026-12-25, all trails 2026-12-27 |
| M9 | There is a dark mode | Built | 2026-12-27 |
| M10 | It is easy for users to report an issue or a correction | Built | 2026-12-27 |
| M11 | Vistas are among the points of interest | Built | 2026-12-25 |
| M12 | The map has more water and other points of interest than the first set | Built | 2026-12-25 |
| M13 | Water shows how reliable it is, from a trickle that might dry up to a reliable stream or river | Built | 2026-12-25 |
| M14 | Road walks are marked, because that is what people commonly do where a trail has a gap | Built | 2026-12-25 |
| M15 | The elevation chart has a close button, to the right of *Hide* | Built | 2026-12-27 |
| M16 | The map has the dotted outlines of all the states | Built | 2026-12-27 |
| M17 | The flyover calls out the main highlights that a hiker should be aware of, such as popular points of interest, steep climbs and long water carries, without being overwhelming | Built | 2026-12-28 |
| M18 | During the flyover the height is 2.5 by default, the settings menu is there to turn on topo, roads and so on, and the elevation chart is visible but can be hidden | Built | 2026-12-28 |
| M19 | The search understands questions in everyday words, such as "find me a trail that is a loop and is less than 30 miles" | Built | 2026-12-28 |
| M20 | The search box shows examples of what to ask, one after another | Built | 2026-12-28 |
| M21 | The list starts with the most popular trail, and shows how popular each one is, with stars out of five, until it has a rating from hikers (A11) | Built | 2026-12-28 |
| M22 | 3D view has a height of 2.5 by default | Built | 2026-12-28 |
| M23 | The options under the search are together in *Filters*, which opens and closes | Built | 2026-12-28 |

### Trails on the map

| ID | Requirement | Status | Asked |
| --- | --- | --- | --- |
| T1 | Side trails, connectors and alternates are on the map, in the color of the blazes that they really have, or else in a lighter shade | Built | 2026-12-27 |
| T2 | The main trail is pronounced, so that it is clear which line is the main trail | Built | 2026-12-27 |
| T3 | The backpacking trails of the states around Pennsylvania are on the map too, with their side trails and connectors | Built | 2026-12-28 |
| T4 | Trails that branch off a side trail or connector are on the map as well, so that people can put together shorter routes | Built | 2026-12-28 |

### Phone app

| ID | Requirement | Status | Asked |
| --- | --- | --- | --- |
| P1 | The map works on a phone, much like onX Backcountry or AllTrails | Check on a phone | 2026-12-27 |
| P2 | No paid app store listing | Built | 2026-12-27 |
| P3 | It works on both iPhone and Android | Check on a phone | 2026-12-27 |
| P4 | It is hosted on AWS S3, at the address that AWS gives it for free | Built | 2026-12-27 |
| P5 | It is tested on several kinds of devices | Built, real phones still open | 2026-12-27 |
| P6 | The old address leads to the new one, and people can take along what they saved there | Check on a phone | 2026-12-27 |

### Walking mode

| ID | Requirement | Status | Asked |
| --- | --- | --- | --- |
| W1 | The map turns with the direction the phone points | Check on a phone | 2026-12-27 |
| W2 | It shows how far it is to the next few water sources, and between them | Built | 2026-12-27 |
| W3 | It shows the next places to camp | Built | 2026-12-27 |
| W4 | It warns when someone leaves the trail | Check on a phone | 2026-12-27 |
| W5 | It can record a hike | Check on a phone | 2026-12-27 |

### Planning

| ID | Requirement | Status | Asked |
| --- | --- | --- | --- |
| G1 | A goal for the day can be marked on the map, such as a special place to camp | Built | 2026-12-27 |
| G2 | Trips of several days have a goal for each day | Built | 2026-12-27 |
| G3 | People can add their own markers | Built | 2026-12-27 |
| G4 | People can keep several trips, each with its own name, first day, goals and note | Built | 2026-12-27 |
| G5 | People can mark trails and places as favorites, with a heart | Built | 2026-12-27 |

### Offline

| ID | Requirement | Status | Asked |
| --- | --- | --- | --- |
| O1 | Maps can be saved for places without service | Check on a phone | 2026-12-27 |

### Accounts and sharing

| ID | Requirement | Status | Asked |
| --- | --- | --- | --- |
| A1 | People can create an account, with an email address and a password | Built | 2026-12-27 |
| A2 | The account keeps their favorites, trips and plans | Built | 2026-12-27 |
| A3 | Trips can be shared with other users and on social media, by a link that opens without an account | Planned | 2026-12-27 |
| A4 | People can leave comments and pictures at points of interest. Comments show at once, and pictures after the owner has approved them | Planned | 2026-12-27 |
| A5 | Trips can be marked as completed | Built | 2026-12-27 |
| A9 | After completing a trip, people can rate the trail with 1 to 5 stars | Built | 2026-12-28 |
| A10 | After rating a trail, people can leave comments about it | Built | 2026-12-28 |
| A11 | Other people can see the ratings and comments. A trail shows its rating once 5 or more people have rated it, as a number with one decimal place instead of stars. Until then it shows its popularity (M21) | Built | 2026-12-28 |
| A6 | It is serverless as far as possible, on AWS, so that there is no recurring cost | Planned | 2026-12-27 |
| A7 | The pages to sign in and sign up show the logo and the name of the map | Built | 2026-12-28 |
| A8 | The emails with a code say that they are from this map | Planned | 2026-12-28 |

### Settings

| ID | Requirement | Status | Asked |
| --- | --- | --- | --- |
| S1 | The settings are together in one menu in the upper right, on phones and on computers | Built | 2026-12-27 |
| S2 | On a computer, the menu has "Send to phone", with a QR code that opens the address of the map | Check on a phone | 2026-12-27 |
| S3 | On a computer, the button that shows or hides the list of trails is in the upper right of the list while it is open, and in the upper left of the screen when it is closed | Built | 2026-12-27 |
| S4 | The list opens and closes with a quick animation | Built | 2026-12-27 |
| S5 | The buttons on the map look alike | Built | 2026-12-27 |
| S6 | The sources, terms and privacy lines under the list are in small print | Built | 2026-12-27 |
| S7 | On a phone, the menu has "Share" in the place of "Send to phone" | Check on a phone | 2026-12-27 |
| S8 | On a phone, the list of trails, *Walk*, *Trips* and *Offline* close with a swipe down | Check on a phone | 2026-12-27 |
| S9 | On a phone, the tab with offline maps, hikes and markers is called "Offline" | Built | 2026-12-28 |
| S10 | People can request a feature from the settings menu, and the request goes to GitHub | Built | 2026-12-28 |

### Home screen shortcut

| ID | Requirement | Status | Asked |
| --- | --- | --- | --- |
| H1 | The map can be opened from an icon on the phone | Check on a phone | 2026-12-27 |
| H2 | On Android, a button on the page adds the icon | Check on a phone | 2026-12-27 |
| H3 | On an iPhone, the page shows the steps, because Apple does not let a button do it | Check on a phone | 2026-12-27 |

### The project

| ID | Requirement | Status | Asked |
| --- | --- | --- | --- |
| D1 | All requirements are in one product requirements document, which is updated with every new one | Built | 2026-12-27 |
| D2 | The README and AGENTS.md describe the project as it is now | Built | 2026-12-27 |
| D3 | Terms and conditions and a privacy policy come after "Carry a current official map" under the list of trails | Built | 2026-12-27 |
| D4 | The version is to the right of the privacy policy, as major.minor.patch | Built | 2026-12-27 |
| D5 | Every update is in the changelog, and its version matches the one on the map | Built | 2026-12-27 |
| D6 | AWS SAM sets up everything in AWS | Built | 2026-12-27 |
| D7 | There are two environments in AWS, `test` and `prod` | Built | 2026-12-27 |
| D8 | The owner gets a warning if `test` costs more than 10 cents | Built | 2026-12-28 |
| D9 | Notes in a file say where the trail data comes from and how to refresh it | Built | 2026-12-28 |

## Done when

### On a computer

Open `index.html` and go through this before a change counts as done:

| For | Do this | It passes when |
| --- | --- | --- |
| M1 | Press *3D view* | All 29 trails are on the map, and it has hills |
| S1 | Press *Settings* | The menu opens beside the map and stays open while the map is used |
| S3 | Press *Hide*, then *Trail list* | The list goes and comes back, and the button moves from its corner to the map's |
| M2 | Switch *Roads* on and off | Roads come and go, under the trails |
| M3, M4 | Click a trail, then drag across its chart | Its page and chart open, and then cover only that stretch |
| M5, M11, M12 | Zoom in on a trail and use the switches under *Points of interest* | Each kind comes and goes, vistas too |
| M13 | Click some water points | Each says how reliable it is, or that nobody has rated it |
| M6 | Zoom in on a trail | Markers stand every 10 miles, then 5, 1 and a half |
| M14 | Pick the Conestoga Trail | Its road walks have dashes, a row in the chart, and a list with the names of the roads |
| M7 | Press *Reverse* | The miles count from the other end |
| M8 | Fly over a short trail and a long one | The camera follows the trail to its end |
| M17 | Fly over the Loyalsock Trail | Climbs, water carries and sights show when the flight gets there, one or two at a time |
| M18 | During that flight, switch on *Topo map* in the settings, and hide the chart and show it again | The flight goes on over the topo map, and the chart goes and comes back |
| M19 | Type "find me a trail that is a loop and is less than 30 miles" in the search box, then clear it | The list and the map have six loops, each with its miles, and then all the trails again |
| M20 | Look at the empty search box for ten seconds | The example in it changes, and stops when you click into the box |
| M21 | Look at the list of trails, then type "longest" in the search box | The Appalachian Trail is first, and then the longest trail is first |
| M22 | Press *3D view* | The height says 2.5 |
| M23 | Open *Filters*, tick *Favorites only* and close it again | It says that one is on |
| M9 | Switch on *Dark mode* and open the map again | It is still dark |
| M10 | Report a problem from a trail and from a place, up to the page on GitHub | Trail, mile and position are filled in |
| S10 | Press *Settings*, then *Request a feature*, fill it in and go on to the page on GitHub | The title starts with "Feature request", and the idea is filled in |
| G1, G4 | Pick a trail, press *Plan a trip*, right-click the map and choose *Set as goal* twice. Then make a second trip on the same trail | *My trips* has both, each with its own goals, days and miles, also after opening the map again |
| A5 | Mark one of them as completed, correct its miles, press *Undo*, complete it once more and press *Walk it again* | It moves to *Completed* and into the total, the trail shows *Walked*, and the new trip has the same goals |
| A9, A10 | On a completed trip, choose four stars and write a comment, then open the map again | Both are still there, and *My trips* and the trail's page say 4.0 |
| A11 | Sign in, press *Post for other hikers*, and open the map in a browser that is not signed in | The trail's page has the comment and no name, and still shows the popularity. With five people the list and the page show their rating. *Stop showing it* takes both away |
| G5 | Click the heart of a trail and of a campsite, then *Favorites only* | The list and the map have only that trail, and *My trips* lists the campsite |
| T1 | Pick the Loyalsock Trail and click a thin line | It has the color of its blazes, or is gray and dashed, and says its name, length, blazes and miles |
| T2 | Pick any trail | It is the widest line, with a dark edge, and the other trails turn pale |
| T3 | Open *Filters*, choose *Maryland* under *State*, and pick the Catoctin Trail | Only Maryland's trails are listed, and its page has a chart, water, camps, parking and side trails |
| T4 | On the same page, open *Paths off the side trails* | Each says which side trail it branches off, and a click shows them on the map |

### On a real phone

What a real phone has to show before *Check on a phone* becomes *Built*. Once on an iPhone and once on an Android
phone:

| For | Do this | It passes when |
| --- | --- | --- |
| S2 | Scan the code under *Send to phone* on the computer | The map opens in the phone's browser |
| S8 | Swipe down on the list of trails, *Walk*, *Trips* and *Offline*, from the top and after scrolling | At its top it follows the finger and closes. Further down it scrolls first |
| S7 | Press *Settings*, then *Share* | The phone's own share menu opens, and the link that it sends opens the map |
| H1, H2, H3 | Add the map to the home screen from the banner | It opens from its icon, full screen, with nothing under the notch |
| O1 | Save a trail, turn on airplane mode, close and open the app | The map and the trail's page appear |
| W1 | Turn slowly on the spot, phone flat and then upright | The map follows, and agrees with the phone's own compass |
| W4 | Walk away from the trail and back | The warning comes, and ends |
| P6 | On a phone with the map from the old address, tap *Update*, *Save my things* and *Open the new address*. Put that on the home screen, and open the file there | Goals, markers and hikes are there, and the old copy still opens in airplane mode |
| W5 | Walk a mile while recording, and lock the phone once | The recording shows a gap and goes on, and the battery use is acceptable |

P1 and P3 are done when all of these are.

## Decided while building

Nobody asked for these in so many words. Say so if one is wrong, and it changes.

- No route is drawn by hand (M1).
- A trail's page has climb, walking time, water, camping rules, shelters, parking, food and lodging, connecting trails,
  notices and phone numbers (M3).
- On the map of the whole state the points of interest are hidden, because they would bury the trails (M5).
- Water is rated by how much land drains into the stream. The limits come from 224 stream gauges. Streams that the state
  lists as polluted have a warning (M13).
- The direction is the one that a trail's club, agency or guidebook describes. For six trails the sources do not favor
  one, and their pages say so (M7).
- A steep climb gains 500 feet or more and stays above 400 feet a mile. A long water carry is 5 miles or more, and a long
  road walk 2. The flight calls out only the greatest of each, and never more than one thing in about 14 seconds on
  average (M17).
- For a water carry, small streams, springs and taps count as water, and trickles and polluted streams do not (M17).
- No source says which sights are popular. So vistas, lookout towers, waterfalls and natural landmarks with a name come
  first, spread along the way (M17).
- The search understands questions with rules of its own, not with an AI service. A service would cost money for every
  question, need a key and a connection, and see what people type (M19).
- "Near" a town is up to 60 miles in a straight line, and an hour in the car counts as 45. A day is 8 to 12 miles, as on a
  trail's page. Little climbing is up to 125 feet a mile, a lot is from 160. Good water means at most 5 miles between places
  that are not trickles (M19).
- While there is a question, the map shows only the trails that answer it. If none has all of it, the list shows those that
  miss one thing. Words that it does not know are named, not ignored (M19).
- Trails that no source rates by difficulty are left out of questions about it (M19).
- The examples change every 4 seconds. They stand still while someone is in the box, or if their device asks for less
  movement (M20).
- Nobody publishes how many people walk these trails. So popularity is how often a trail's article on Wikipedia was read in
  the last 12 full months, because that is public and counted in the same way for all (M21).
- The stars mean popularity and the numbers mean ratings. A line above the list says so, because people could take the stars for
  ratings (M21, A11).
- The 5 people count for each trail by itself. Comments show from the first one on, each with its own number (A11).
- A question in the search box puts the best answer first, and
  popularity decides only between equals (M21).
- 3D view and the flight each remember the height that someone chooses (M18, M22).
- The choice of a state is one of the filters (M23, T3).
- When *Filters* is closed, it says how many are on, so that nobody wonders where the other trails are (M23).
- Trails over 27 miles are flown faster and from higher up. The flight switches on satellite photos (M8).
- Dark mode follows the device until someone chooses (M9).
- A report opens a filled-in issue on GitHub. Nothing is sent until the person sends it there (M10).
- Apart from the settings menu and the tabs *Trails* and *My trips*, the computer version keeps its own layout. Walking
  mode and saved maps show only on phones and tablets (S1, G4).
- With a trail open, the same button hides and shows the trail's page. The 3D button moves over for it (S3).
- On a phone, where that line is not shown, the terms and the privacy policy are in the settings (D3).
- A closed chart comes back with a link on the trail's page, or with another trail. On a phone the chart is a part of the
  page and has only *Hide* (M15).
- The version stays below 1.0.0 until the map has been tried on real phones (D4).
- 3D view keeps its own button in the upper left, outside the settings menu (S1).
- The QR code opens the main map, not the trail that is on the screen (S2).
- A feature request opens a filled-in issue on GitHub, as a problem report does. Its title starts with "Feature request",
  because a link cannot set a label for people who do not own the project. The version of the map goes along (S10).
- *Share* sends the link to the main map, with no trail or position in it. Where a browser has no share menu, it copies the
  link (S7).
- The swipe starts anywhere on the page, except on the chart, sliders and larger text boxes. If the page is scrolled down,
  it scrolls up first. A short, slow pull lets it spring back. Its button in the bar opens it again (S8).
- During a walk, the swipe leaves the three numbers for water, camp and goal in view (S8).
- The other states have a thinner outline than Pennsylvania. Far from Pennsylvania the lines are less exact, and small
  islands are left out, to keep the app small (M16).
- The offer for the home screen shows on the map until someone taps *Not now*. *Offline* always has it (H2, H3).
- A saved map reaches about a mile to each side of the trail, but only half a mile at the closest zoom, to keep
  downloads small (O1).
- The off-trail warning starts beyond 75 meters, after several readings (W4).
- Polluted water is never offered as a next source. If the next three sources are not reliable, the next reliable
  one is added (W2).
- Positions and recorded hikes stay on the phone. Trips, favorites and markers stay on the device where they were made,
  until there are accounts (W5, G3, G4, G5).
- People plan on a computer too. There, a right-click on the map does what holding a finger does on a phone (G1, G4).
- A trip is on one trail, and has its own direction. When someone turns the trail around, the trip on the map turns with
  it. Goals from before version 0.10.0 are a trip after the update (G4, M7).
- A trail can have several trips. Walking mode follows the one that was opened last (G4, W2).
- When a trip is completed, the map fills in its last day and its miles, and people can correct both. What is left of the
  trail after the last goal counts if it leads back to the start, or if it is no more than 15 miles. Reaching the last
  goal offers to complete the trip. It can be undone, or walked again as a new trip (A5).
- Stars and comments belong to the completed trip, so each walk of a trail can have its own. The trail's page shows those of
  the last walk. *Undo* keeps them for when the trip is completed again. They go into the account and into the file of *Save
  my things* (A9, A10).
- Others see stars and comments only after a press on *Post for other hikers*. So nobody reads half a sentence, and nothing that was
  meant for oneself gets out. Later changes wait for the button too (A11).
- They show without a name, with the month of the walk. Posting and reporting need an account, reading does not (A11).
- Each person counts once for a trail, with their last walk there (A11).
- A comment that three people report is hidden, but its stars still count. The owner can remove a comment with its stars, or
  bring one back, from the trail's page. Posting it again does not get around that (A11).
- *Favorites only* leaves the other trails off the map too, as *Overnight trails only* does (G5).
- A practice walk and a phone check help to try the app at home (P5).
- A new version waits for a tap, and never interrupts a walk (P1).
- On the map of the whole state each trail has a color of its own, because half of them have orange blazes. The blaze
  colors show once a trail is picked, or close up (T1).
- A side trail is gray and dashed if no source tells its blazes. No color is guessed (T1).
- S3 alone has no https, and phones allow GPS and offline use only with it. So CloudFront stands in front, in the plan of
  AWS that costs $0 (P4).
- At the old address, a browser with nothing saved goes straight to the new one. A copy on a home screen, or one with
  goals, markers, hikes or saved maps, shows a notice and goes on working, because nobody should lose the map on a
  trail. It gets no more updates (P6).
- *Save my things* makes a file with someone's trips, favorites, markers and hikes. Opening it adds what is missing. Of a
  trip that is on the device already, the one that was changed last stays. Nothing is deleted. Saved maps are too big for
  it (P6, G4).
- GitHub publishes to `prod` after a merge. `test` is published by hand before it, and its icon says *PA Trails test*
  (D7).
- On a phone, messages are at the top of the map, because an open page would cover them further down (P1).
- People sign in on AWS's own page, so the map never gets to see a password. If a phone does not come back to the app after
  that, the page shows a code to paste there (A1).
- Only 40 new accounts can be made in a day, and 8,000 in all, because AWS charges for more than 10,000 active people a
  month and counts every sign-up. In `test` it is 10 and 200 (A1, A6).
- If far too many requests come in, the accounts switch themselves off until the next morning, so that a flood does not
  cost money. The map goes on working, and changes wait on the device (A6).
- Trips, favorites and markers are saved on the device first. Of each thing the newest change counts. Recorded hikes are not
  sent (A2).
- Signing out takes them off the device, once all of them are in the account. Deleting the account leaves them there (A2).
- Accounts are for people of 13 or older (A1).
- AWS does not let us change the words on its sign-in page, so the name of the map is part of the logo there (A7).
- The email with a code is the same for a new account and a new password. Its sender is Amazon's address, because one of our
  own needs a domain (A8).
- The 10 cents are for each month. A first email comes at 5 cents. For `prod` it is $1 (D8).
- Pennsylvania's trails keep their own data, and each other state has a file of its own. So a refresh of one state cannot move the
  miles of a trip in another (T3, D9).
- A trail through several states has an entry for each state or region, such as *Appalachian Trail (Maryland)* (T3).
- A wilderness without an official main trail has the outside of its network of paths as the main route (T3).
- Side trails go two steps out from a main trail, and up to 5 miles from it (T4).
- Where nobody has checked a new trail's camping rules, its page says so and tells people to ask (T3).
- The list has a choice of state, and the map starts with all of them (T3).

## Limits

- The new trails have no notices, phone numbers or preferred direction yet, and the camping rules of 27 of them are not checked.
  Their pages say so. DATA.md lists what is missing (T3).
- Only Pennsylvania's list of polluted streams is on the map, and the water ratings were set with Pennsylvania's stream gauges
  (T3).
- The map shows the shorter routes, but it cannot add up a loop over several trails for you (T4).
- The water ratings are estimates, and in a drought even a reliable stream can stop. Most springs, taps and wells have no
  rating, because no source has one (M13).
- The search knows only what the map knows. It cannot answer questions about dogs, swimming, crowds or permits (M19).
- Popularity shows interest, not footsteps. For a trail through several states it counts readers of the whole trail. The
  Raccoon Loop has no article, so its popularity is not known, and it is last (M21).
- Points of interest are only as complete as the public maps. Nobody has mapped the Warrior Trail's shelters, or parking
  within a mile of the Bucktail Path (M5, M12).
- Rules, notices and phone numbers are copied by hand. Each page says when they were read (M3).
- Road walks come from OpenStreetMap and are approximate (M14).
- The Mason-Dixon Trail has four gaps, 71 miles in all, where it leaves Pennsylvania (M1).
- Without a GitHub account, people can only copy the text of a report or a request, because there is no address to send it to (M10,
  S10).
- Until there are accounts, what someone plans on a computer gets to a phone only with the file from *Save my things*. If
  the browser's data is cleared, trips and favorites are gone (A2, G4, G5).
- GPS stops when the screen is off, so a recording pauses while the phone is locked (W5).
- iPhones do not vibrate for a web page, so there the off-trail warning is only on the screen (W4).
- The Roads layer cannot be saved. The topo map has roads on it (O1).
- On an iPhone, maps saved in Safari do not carry over to the app (O1, H3).
- The $0 plan covers 1 million requests and 100 GB a month, about 15,000 new visitors. If it stays above that, AWS may
  slow the map down, but it sends no bill (P4).
- In Pennsylvania, the blazes are known for 253 of 713 side trails. The East Fork Trail and the South Link Trail, near the Susquehannock
  Trail System, are missing because no public map has them (T1).

## Still open

- [ ] Switch on the accounts in `prod`. Until then the public map shows no
  ratings (A11).
- [ ] Nobody tells the owner when a comment is reported. Until there is a page for that, they are only on the trails' pages (A11,
  A4).
- [ ] Try it on a real iPhone and a real Android phone, with the list under *On a real phone*.
- [ ] Have someone who knows the law read the terms and the privacy policy (D3).
- [ ] Send one real problem report, to see that it arrives (M10). The tests stop before sending.
- [ ] Open the map from its new address on real phones, and take things along from the old one (P4, P6).
- [x] Sign in on a real Android phone, from the app on the home screen, before the rest of the accounts is built (A1).
- [ ] Sign in on a real iPhone too. The owner has none, so until someone tries it, only a simulated one has shown that it
  works (A1, P3).
- [x] Switch on the tag `project` for costs in AWS, which knows a new tag only after about a day. Until then no warning is
  sent (D8).
- [x] With the version after 0.8.0, stop publishing to the old address, in `publish.yml` (P6).

## Changes

| Date | What changed |
| --- | --- |
| 2026-12-27 | Document started, with the requirements so far |
| 2026-12-27 | T1 and T2 added: side trails in the color of their blazes, and a main trail that stands out |
| 2026-12-27 | D1 changed: it was "in one document". Now a product requirements document, with the problem, goals and what a real phone has to show. D2 added |
| 2026-12-27 | M1 to M10 reworded to match the original requests. M1 took satellite, topo and hill shading from M2. M5 was "Points of interest, with vistas, and water rated by how reliable it is", and M6 was "Road walks and mile markers": these are now also M11, M13 and M14. The details of M3, M9 and M10 moved to *Decided while building* |
| 2026-12-27 | M11 to M14 added, from the same requests, and what has to pass on a computer |
| 2026-12-27 | S1 changed: it did not name computers. T1 and T2 are now in the phone app too |
| 2026-12-27 | S3 added: where the button for the list is |
| 2026-12-27 | D3 added: terms and conditions, and a privacy policy |
| 2026-12-27 | S4 and S5 added: the animation of the list, and buttons that match |
| 2026-12-27 | S6 added: smaller print under the list |
| 2026-12-27 | M15 added: a close button for the chart |
| 2026-12-27 | D4 and D5 added: the version and the changelog |
| 2026-12-27 | P4 changed: it was "hosted for free on GitHub Pages". So S2 no longer names GitHub Pages. P6 added: what happens at the old address |
| 2026-12-27 | D6 and D7 added: AWS SAM, and the environments `test` and `prod` |
| 2026-12-27 | A1 to A6 added: accounts, trips, sharing, comments and pictures. None of them is built yet |
| 2026-12-27 | S7 added: "Share" on phones. S2 changed: it was in the menu on phones too |
| 2026-12-27 | M16 and S8 added: outlines of all the states, and a swipe that closes the list |
| 2026-12-27 | G4 and G5 added: several trips, and favorites. A5 is built. All three are on the device for now, and accounts (A1, A2) come next |
| 2026-12-28 | S8 changed: the swipe closed only the list of trails |
| 2026-12-28 | S9 added: the tab was called "Saved" |
| 2026-12-28 | M17 and M18 added: what the flyover calls out, its height, the settings and the chart |
| 2026-12-28 | D8 added: a warning if `test` costs more than 10 cents |
| 2026-12-28 | A1 and A2 are built: the owner tried signing up and syncing in `test`. A7 and A8 added: the map's name on the sign-in page and in its emails |
| 2026-12-28 | M19 and M20 added: a search that takes questions, and examples in its box |
| 2026-12-28 | D8 is built: the tag for costs is switched on in AWS |
| 2026-12-28 | S10 added: requesting a feature from the settings |
| 2026-12-28 | M21 added: the popularity of each trail, and the order of the list |
| 2026-12-28 | M21 changed: the popularity was a place, such as "1 of 28". Now it is stars out of five |
| 2026-12-28 | M21 changed: the stars had a line of their own. Now they are under the miles, at the right |
| 2026-12-28 | G5 changed: it did not say how a favorite looks, and it was a star. Now it is a heart |
| 2026-12-28 | A9 and A10 added: rating a trail after a trip, and comments |
| 2026-12-28 | A11 added: others see the ratings. For some hours they were for oneself only |
| 2026-12-28 | M21 changed: the list also had stars for popularity, and a line that explained them |
| 2026-12-28 | M22 and M23 added: the height of 3D view, which was 1.5, and the filters |
| 2026-12-29 | A11 and M21 changed: a rating showed from the first one on, and the list had no stars for popularity. Now the stars show until 5 people have rated a trail |
| 2026-12-28 | T3, T4 and D9 added: the states around Pennsylvania, trails off the side trails, and notes for a refresh. "Not part of it" was everything outside Pennsylvania |
