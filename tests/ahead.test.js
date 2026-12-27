"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { trailOf, routeOf, stopsOf } = require("./load.js");
const { measure, ahead } = globalThis;
const near = (a, b, within, what) => assert.ok(Math.abs(a - b) <= within, `${what ?? ""} ${a} is not within ${within} of ${b}`);

test("the ends of loops meet, and those of other trails do not", () => {
  for (const id of ["old-loggers", "loyalsock", "mason-dixon", "saylor", "tracy-ridge"]) assert.equal(ahead.isLoop(trailOf(id), routeOf(id)), ["old-loggers", "saylor", "tracy-ridge"].includes(id), id);
});

test("a real jump is believed", () => {
  const route = routeOf("old-loggers");
  near(measure.mileAt(route, measure.spotAt(route, 20), 3, true).mile, 20, 0.02);
});

test("the next water is what the trail's own list has", () => {
  const route = routeOf("old-loggers"), stops = stopsOf("old-loggers");
  const found = ahead.water(route, true, 5, stops);
  const listed = stops.filter((s) => s.p.layer === "water" && !s.p.bad && s.mile >= 5);
  assert.ok(found.length >= 3);
  near(found[0].ahead, listed[0].mile - 5, 0.11);
  for (let i = 1; i < found.length; i++) near(found[i].since, found[i].ahead - found[i - 1].ahead, 1e-9);
  assert.ok(found.every((s) => s.up >= 0));
});

test("on a loop the next water and camps go on past mile 0", () => {
  const route = routeOf("old-loggers"), stops = stopsOf("old-loggers"), mile = route.miles - 0.3;
  const found = ahead.water(route, true, mile, stops), camps = ahead.camps(route, true, mile, stops);
  assert.ok(found.length >= 3 && camps.length === 3);
  const wrapped = found.filter((s) => s.mile < 5);
  assert.ok(wrapped.length);
  for (const s of wrapped) near(s.ahead, s.mile + 0.3, 1e-6);
  for (const s of [...found, ...camps]) assert.ok(s.ahead >= 0 && s.ahead < route.miles);
});

test("nothing past a gap outside Pennsylvania is promised", () => {
  const route = routeOf("mason-dixon"), stops = stopsOf("mason-dixon"), leg = route.legs[0];
  const found = ahead.next(route, false, leg.to - 0.5, stops);
  assert.ok(found.every((s) => s.mile <= leg.to + 1e-6));
  near(ahead.leaves(route, leg.to - 0.5), 0.5, 1e-6);
  assert.equal(ahead.leaves(route, route.miles - 1), null);
});

test("polluted water is never offered, on any trail", () => {
  for (const { id } of TRAIL_DATA.trails) {
    const route = routeOf(id), loop = ahead.isLoop(trailOf(id), route), stops = stopsOf(id);
    for (let mile = 0; mile < route.miles; mile += 2) for (const s of ahead.water(route, loop, mile, stops)) assert.ok(!s.p.bad);
  }
});

test("water close together is one stop, the best one", () => {
  const water = (mile, rate) => ({ mile, p: { layer: "water", rate } });
  assert.deepEqual(ahead.merge([water(1, 1), water(1.05, 4), water(1.09, 2), water(1.2, 1)]).map((s) => [s.mile, s.p.rate]), [[1.05, 4], [1.2, 1]]);
  assert.equal(ahead.merge([water(1, 1), water(1.05, undefined)])[0].p.rate, undefined, "an unrated spring beats a trickle");
});

test("a reliable source is added when the next three are not", () => {
  const route = { legs: [{ from: 0, to: 20, line: [[-77, 41], [-77, 41.29]], reach: [0, 32219], heights: Array(200).fill(1000) }], miles: 20 };
  const stops = [1, 2, 3, 9].map((mile) => ({ mile, p: { layer: "water", rate: mile === 9 ? 4 : 1 } }));
  assert.deepEqual(ahead.water(route, false, 0.5, stops).map((s) => s.mile), [1, 2, 3, 9]);
});

