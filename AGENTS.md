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
| `ask.js` | Understands questions in the search box, with rules and no AI service. No page code, so that `npm test` can check it |
| `highlights.js` | What the flyover calls out |
| `fly.js`, `report.js`, `settings.js` | Flyover, problem reports and feature requests, and the settings menu with the QR code |
| `phone.js` | The tabs and what they show, on phones and computers, and updates |
| `walk.js`, `ahead.js` | Walking mode, and its math |
| `trips.js` | What a trip and a favorite are, and keeping them. No page code, so that `npm test` can check it |
| `plan.js`, `record.js`, `practice.js` | The pages of the trips, goals and markers, recorded hikes, practice walk and phone check |
| `offline.js`, `store.js`, `sw.js` | Saved maps, what the phone keeps, and opening without service |
| `reviews.js` | The ratings and comments of other hikers. Someone's own are in their trips |
| `backup.js` | Someone's trips, favorites, markers and hikes in one file |
| `cloud.js`, `account.js` | Where the accounts are, and signing in. With `null` in `cloud.js` the map has no accounts |
| `sync.js` | Keeps trips, favorites and markers the same on the device and in the account. No page code |
| `install.js` | The offer to put the map on the home screen |
| `server/` | Everything in AWS: `template.yaml` and its two environments in `samconfig.toml`. `publish.js` puts the map there |
| `server/api/` | The accounts in AWS Lambda: `things.js` (tested by `npm test`), `limit.js` for new accounts, and `guard.js`, which switches it off in a flood |
| `join.js` | Adds the trails of the other states, from `data/near-*.js`, to Pennsylvania's when the map opens |
| `data/`, `scripts/` | Trail data, and the Python scripts that build it. [DATA.md](DATA.md) says how to refresh each state |

## Rules

- **The computer version keeps its layout.** Trips and favorites are on both. Walking mode, saved maps and the bar at the
  bottom show only for `(max-width: 900px), (pointer: coarse)`.
- **Trips and favorites change only through `trips.js`.** It notes when a trip was changed, so that a file, and later an
  account, can tell which copy is newer.
- **A new file that `index.html` loads** also goes into the list in `sw.js`, or it is missing without service. A test
  checks this.
- **It has to open as a file.** People double-click `index.html`, so nothing may depend on a server. Data files are
  scripts that set a variable on `window`.
- **Pennsylvania's trails have no `states`,** and the others do. What is true for Pennsylvania only, such as a state's rule or a
  phone number, has to check that.
- **Keep DATA.md true.** Add every new source, gap and trap that you find. The id of a trail never changes, because trips are saved
  under it.
- **Do not edit built data.** Of the files in `data/`, only `guide.js` is written by hand. Change the script behind the
  others and run it again. Blaze colors that only a club, park or forest tells go into `scripts/blazes.py`, and camping rules of trails in other
  states into `scripts/neighbors.py`.
- **All line layers come before the first symbol layer** in `app.js`. One after it makes 3D and the flyover much slower.
- **What depends on the zoom** is decided in `app.js`, not in the map's style, because in 3D that differs between tiles.
- **Look at both** light and dark, computer and phone, and at a trail that is reversed or cut to a stretch.
- **The privacy policy** in `index.html` has to stay true. If the page stores, sends or loads something new, change the
  policy and its date in the same turn.
- **Colors** come from the variables at the top of `style.css`, so that dark mode works.
- **Names from map data** go into the page as text, with `el.js`, and never as HTML.
- **If the address of the map changes,** run `node server/address.js` with the new one. It changes the link, the QR code
  and the README.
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

Set `PORT=8124` if another copy of this project runs its tests at the same time. With an address in `MAP`, the tests look
at a published map: `MAP=https://.../ npx playwright test phone`.

## Publish

The repository is public, and so is the email address in a commit. Use the GitHub no-reply address of earlier commits.

The owner merges pull requests. A merge into the main branch runs `.github/workflows/publish.yml`: `npm test`'s
checks, and then `node server/publish.js prod`. Installed copies offer an update after that.

GitHub has no key to AWS. AWS lets in only the main branch, as a role that can replace the map's files and nothing else.
The secret `AWS_PUBLISH_ROLE` on GitHub has the name of the role, because the account number is in it.

`node server/publish.js test` puts the map from this computer into `test`. Its icon says *PA Trails test*. Try it on a
phone there before the merge.

## AWS

- **AWS SAM sets up everything.** Change `server/template.yaml` and deploy it. Do not make or change anything by hand.
- **There are two environments, `test` and `prod`.** Deploy to `test` first and try it there. Then show the owner what
  would change in `prod`, and deploy it only after a yes.
- **It may not cost anything that comes back every month.** Look up the price of every new part before you add it. The
  owner wants to know before `test` costs more than 10 cents.
- **Nobody may be able to sign up without a limit on new accounts.** AWS counts every sign-up, even an unconfirmed one, and
  charges for more than 10,000 active people a month. `server/api/limit.js` has the limit.
- **The server has to understand older copies of the map,** because phones can stay on one for months. So `/v1/` only gets
  additions.
- **Accounts for tests** have made-up addresses at `example.com`, and get no email:
  `aws cognito-idp admin-create-user --message-action SUPPRESS`.
- **The owner can remove comments** in the map, once their account is in the group `owner`:
  `aws cognito-idp admin-add-user-to-group --group-name owner`. They have to sign in again after that.
- **DynamoDB is free up to 25 reads and 25 writes a second** for the whole AWS account. The tables and indexes of `test` and `prod`
  together use all of it, so a new index has to take its share from the others.
- **Touch only what is in the stacks `backpacking-mapper-test` and `backpacking-mapper-prod`.** The rest of the account
  is not part of this project.
- **No account number, key or email address** in a file, a log or a message to others.
- **Never delete `Site` in `prod`.** Its address cannot be had again, and it is in the QR code, in shared links and on
  phones.

What to run in `server/`:

    sam validate --lint
    sam build
    sam deploy --config-env test
    sam deploy --config-env prod --no-execute-changeset

Without `sam build`, an old build goes out. The last one only shows what would change. The first deploy of an environment also needs the address for cost warnings:
`--parameter-overrides "Environment=test AlertEmail=..."`. AWS remembers it.
