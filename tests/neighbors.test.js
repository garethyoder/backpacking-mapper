"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { load, trailOf, routeOf } = require("./load.js");
load("data/sides.js", "data/guide.js", "data/towns.js", "data/popularity.js");
const home = JSON.stringify([TRAIL_DATA.trails, TRAIL_DATA.roads.length, GUIDE.trails, POINT_DATA.points.length]), first = TRAIL_DATA.trails.length, own = SIDE_DATA.sides.length, places = POINT_DATA.points.length;
const land = PROFILE_DATA.names.length, roads = TRAIL_DATA.roads.length, before = Object.fromEntries(TRAIL_DATA.trails.map((t) => [t.id, JSON.stringify(PROFILE_DATA.trails[t.id].land)]));
for (const state of ["pa", "ny", "nj", "md", "wv", "oh", "links"]) load(`data/near-${state}.js`);
load("join.js", "blaze.js", "ask.js");
const fresh = TRAIL_DATA.trails.slice(first), ids = TRAIL_DATA.trails.map((t) => t.id);

test("the trails of other states leave Pennsylvania's as they were", () => {
  assert.equal(JSON.stringify([TRAIL_DATA.trails.slice(0, first), roads, Object.fromEntries(Object.entries(GUIDE.trails).slice(0, first)), places]), home);
  for (const [id, old] of Object.entries(before)) assert.equal(JSON.stringify(PROFILE_DATA.trails[id].land), old);
  assert.equal(new Set(ids).size, ids.length);
});

test("every new trail has a line, heights, land, roads and a page that fit together", () => {
  assert.ok(fresh.length > 40);
  for (const t of fresh) {
    const { feet, land: strips, meets } = PROFILE_DATA.trails[t.id], route = routeOf(t.id), guide = GUIDE.trails[t.id];
    assert.equal(feet.length, t.legs.length, t.id);
    assert.ok(t.states.length && t.states.every((s) => STATES[s] && s !== "PA"), t.id);
    assert.ok(Math.abs(route.miles - t.mapped) < 0.2 && t.mapped > 5, `${t.id} ${route.miles}`);
    for (const leg of route.legs) for (const height of leg.heights) assert.ok(height > -30 && height < 5500, `${t.id} ${height}`);
    for (const [from, to, camp, name] of strips) assert.ok(from <= to && to <= route.miles + 0.1 && /^(yes|limited|ask|no)$/.test(camp) && typeof PROFILE_DATA.names[name] === "string", t.id);
    for (const [from, to, road] of t.roads) assert.ok(from < to && to <= route.miles + 0.1 && road >= roads && TRAIL_DATA.roads[road], t.id);
    for (const [other] of meets) assert.ok(trailOf(other) && other !== t.id, `${t.id} meets ${other}`);
    assert.ok(guide.way.go && guide.camp && guide.start && guide.end, t.id);
    assert.ok(!t.link || /^https?:/.test(t.link), t.id);
    // Each piece starts near where the one before ended, or a gap is told.
    for (let i = 1; i < t.legs.length; i++) assert.ok(t.between[i - 1] !== undefined, t.id);
  }
  assert.ok(land < PROFILE_DATA.names.length);
});

test("side trails say what they branch off, and lines are in the states of the map", () => {
  const added = SIDE_DATA.sides.slice(own), via = added.filter((s) => s.via);
  assert.ok(added.length > 300 && via.length > 50, `${added.length} ${via.length}`);
  for (const s of added) {
    assert.ok(s.lines.length && s.meets.length && s.meets.every(([id]) => trailOf(id)), s.name);
    if (s.via) assert.ok(s.meets.every((m) => m.length === 1), s.name);
    if (s.blaze) assert.doesNotThrow(() => blazes.say(s.blaze));
    for (const line of s.lines) for (const [x, y] of line) assert.ok(x > -85 && x < -71.5 && y > 37 && y < 45.2, s.name);
  }
  assert.ok(via.some((s) => trailOf(s.meets[0][0]).states === undefined), "none in Pennsylvania");
});

test("places near the new trails have miles that are on them", () => {
  for (const p of POINT_DATA.points.slice(places)) for (const [id, metres, mile] of p.near) assert.ok(trailOf(id) && metres >= 0 && (mile === null || (mile >= 0 && mile <= routeOf(id).miles + 0.1)), `${p.name} ${id}`);
  // A build without the stream maps is only for trying things.
  for (const t of fresh.filter((t) => t.mapped > 15)) assert.ok(POINT_DATA.points.some((p) => p.drains && p.near.some(([id]) => id === t.id)), `${t.id} has no streams`);
  for (const layer of ["water", "camp", "parking", "vista"]) assert.ok(POINT_DATA.points.slice(places).some((p) => p.layer === layer), layer);
});

test("a question can name a state", () => {
  const found = (question) => { const { rows, unknown, close } = ask.answer(question, ids, { walked: new Set(), favorites: new Set() }); return { trails: rows.map((r) => trailOf(r.id)), unknown, close }; };
  for (const [question, state] of [["trails in New York", "NY"], ["new york", "NY"], ["a loop in West Virginia", "WV"], ["under 30 miles in Maryland", "MD"], ["ohio loops", "OH"], ["in NJ", "NJ"], ["trails in Delaware", "DE"]]) {
    const { trails, unknown, close } = found(question);
    assert.ok(trails.length && !close && !unknown.length && trails.every((t) => t.states?.includes(state)), `${question}: ${trails.map((t) => t.id)} ${unknown}`);
  }
  for (const question of ["loops in Pennsylvania", "a flat trail in eastern PA", "in western pennsylvania"]) { const { trails } = found(question); assert.ok(trails.length && trails.every((t) => !t.states), question); }
  assert.ok(found("Delaware Water Gap").trails.some((t) => t.id === "appalachian"));
  assert.ok(found("near New York").trails.length > 1);
  assert.ok(found("western New York").unknown.length);
  for (const example of ask.EXAMPLES) { const { trails, unknown, close } = found(example); assert.ok(trails.length > 1 && !unknown.length && !close, example); }
  for (const { id, name } of fresh) assert.ok(found(name).trails.some((t) => t.id === id), name);
});
