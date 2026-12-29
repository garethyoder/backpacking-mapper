"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { load } = require("./load.js");
// What a phone keeps, without a phone.
const small = new Map(), big = new Map(), wipe = () => { small.clear(); big.clear(); };
let full = false;
window.store = {
  read: (key, usual) => (small.has(key) ? JSON.parse(small.get(key)) : usual), write: (key, value) => { if (full) return false; small.set(key, JSON.stringify(value)); return true; },
  all: async () => [...big.values()], keys: async () => [...big.keys()], putAll: async (_, rows) => { for (const [key, value] of rows) big.set(key, value); },
};
load("trips.js", "record.js", "backup.js");
const { store, trips, backup, hikes } = window, file = (what) => new File([typeof what === "string" ? what : JSON.stringify(what)], "x.json"), ours = (what, way = 2) => file({ kind: "backpacking-mapper", way, ...what });
const NONE = { trips: 0, favorites: 0, markers: 0, hikes: 0, updated: 0 };
const POINTS = [[-76.9, 41.5, 1500, 1000, 1], [-76.901, 41.501, 1510, 61000], [-76.902, 41.502, null, 121000]];
const goal = { id: "g1", at: [-76.9, 41.5], mile: 3.2, metres: 12, name: "Spring", done: true }, marker = { id: "m1", at: [-77, 41], name: "View <b>", date: 5 };
const hike = { id: "h1", trail: "old-loggers", name: "Old Loggers Path", practice: false, start: 1000, end: 121000, ...hikes.sum(POINTS), points: POINTS };
const trip = { id: "t1", trail: "old-loggers", name: "June <i>", date: "2027-06-12", note: "Two\ncars", back: true, start: { at: [-76.9, 41.5], mile: 1 }, goals: [goal], finished: null, review: null, changed: 1000 };
const past = { ...trip, id: "t2", name: "", finished: { date: "2026-10-04", miles: 26.8 }, review: { stars: 4, text: "Good water.\nMud <b>", posted: { stars: 4, text: "Good water." } } };
const favorites = { trails: ["loyalsock"], places: [{ id: "camp -76.9 41.5 Camp", layer: "camp", kind: "Campsite", name: "Camp", at: [-76.9, 41.5], date: 7 }] };

test("what is saved in a file comes back on an empty device", async () => {
  wipe();
  const kept = { "my-trips": [trip, past], favorites, markers: [marker], turned: ["old-loggers"] };
  for (const [key, value] of Object.entries(kept)) store.write(key, value);
  big.set("h1", hike);
  let made = null;
  hikes.send = async (f) => { made = f; };
  await backup.save();
  assert.match(made.name, /^PA-Trails-\d{4}-\d\d-\d\d\.json$/);
  wipe();
  assert.deepEqual(await backup.open(made), { trips: 2, favorites: 2, markers: 1, hikes: 1, updated: 0 });
  for (const [key, value] of Object.entries(kept)) assert.deepEqual(store.read(key), value);
  assert.deepEqual(big.get("h1"), hike);
  assert.deepEqual(await backup.open(made), NONE);
  for (const [key, value] of Object.entries(kept)) assert.deepEqual(store.read(key), value);
});

test("a damaged rating is left out, and a long comment is cut", async () => {
  wipe();
  await backup.open(ours({ trips: [6, 0, 2.5, "3", null].map((stars, i) => ({ ...past, id: `r${i}`, review: { stars, text: "x" } })).concat({ ...past, id: "ok", review: { stars: 1, text: "x".repeat(3000), posted: { stars: 9 }, more: 1 } }) }));
  assert.deepEqual(trips.all().map(({ review }) => review), [null, null, null, null, null, { stars: 1, text: "x".repeat(2000), posted: null }]);
});

test("a trip that is here already changes only if the one in the file is newer", async () => {
  wipe();
  store.write("my-trips", [{ ...trip, name: "Mine", changed: 2000 }, past]);
  assert.deepEqual(await backup.open(ours({ trips: [{ ...trip, name: "Older", changed: 1500 }] })), NONE);
  assert.equal(trips.get("t1").name, "Mine");
  assert.deepEqual(await backup.open(ours({ trips: [{ ...trip, name: "Newer", changed: 3000 }, past, { ...trip, id: "t3" }] })), { ...NONE, trips: 1, updated: 1 });
  assert.deepEqual(trips.all().map((t) => [t.id, t.name]), [["t1", "Newer"], ["t2", ""], ["t3", "June <i>"]]);
  // A clock that was wrong does not win for all time.
  await backup.open(ours({ trips: [{ ...trip, changed: 9e15 }] }));
  assert.ok(trips.get("t1").changed <= Date.now());
});

