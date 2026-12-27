# Product requirements

What Backpacking Mapper has to do, for whom, and how far along each part is. This is a living document: every new
or changed requirement goes in here as it comes up. [README.md](README.md) explains how to use the map, and
[AGENTS.md](AGENTS.md) how to work on it.

Last updated: 2026-12-27

## The problem

The trail map worked on a computer and needed a connection. On the trail it has to be in a pocket, know where
someone is, and work without service. Listing an app in a store costs more than this project can spend.

## Who it is for

People who plan and walk backpacking trips in Pennsylvania. They plan at home on a computer, and carry an iPhone or
an Android phone on the trail.

## Goals

1. On the trail, one look answers: which way, how far to water, how far to a place to camp, how far to today's goal.
2. All of that works without service, once a trail is saved.
3. It costs nothing to install and nothing to publish.
4. Getting it from the computer to the phone takes a scan and a few taps.

## Not part of it

- A paid listing in an app store (P2).
- Replacing an official map. The water ratings are estimates, and rules and closures change.

## Requirements

| Status | Meaning |
| --- | --- |
| Planned | Asked for, not built yet |
| Built | Works, and passed the tests on this computer |
| Check on a phone | Built, but only a real phone can show that it works |
| Dropped | No longer wanted. It stays listed, with the reason |

### Phone app

| ID | Requirement | Status | Asked |
| --- | --- | --- | --- |
| P1 | The map works on a phone, much like onX Backcountry or AllTrails | Check on a phone | 2026-12-27 |
| P2 | No paid app store listing | Built | 2026-12-27 |
| P3 | It works on both iPhone and Android | Check on a phone | 2026-12-27 |
| P4 | It is hosted for free on GitHub Pages | Built | 2026-12-27 |
| P5 | It is tested on several kinds of devices | Built, real phones still open | 2026-12-27 |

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

### Offline

| ID | Requirement | Status | Asked |
| --- | --- | --- | --- |
| O1 | Maps can be saved for places without service | Check on a phone | 2026-12-27 |

### Settings

| ID | Requirement | Status | Asked |
| --- | --- | --- | --- |
| S1 | The settings are together in one menu in the upper right | Built | 2026-12-27 |
| S2 | The menu has "Send to phone", with a QR code that opens the GitHub Pages address | Check on a phone | 2026-12-27 |

### Home screen shortcut

| ID | Requirement | Status | Asked |
| --- | --- | --- | --- |
| H1 | The map can be opened from an icon on the phone | Check on a phone | 2026-12-27 |
| H2 | On Android, a button on the page adds the icon | Check on a phone | 2026-12-27 |
| H3 | On an iPhone, the page shows the steps, because Apple does not let a button do it | Check on a phone | 2026-12-27 |

### Trails on the map

| ID | Requirement | Status | Asked |
| --- | --- | --- | --- |
| T1 | Side trails, connectors and alternates are on the map, in the color of the blazes that they really have, or else in a lighter shade | Built, not yet in the phone app | 2026-12-27 |
| T2 | The main trail is pronounced, so that it is clear which line is the main trail | Built, not yet in the phone app | 2026-12-27 |

### The project

| ID | Requirement | Status | Asked |
| --- | --- | --- | --- |
| D1 | All requirements are in one product requirements document, which is updated with every new one | Built | 2026-12-27 |
| D2 | The README and AGENTS.md describe the project as it is now | Built | 2026-12-27 |

### Built before this document

These come from the README and the project's history, not from the original requests, so the wording may differ
from what was asked.

| ID | Requirement | Status | Built |
| --- | --- | --- | --- |
| M1 | An interactive map of 29 Pennsylvania backpacking trails, flat and in 3D | Built | 2026-12-25 |
| M2 | Satellite, topo, road and hill shading layers that can be switched on and off | Built | 2026-12-26 |
| M3 | A page for each trail: elevation chart, climb, walking time, water, camping rules, shelters, parking, food, notices and phone numbers | Built | 2026-12-26 |
| M4 | All of that can be worked out for a chosen stretch of the trail | Built | 2026-12-26 |
| M5 | Points of interest, with vistas, and water rated by how reliable it is | Built | 2026-12-26 |
| M6 | Road walks and mile markers, with half miles up close | Built | 2026-12-26 |
| M7 | A preferred direction for every trail, and a button to reverse it | Built | 2026-12-26 |
| M8 | A 3D flyover of every trail | Built | 2026-12-27 |
| M9 | Dark mode, which follows the device until someone chooses | Built | 2026-12-27 |
| M10 | A way to report a problem from any trail or place | Built | 2026-12-27 |

## Done when

What a real phone has to show before *Check on a phone* becomes *Built*. Once on an iPhone and once on an Android
phone:

| For | Do this | It passes when |
| --- | --- | --- |
| S2 | Scan the code under *Send to phone* | The map opens in the phone's browser |
| H1, H2, H3 | Add the map to the home screen from the banner | It opens from its icon, full screen, with nothing under the notch |
| O1 | Save a trail, turn on airplane mode, close and open the app | The map and the trail's page appear |
| W1 | Turn slowly on the spot, phone flat and then upright | The map follows, and agrees with the phone's own compass |
| W4 | Walk away from the trail and back | The warning comes, and ends |
| W5 | Walk a mile while recording, and lock the phone once | The recording shows a gap and goes on, and the battery use is acceptable |

P1 and P3 are done when all of these are.

## Decided while building

Nobody asked for these in so many words. Say so if one is wrong, and it changes.

- The computer version keeps its own layout. The phone pages show only on phones and tablets.
- 3D view keeps its own button in the upper left, outside the settings menu (S1).
- The QR code opens the main map, not the trail that is on the screen (S2).
- The offer for the home screen shows on the map until someone taps *Not now*. *Saved* always has it (H2, H3).
- A saved map reaches about a mile to each side of the trail, but only half a mile at the closest zoom, to keep
  downloads small (O1).
- The off-trail warning starts beyond 75 meters, after several readings (W4).
- Polluted water is never offered as a next source. If the next three sources are not reliable, the next reliable
  one is added (W2).
- Positions, goals, markers and hikes stay on the phone (W5, G1, G3).
- A practice walk and a phone check help to try the app at home (P5).
- A new version waits for a tap, and never interrupts a walk (P1).
- On the map of the whole state each trail has a color of its own, because half of them have orange blazes. The blaze
  colors show once a trail is picked, or close up (T1).
- A side trail is gray and dashed if no source tells its blazes. No color is guessed (T1).

## Limits

- GPS stops when the screen is off, so a recording pauses while the phone is locked (W5).
- iPhones do not vibrate for a web page, so there the off-trail warning is only on the screen (W4).
- The Roads layer cannot be saved. The topo map has roads on it (O1).
- On an iPhone, maps saved in Safari do not carry over to the app (O1, H3).
- The blazes are known for 253 of 713 side trails. The East Fork Trail and the South Link Trail, near the Susquehannock
  Trail System, are missing because no public map has them (T1).

## Still open

- [ ] Try it on a real iPhone and a real Android phone. The checklist is in
      [pull request 1](https://github.com/garethyoder/backpacking-mapper/pull/1).
- [ ] Merge that pull request.

## Changes

| Date | What changed |
| --- | --- |
| 2026-12-27 | Document started, with the requirements so far |
| 2026-12-27 | T1 and T2 added: side trails in the color of their blazes, and a main trail that stands out |
| 2026-12-27 | D1 changed: it was "in one document". Now a product requirements document, with the problem, goals and what a real phone has to show. D2 added |
