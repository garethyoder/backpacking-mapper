"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { trailOf, routeOf } = require("./load.js");
const { measure, ahead } = globalThis;

test("a walk along any trail gives miles that only go up", () => {
  for (const { id } of TRAIL_DATA.trails) for (const back of [false, true]) {
    const route = routeOf(id, back), loop = ahead.isLoop(trailOf(id), route);
    let last = 0.02;
    for (let mile = 0.05; mile < route.miles - 0.05; mile += 0.05) {
      const found = measure.mileAt(route, measure.spotAt(route, mile), last, loop);
      assert.ok(Math.abs(found.mile - mile) <= 0.06, `${id} ${back ? "backward " : ""}${found.mile} is not ${mile}`);
      last = found.mile;
    }
  }
});