test("a reversed trail has the same water at mirrored miles", () => {
  const there = routeOf("loyalsock"), back = routeOf("loyalsock", true);
  const a = ahead.next(there, false, 20, stopsOf("loyalsock"))[0], b = ahead.next(back, false, there.miles - a.mile - 0.01, stopsOf("loyalsock", true))[0];
  near(b.mile, there.miles - a.mile, 1e-6);
});

test("a day agrees with the trail page, also past mile 0", () => {
  const route = routeOf("old-loggers"), stops = stopsOf("old-loggers");
  const day = ahead.day(route, true, 4, 12, stops), g = measure.ground(route, 4, 12);
  near(day.miles, 8, 1e-9); near(day.up, g.up, 1e-9); near(day.hours, 4 + g.up / 2000, 1e-9);
  near(day.dry, measure.gap(route, ahead.merge(stops.filter((s) => s.p.layer === "water" && !s.p.bad)).map((s) => s.mile), 4, 12).miles, 0.05);
  const over = ahead.day(route, true, route.miles - 3, 4, stops);
  near(over.miles, 7, 1e-9);
  assert.ok(over.dry > 0 && over.dry < 7 && over.last.before >= 0);
});

test("goals are in walking order from the start of the trip", () => {
  const route = routeOf("old-loggers");
  assert.deepEqual(ahead.inOrder(route, true, 20, [{ mile: 5 }, { mile: 25 }, { mile: 12 }]).map((g) => g.mile), [25, 5, 12]);
});

test("one bad reading does not raise the alarm, and a poor signal counts for less", () => {
  const off = ahead.strays();
  assert.equal(off(200, 10), false);
  assert.equal(off(20, 10), false);
  for (const want of [false, false, true]) assert.equal(off(200, 10), want);
  assert.equal(off(20, 10), true);
  assert.equal(off(20, 10), false);
  for (let i = 0; i < 5; i++) assert.equal(off(200, 300), false);
});

test("walking backward is noticed, also over mile 0, and going forward is not", () => {
  const route = routeOf("old-loggers"), forward = ahead.wayCheck(), backward = ahead.wayCheck();
  for (let i = 0; i < 20; i++) {
    assert.equal(forward(route, true, ahead.circle(0) + ((route.miles - 0.5 + i * 0.05) % route.miles)), false);
    if (backward(route, true, (route.miles + 0.1 - i * 0.05) % route.miles)) return assert.ok(i >= 4);
  }
  assert.fail("never noticed");
});

test("the compass", () => {
  near(ahead.facing(0, 0, 0), 0, 1e-9); near(ahead.facing(90, 0, 0), 270, 1e-9); near(ahead.facing(270, 0, 0), 90, 1e-9);
  // Tipped toward its owner, or held upright, a phone still faces the same way.
  for (const tip of [30, 60, 89, 100]) near(ahead.facing(300, tip, 0), 60, 1e-6, `tipped ${tip}`);
  // On its side: the screen's top is what was the right or left edge.
  near(ahead.facing(0, 0, 0, 90), 90, 1e-9); near(ahead.facing(0, 0, 0, 270), 270, 1e-9);
  assert.equal(ahead.compass({ webkitCompassHeading: 350, webkitCompassAccuracy: 10 }, 90), 80);
  assert.equal(ahead.compass({ webkitCompassHeading: 350, webkitCompassAccuracy: -1 }), null);
  assert.equal(ahead.compass({ absolute: false, alpha: 20, beta: 0, gamma: 0 }), null, "an angle from no fixed start is not a heading");
  near(ahead.compass({ absolute: true, alpha: 20, beta: 0, gamma: 0 }), 340, 1e-9);
  near(ahead.declination([-80.5, 39.7]), -8.8, 0.15); near(ahead.declination([-74.8, 42]), -12.3, 0.15);
  near(ahead.toward(350, 10, 0.5), 0, 1e-9);
});
