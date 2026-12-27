# Working on this project

For coding agents, and for anyone else who changes the code. [README.md](README.md) explains what the map does and how
to use it. [REQUIREMENTS.md](REQUIREMENTS.md) says what it has to do.

## Keep REQUIREMENTS.md up to date

`REQUIREMENTS.md` is the living list of what the owner wants. Whenever a message adds, changes or drops a
requirement, update it in the same turn as the work, without being asked:

- **New:** add a row to the section it fits, with the next free number and today's date. Start a section if none fits.
  Write what is wanted, not how it is built. If it is only an idea or a question, ask before you list it.
- **Changed:** edit the row and keep its number. Say in *Changes* what it was before.
- **Dropped:** set the status to *Dropped* and give the reason. Never delete a row or use its number again.
- **Status:** *Built* only once the tests pass. *Check on a phone* if GPS, compass, camera, battery or installing is
  part of it, until the owner says that it worked on a real one.
- **Choices you made yourself** go under *Decided while building*, not in the tables.
- Change *Last updated*, and add a line to *Changes*.

End your reply with the numbers that you added or changed. The repository is public: no names, addresses, positions
or other personal details in the document.

## Every update gets a version

With every change that people can notice, in the same turn:

1. Raise the version in `settings.js` by major.minor.patch. `CHANGELOG.md` says what each part means.
2. Put the same version and today's date at the top of `CHANGELOG.md`, with what changed, in words for hikers.

While the newest version is not pushed yet, add to it instead of starting another. `npm test` fails if the two numbers
differ. The version in `sw.js` is another one: publishing sets it, so that phones notice an update.

## Keep the other documents true

Change the README in the same turn if people use something differently now, and this file if the work itself changes.

## How it is built

Plain HTML, CSS and JavaScript, with no build step, no framework and no API key. MapLibre is in `vendor/`. The files
are ordinary scripts that share `window`, so their order in `index.html` matters. npm packages are for tests only.

| File | Job |
| --- | --- |
| `app.js` | The map, its layers, and the list of trails |
| `blaze.js` | The colors of the blazes, on the map and in words |
| `trail.js`, `measure.js` | A trail's page and chart, and the math of miles and heights |
| `fly.js`, `report.js`, `settings.js` | Flyover, problem reports, and the settings menu with the QR code |
| `phone.js` | What only a phone has: the bar at the bottom, its pages, and updates |
| `walk.js`, `ahead.js` | Walking mode, and its math |
| `plan.js`, `record.js`, `practice.js` | Goals and markers, recorded hikes, practice walk and phone check |
| `offline.js`, `store.js`, `sw.js` | Saved maps, what the phone keeps, and opening without service |
| `install.js` | The offer to put the map on the home screen |
| `data/`, `scripts/` | Trail data, and the Python scripts that build it. The README has their order |

## Rules

- **The computer version keeps its layout.** Phone features show only for `(max-width: 900px), (pointer: coarse)`.
- **A new file that `index.html` loads** also goes into the list in `sw.js`, or it is missing without service. A test
  checks this.
- **It has to open as a file.** People double-click `index.html`, so nothing may depend on a server. Data files are
  scripts that set a variable on `window`.
- **Do not edit built data.** Of the files in `data/`, only `guide.js` is written by hand. Change the script behind the
  others and run it again. Blaze colors that only a club, park or forest tells go into `scripts/blazes.py`.
- **All line layers come before the first symbol layer** in `app.js`. One after it makes 3D and the flyover much slower.
- **What depends on the zoom** is decided in `app.js`, not in the map's style, because in 3D that differs between tiles.
- **Look at both** light and dark, computer and phone, and at a trail that is reversed or cut to a stretch.
- **The privacy policy** in `index.html` has to stay true. If the page stores, sends or loads something new, change the
  policy and its date in the same turn.
- **Colors** come from the variables at the top of `style.css`, so that dark mode works.
- **Names from map data** go into the page as text, with `el.js`, and never as HTML.
- **If the address of the site changes,** the QR code in `index.html` needs a new drawing.
- **Do not guess facts** about trails, rules, blazes or water. Give the source, or leave it out.
- **Write plainly.** Short sentences and everyday words, in the app and in the comments.

## Test

    npm install
    npx playwright install chromium webkit
    npm test
    npm run test:phones

On a computer, also go through *Done when* in REQUIREMENTS.md.

`npm test` checks the math and the data and takes seconds. `npm run test:phones` checks simulated phones, eight screen
sizes and the computer version, and takes a minute or two. Run both before you push code. On a busy computer the
simulated iPhone gets slow and can time out: run it again with fewer workers before you blame the code, and find the
cause if it fails again. GPS, compass, camera, battery and installing need a real phone, so say that they are untested.

## Publish

The repository is public, and so is the email address in a commit. Use the GitHub no-reply address of earlier commits.

A push to the branches named in `.github/workflows/pages.yml` runs `npm test`'s checks and puts the site on
https://garethyoder.github.io/backpacking-mapper/. Installed copies then offer an update. The owner merges pull
requests.
