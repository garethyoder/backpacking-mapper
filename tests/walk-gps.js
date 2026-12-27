"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { trailOf, routeOf } = require("./load.js");
const { measure, ahead } = globalThis;

// A walk along every trail with a poor signal. It is slow, so three files each do a third.
module.exports = (part) => test(`with the last mile known, readings 20 metres off do not make the mile jump (part ${part + 1})`, () => {
  let without = 0, withLast = 0;
  for (const { id } of TRAIL_DATA.trails.filter((_, i) => i % 3 === part)) {
    const route = routeOf(id), loop = ahead.isLoop(trailOf(id), route);
    const apart = (a, b) => { const d = Math.abs(a - b); return loop ? Math.min(d, route.miles - d) : d; };
    let last = 0.5;
    for (let mile = 0.5, i = 0; mile < route.miles - 0.1; mile += 0.02, i++) {
      const [lon, lat] = measure.spotAt(route, mile), spot = [lon + 0.00024 * Math.sin(i * 2.4), lat + 0.00018 * Math.cos(i * 2.4)];
      if (apart(measure.mileAt(route, spot).mile, mile) > 0.3) without++;
      last = measure.mileAt(route, spot, last, loop).mile;
      if (apart(last, mile) > 0.3) withLast++;
    }
  }
  console.log(`jumps without the last mile: ${without}, with it: ${withLast}`);
  assert.equal(withLast, 0);
});
