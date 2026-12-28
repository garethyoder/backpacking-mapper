"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { load, routeOf, stopsOf } = require("./load.js");
load("highlights.js");
const { find, climbs, carries, words, at } = highlights;
const hill = (...heights) => ({ miles: (heights.length - 1) / 10, legs: [{ from: 0, to: (heights.length - 1) / 10, heights }] }); // a height every tenth of a mile
const line = (from, to, steps) => Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);

test("a climb is only its steep part, and gentle or short ones do not count", () => {
  const route = hill(...line(1000, 1100, 20), ...line(1100, 1900, 10).slice(1), ...line(1900, 1950, 20).slice(1));
  const [one, more] = climbs(route, 0, route.miles, 3);
  assert.equal(more, undefined);
  assert.ok(Math.abs(one.from - 2) < 1e-6 && Math.abs(one.to - 3) < 1e-6);
  assert.equal(Math.round(one.up), 800);
  assert.deepEqual(climbs(hill(...line(1000, 2000, 50)), 0, 5, 3), []);
  assert.deepEqual(climbs(hill(...line(1000, 1400, 5)), 0, 0.5, 3), []);
  assert.deepEqual(climbs(hill(...line(1900, 1100, 10)), 0, 1, 3), []); // downhill
});

test("water carries count the start and the end, and stop at a gap in the trail", () => {
  const legs = [{ from: 0, to: 20 }, { from: 20, to: 40 }];
  assert.deepEqual(carries({ legs }, [6, 9, 18, 22], 0, 40, 9).map((c) => [c.from, c.to]), [[22, 40], [9, 18], [0, 6]]);
  assert.deepEqual(carries({ legs }, [6, 9, 18, 22], 0, 40, 1).length, 1);
});

test("every trail gets a few highlights, inside it, in order and with room between them", () => {
  for (const { id } of TRAIL_DATA.trails) for (const back of [false, true]) {
    const route = routeOf(id, back), pace = 0.16 * Math.max(1, Math.sqrt(route.miles / 27)), stops = stopsOf(id, back);
    const all = find({ route, from: 0, to: route.miles, pace, roads: [], water: stops.filter((s) => s.p.layer === "water" && !s.p.bad && s.p.rate !== 1).map((s) => s.mile), stops: stops.filter((s) => ["vista", "waterfall", "landmark"].includes(s.p.layer)) });
    assert.ok(all.length <= 14 && all.length <= Math.max(6, route.miles / pace / 14 + 1), `${id} has ${all.length}`);
    all.forEach((one, i) => {
      assert.ok(one.from >= 0 && one.to <= route.miles + 0.01 && (!i || one.from >= all[i - 1].from));
      if (one.kind === "sight") for (const other of all) if (other !== one) assert.ok(Math.abs(other.from - one.from) >= 8 * pace - 1e-6);
      for (const text of words(one)) assert.ok(text && !/undefined|NaN/.test(text));
    });
    for (let m = 0; m < route.miles; m += 0.25) assert.ok(at(all, m, pace).length <= 2);
  }
});
