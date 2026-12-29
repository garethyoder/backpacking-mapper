"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { load } = require("./load.js");
const kept = new Map();
let full = false;
window.store = { read: (key, usual) => (kept.has(key) ? JSON.parse(kept.get(key)) : usual), write: (key, value) => { if (full) return false; kept.set(key, JSON.stringify(value)); return true; } };
// As a page does when it opens: the script runs again, and finds what the device has kept.
const start = (before = {}) => { kept.clear(); for (const [key, value] of Object.entries(before)) kept.set(key, JSON.stringify(value)); load("trips.js"); return window.trips; };
const goal = (id, mile) => ({ id, at: [-76.9, 41.5], mile, metres: 5, name: "Rock Run", done: true });
const bare = ({ id, changed, ...rest }) => rest;

test("trips from before version 0.10.0 carry over once, and their old copy stays", () => {
  const old = { "old-loggers": { start: { at: [-76.9, 41.5], mile: 3 }, goals: [goal("a", 9)] }, loyalsock: { start: null, goals: [goal("b", 4)] }, "black-forest": { start: null, goals: [] } };
  const trips = start({ trips: old, turned: ["loyalsock"] });
  const [first, second] = trips.all();
  assert.deepEqual(bare(first), { trail: "old-loggers", name: "", date: "", note: "", back: false, start: old["old-loggers"].start, goals: [goal("a", 9)], finished: null, review: null });
  assert.deepEqual([second.trail, second.back, second.goals[0].id], ["loyalsock", true, "b"]);
  assert.equal(trips.all().length, 2); // there was nothing in the third one
  assert.deepEqual(window.store.read("trips"), old);
  // Someone deletes one. It does not come back when the map opens again.
  trips.remove(first.id);
  load("trips.js");
  assert.deepEqual(window.trips.all().map((t) => t.id), [second.id]);
  assert.deepEqual(start().all(), []);
});

test("a trail can have many trips, and one of them gets the goals", () => {
  const trips = start(), [a, b, other] = [trips.make("old-loggers", { id: "1", name: "June" }), trips.make("old-loggers", { id: "2" }), trips.make("loyalsock", { id: "3" })];
  for (const trip of [a, b, other]) assert.equal(trips.save(trip), true);
  assert.equal(trips.current("old-loggers").id, "2"); // the newest, until someone opens another one
  trips.choose(a);
  assert.equal(trips.current("old-loggers").id, "1");
  assert.equal(trips.current("loyalsock").id, "3");
  assert.equal(trips.current("black-forest"), null);
  trips.save({ ...trips.get("1"), finished: { date: "2027-06-14", miles: 27.1 } });
  assert.equal(trips.current("old-loggers").id, "2"); // a completed one gets no more goals
  trips.save({ ...trips.get("1"), finished: null });
  assert.equal(trips.current("old-loggers").id, "1");
  trips.remove("1");
  assert.equal(trips.current("old-loggers").id, "2");
  assert.equal(trips.get("1"), null);
});

test("the next trip comes first, and the last completed one", () => {
  const trips = start(), dates = { "1": "", "2": "2027-09-01", "3": "2027-06-12", "4": "" };
  for (const [id, date] of Object.entries(dates)) trips.save(trips.make("old-loggers", { id, date }));
  assert.deepEqual(trips.planned().map((t) => t.id), ["3", "2", "4", "1"]);
  for (const [id, date, trail] of [["5", "2026-05-01", "loyalsock"], ["6", "2027-05-01", "old-loggers"], ["7", "2026-05-01", "old-loggers"]]) trips.save(trips.make(trail, { id, finished: { date, miles: 10 } }));
  assert.deepEqual(trips.completed().map((t) => t.id), ["6", "7", "5"]);
  assert.deepEqual(trips.completed("old-loggers").map((t) => t.id), ["6", "7"]);
  assert.equal(trips.planned().length, 4);
});

