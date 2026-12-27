"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { load } = require("./load.js");
// What a phone keeps, without a phone.
const small = new Map(), big = new Map(), wipe = () => { small.clear(); big.clear(); };
window.store = {
  read: (key, usual) => (small.has(key) ? JSON.parse(small.get(key)) : usual), write: (key, value) => { small.set(key, JSON.stringify(value)); return !window.full; },
  all: async () => [...big.values()], keys: async () => [...big.keys()], putAll: async (_, rows) => { for (const [key, value] of rows) big.set(key, value); },
};
load("record.js", "backup.js");
const { store, backup, hikes } = window, file = (what) => new File([typeof what === "string" ? what : JSON.stringify(what)], "x.json"), ours = (what) => file({ kind: "backpacking-mapper", way: 1, ...what });
const POINTS = [[-76.9, 41.5, 1500, 1000, 1], [-76.901, 41.501, 1510, 61000], [-76.902, 41.502, null, 121000]];
const goal = { id: "g1", at: [-76.9, 41.5], mile: 3.2, metres: 12, name: "Spring", done: true }, marker = { id: "m1", at: [-77, 41], name: "View <b>", date: 5 };
const hike = { id: "h1", trail: "old-loggers", name: "Old Loggers Path", practice: false, start: 1000, end: 121000, ...hikes.sum(POINTS), points: POINTS };

test("what is saved in a file comes back on an empty phone", async () => {
  wipe();
  assert.equal(await backup.any(), false);
  const kept = { trips: { "old-loggers": { start: { at: [-76.9, 41.5], mile: 1 }, goals: [goal] } }, markers: [marker], turned: ["old-loggers"] };
  for (const [key, value] of Object.entries(kept)) store.write(key, value);
  big.set("h1", hike);
  assert.equal(await backup.any(), true);
  let made = null;
  hikes.send = async (f) => { made = f; };
  await backup.save();
  assert.match(made.name, /^PA-Trails-\d{4}-\d\d-\d\d\.json$/);
  wipe();
  assert.deepEqual(await backup.open(made), { goals: 1, markers: 1, hikes: 1 });
  for (const [key, value] of Object.entries(kept)) assert.deepEqual(store.read(key), value);
  assert.deepEqual(big.get("h1"), hike);
  assert.deepEqual(await backup.open(made), { goals: 0, markers: 0, hikes: 0 });
  for (const [key, value] of Object.entries(kept)) assert.deepEqual(store.read(key), value);
});

test("any one thing is something to lose", async () => {
  for (const [key, value] of [["markers", [marker]], ["maps", [{ id: "1" }]], ["recording", { id: "1" }], ["trips", { "old-loggers": { start: null, goals: [goal] } }], ["trips", { "old-loggers": { start: { at: [0, 0], mile: 1 }, goals: [] } }]]) { wipe(); store.write(key, value); assert.equal(await backup.any(), true, key); }
  wipe();
  store.write("trips", { "old-loggers": { start: null, goals: [] } }); store.write("turned", ["old-loggers"]); store.write("walk", null);
  assert.equal(await backup.any(), false);
});

test("a file adds to what is here, and changes none of it", async () => {
  wipe();
  const mine = { start: { at: [-76.8, 41.4], mile: 9 }, goals: [{ ...goal, name: "Mine", done: false }] };
  store.write("trips", { "old-loggers": mine });
  assert.deepEqual(await backup.open(ours({ trips: { "old-loggers": { start: { at: [0, 0], mile: 0 }, goals: [goal, { ...goal, id: "g2" }, { ...goal, id: "g2" }] }, "black-forest": { start: null, goals: [goal] } }, markers: [marker, marker] })), { goals: 2, markers: 1, hikes: 0 });
  assert.deepEqual(store.read("trips")["old-loggers"], { ...mine, goals: [...mine.goals, { ...goal, id: "g2" }] });
});

test("a file that is not ours, or damaged, does no harm", async () => {
  wipe();
  for (const bad of ["", "no", "[]", "null", "7", { kind: "other", way: 1 }]) await assert.rejects(backup.open(file(bad)), /not a file from this map/);
  await assert.rejects(backup.open(ours({ way: 2 })), /newer version/);
  assert.equal(small.size + big.size, 0);
  const odd = { trips: { "no-such-trail": { goals: [goal] }, "old-loggers": { start: { at: ["a", 1], mile: 1 }, goals: [null, 5, { ...goal, at: [999, 0] }, { ...goal, mile: "3" }, { ...goal, id: { a: 1 } }, { ...goal, name: { toString: "x" }, metres: null, done: "yes" }] }, "black-forest": null },
    markers: { length: 3 }, turned: "old-loggers", hikes: [{ ...hike, points: POINTS.slice(1, 2) }, { ...hike, points: "x" }, null, { ...hike, trail: "gone", miles: 9999, points: [...POINTS, ["x", 1, 2, 3], [1, 2]] }] };
  assert.deepEqual(await backup.open(ours(odd)), { goals: 1, markers: 0, hikes: 1 });
  assert.deepEqual(store.read("trips"), { "old-loggers": { start: null, goals: [{ ...goal, name: "", metres: 0, done: false }] }, "black-forest": { start: null, goals: [] } });
  assert.deepEqual(store.read("turned"), []);
  assert.deepEqual(big.get("h1"), { ...hike, trail: null });
  assert.equal(await backup.open(file(`{"kind":"backpacking-mapper","way":1,"trips":{"__proto__":{"goals":[]},"constructor":{"goals":[]}}}`)).then((a) => a.goals), 0);
  window.full = true;
  await assert.rejects(backup.open(ours({ markers: [{ ...marker, id: "m9" }] })), /out of space/);
  window.full = false;
});