test("a file from before version 0.10.0 opens too, and does not double what carried over", async () => {
  wipe();
  const old = { trips: { "old-loggers": { start: trip.start, goals: [goal, { ...goal, id: "g2" }] }, "black-forest": { start: null, goals: [] }, loyalsock: { start: trip.start, goals: [] } }, markers: [marker, marker], turned: ["old-loggers"] };
  assert.deepEqual(await backup.open(ours(old, 1)), { ...NONE, trips: 2, markers: 1 });
  const [first, second] = trips.all();
  assert.deepEqual([first.trail, first.back, first.start, first.goals], ["old-loggers", true, trip.start, old.trips["old-loggers"].goals]);
  assert.deepEqual([second.trail, second.back, second.goals], ["loyalsock", false, []]);
  assert.deepEqual(await backup.open(ours(old, 1)), NONE);
  // The one here goes on: it was given a name, and lost a goal. The file brings back the goal, and nothing else.
  trips.save({ ...first, name: "Mine", goals: [{ ...goal, done: false }] });
  assert.deepEqual(await backup.open(ours(old, 1)), { ...NONE, updated: 1 });
  assert.deepEqual([trips.all().length, trips.get(first.id).name, trips.get(first.id).goals], [2, "Mine", [{ ...goal, done: false }, { ...goal, id: "g2" }]]);
});

test("a file that is not ours, or damaged, does no harm", async () => {
  wipe();
  for (const bad of ["", "no", "[]", "null", "7", { kind: "other", way: 1 }]) await assert.rejects(backup.open(file(bad)), /not a file from this map/);
  await assert.rejects(backup.open(ours({}, 3)), /newer version/);
  assert.equal(small.size + big.size, 0);
  const goals = [null, 5, { ...goal, at: [999, 0] }, { ...goal, mile: "3" }, { ...goal, id: { a: 1 } }, { ...goal, name: { toString: "x" }, metres: null, done: "yes" }, goal], clean = { ...goal, name: "", metres: 0, done: false };
  const odd = { markers: { length: 3 }, turned: "old-loggers", hikes: [{ ...hike, points: POINTS.slice(1, 2) }, { ...hike, points: "x" }, null, { ...hike, trail: "gone", miles: 9999, points: [...POINTS, ["x", 1, 2, 3], [1, 2]] }] };
  assert.deepEqual(await backup.open(ours({ ...odd, trips: { "no-such-trail": { goals: [goal] }, "old-loggers": { start: { at: ["a", 1], mile: 1 }, goals }, "black-forest": null } }, 1)), { ...NONE, trips: 1, hikes: 1 });
  assert.deepEqual([trips.all().length, trips.all()[0].start, trips.all()[0].goals], [1, null, [clean]]);
  assert.deepEqual(store.read("turned"), []);
  assert.deepEqual(big.get("h1"), { ...hike, trail: null });
  assert.deepEqual(await backup.open(file(`{"kind":"backpacking-mapper","way":1,"trips":{"__proto__":{"goals":[]},"constructor":{"goals":[]}}}`)), NONE);
  wipe();
  const bad = { ...trip, name: 7, date: "2027-13-45", note: ["x"], back: "yes", start: 4, goals, finished: { date: "soon", miles: 5 }, changed: "now" };
  assert.deepEqual(await backup.open(ours({ trips: [null, "x", { ...trip, trail: "gone" }, { ...trip, id: 5 }, bad, bad, { ...past, finished: { date: "2026-10-04", miles: -1 } }], favorites: { trails: ["gone", "loyalsock", "loyalsock", 4], places: [null, { id: "x", at: [0, 0], layer: 5 }, { id: "y", at: "here" }, { at: [0, 0] }] } })), { ...NONE, trips: 2, favorites: 2 });
  assert.deepEqual(trips.all()[0], { ...trip, name: "", date: "", note: "", back: false, start: null, goals: [clean], finished: null, changed: 0 });
  assert.equal(trips.all()[1].finished, null);
  const { date, ...rest } = trips.favorites().places[0];
  assert.deepEqual([trips.favorites().trails, rest], [["loyalsock"], { id: "x", layer: "", kind: "Place", name: "", at: [0, 0] }]);
  assert.deepEqual(await backup.open(ours({ trips: { length: 2 }, favorites: 5 })), NONE);
  full = true;
  for (const what of [{ markers: [{ ...marker, id: "m9" }] }, { trips: [{ ...trip, id: "t9" }] }, { favorites: { trails: ["mid-state"] } }]) await assert.rejects(backup.open(ours(what)), /out of space/);
  full = false;
});