test("walked again is a new trip with the same goals, none of them done", () => {
  const trips = start(), first = trips.make("loyalsock", { name: "With the kids", date: "2027-06-12", note: "Rain", back: true, start: { at: [0, 0], mile: 2 }, goals: [goal("a", 9), goal("b", 20)], finished: { date: "2027-06-14", miles: 30 }, review: { stars: 4, text: "Mud" } });
  trips.save(first);
  const next = trips.again(first);
  assert.notEqual(next.id, first.id);
  assert.deepEqual(next.goals.map((g) => [g.mile, g.done]), [[9, false], [20, false]]);
  assert.equal(new Set([...first.goals, ...next.goals].map((g) => g.id)).size, 4);
  assert.deepEqual([next.name, next.date, next.note, next.back, next.start, next.finished, next.review], ["", "", "", true, first.start, null, null]);
  assert.equal(trips.get(next.id), null); // until it is saved
});

test("everyone who watches hears of a change, and that someone is still typing", () => {
  const trips = start(), heard = [];
  trips.watch((typing) => heard.push(typing));
  const trip = trips.make("old-loggers");
  trips.save(trip); trips.save({ ...trip, name: "J" }, true); trips.likeTrail("old-loggers", true); trips.remove(trip.id);
  assert.deepEqual(heard, [false, true, false, false]);
  full = true;
  assert.equal(trips.save(trip), false);
  assert.equal(trips.likeTrail("loyalsock", true), false);
  full = false;
  assert.equal(heard.length, 4); // nothing was kept, so nothing has changed
});

test("trails and places can be favorites", () => {
  const trips = start(), { points } = window.POINT_DATA, camp = points.find((p) => p.layer === "camp"), water = points.find((p) => p.layer === "water");
  trips.likeTrail("loyalsock", true); trips.likeTrail("loyalsock", true); trips.likeTrail("old-loggers", true);
  assert.deepEqual(trips.favorites().trails, ["loyalsock", "old-loggers"]);
  trips.likeTrail("loyalsock", false);
  assert.deepEqual([trips.likesTrail("loyalsock"), trips.likesTrail("old-loggers")], [false, true]);
  trips.likePlace(camp, true); trips.likePlace(water, true); trips.likePlace(camp, true);
  assert.equal(trips.favorites().places.length, 2);
  assert.deepEqual([trips.likesPlace(camp), trips.likesPlace(points[points.indexOf(camp) + 1])], [true, false]);
  trips.likePlace(camp, false);
  assert.deepEqual(trips.favorites().places.map((f) => f.layer), ["water"]);
  assert.deepEqual(trips.favorites().trails, ["old-loggers"]);
});

test("a favorite place is found again after the map's data was built anew", () => {
  const { points } = window.POINT_DATA, camp = points.find((p) => p.layer === "camp" && points.filter((o) => o.layer === "camp" && Math.abs(o.at[0] - p.at[0]) + Math.abs(o.at[1] - p.at[1]) < 0.01).length === 1);
  const saved = (north, layer = "camp") => ({ id: `${layer} moved ${north}`, layer, kind: "Campsite", name: "", at: [camp.at[0], camp.at[1] + north / 111100], date: 1 });
  const trips = start({ favorites: { trails: [], places: [saved(60)] } });
  assert.equal(trips.placeOf(saved(60)), camp);
  assert.equal(trips.likesPlace(camp), true);
  assert.equal(trips.placeOf(saved(140)), null);
  assert.notEqual(trips.placeOf(saved(10, "water")), camp);
  trips.likePlace(camp, false);
  assert.deepEqual(trips.favorites().places, []);
  // Every place has a key of its own, or the star of one would show on another.
  const keys = new Set(points.map((p) => { trips.likePlace(p, true); const [{ id }] = trips.favorites().places; trips.forget(id); return id; }));
  assert.equal(keys.size, points.length);
});
