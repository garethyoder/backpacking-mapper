"use strict";
// What lies ahead of someone on a trail: the next water and camps, the days of a trip, and which way they face.
// Nothing here touches the page, the map or the phone, so that all of it can be tested on its own.
window.ahead = (() => {
  const { ground, gap, heightAt, metresBetween, spotAt } = window.measure;
  const HERE = 0.03; // miles: anything this close counts as being here, not as behind
  const OFF = 75; // metres: the mapped line and the phone can each be wrong by this much under trees

  // Where the ends of a trail meet, what is ahead goes on past mile 0.
  const isLoop = (trail, route) => trail.kind !== "Point to point" && metresBetween(spotAt(route, 0), spotAt(route, route.miles)) < 150;

  const legOf = (route, mile) => route.legs.find((leg) => mile <= leg.to) ?? route.legs[route.legs.length - 1];

  // Miles from one mile to another in walking order. Behind is negative, except on a loop, where all of it is ahead.
  function distance(route, loop, from, to) {
    const far = to - from;
    return loop && far < -HERE ? far + route.miles : far;
  }

  // Walking from one mile to another, as stretches that do not run past the end of the trail.
  const spans = (route, loop, from, to) => (loop && to < from ? [[from, route.miles], [0, to]].filter(([a, b]) => b > a) : [[from, to]]);
  function climb(route, loop, from, to) {
    const all = { miles: 0, up: 0, down: 0 };
    for (const [a, b] of spans(route, loop, from, to)) {
      if (b <= a) continue;
      const g = ground(route, a, b);
      for (const k of ["miles", "up", "down"]) all[k] += g[k];
    }
    return all;
  }
  // 2 miles an hour, plus 30 minutes for each 1,000 feet up.
  const hours = ({ miles, up }) => miles / 2 + up / 2000;

  // Water that is a few steps apart is one place to fill up. Keep the best of it.
  const trust = (stop) => stop.p.rate ?? 2.5; // a spring or tap with no rating comes after a reliable stream
  function merge(stops, within = 0.1) {
    const out = [];
    let first = -Infinity;
    for (const stop of stops) {
      if (stop.mile - first > within) { out.push(stop); first = stop.mile; }
      else if (trust(stop) > trust(out[out.length - 1])) out[out.length - 1] = stop;
    }
    return out;
  }

  // The stops ahead in walking order, each with how far it is. Where the trail leaves Pennsylvania, the map ends:
  // miles across such a gap would be wrong, so nothing past it is listed.
  function next(route, loop, mile, stops) {
    const end = loop ? Infinity : legOf(route, mile).to;
    return stops.map((s) => ({ ...s, ahead: distance(route, loop, mile, s.mile) }))
      .filter((s) => s.ahead >= -HERE && (loop || s.mile <= end + 1e-6))
      .map((s) => ({ ...s, ahead: Math.max(0, s.ahead) }))
      .sort((a, b) => a.ahead - b.ahead);
  }
  // How far it is to where the mapped part ends, if that is not the end of the trail.
  const leaves = (route, mile) => { const { to } = legOf(route, mile); return to < route.miles - 1e-6 ? to - mile : null; };

  // The next few places with clean water, and the miles from each to the one after it.
  // If none of them is reliable, the next one that is comes last.
  function water(route, loop, mile, stops, count = 3) {
    const clean = next(route, loop, mile, merge(stops.filter((s) => s.p.layer === "water" && !s.p.bad)));
    const some = clean.slice(0, count);
    if (!some.some((s) => s.p.rate >= 3)) { const sure = clean.find((s) => s.p.rate >= 3); if (sure) some.push(sure); }
    return some.map((s, i) => ({ ...s, since: s.ahead - (i ? some[i - 1].ahead : 0), ...climbTo(route, loop, mile, s) }));
  }
  const climbTo = (route, loop, mile, s) => ({ up: climb(route, loop, mile, loop ? (mile + s.ahead) % route.miles : mile + s.ahead).up });
  const camps = (route, loop, mile, stops, count = 3) => next(route, loop, mile, stops.filter((s) => ["shelter", "camp"].includes(s.p.layer))).slice(0, count)
    .map((s) => ({ ...s, ...climbTo(route, loop, mile, s) }));

  // One day's walk: how hard it is, and where its water is.
  function day(route, loop, from, to, stops) {
    const parts = spans(route, loop, from, to), within = (s) => parts.some(([a, b]) => s.mile >= a - HERE && s.mile <= b + HERE);
    const total = climb(route, loop, from, to), far = distance(route, loop, from, to);
    const clean = merge(stops.filter((s) => s.p.layer === "water" && !s.p.bad && within(s)));
    // Miles from the start of the day, so that a day that passes mile 0 is one piece.
    const along = clean.map((s) => Math.max(0, distance(route, loop, from, s.mile))).sort((a, b) => a - b);
    let last = 0, dry = 0;
    if (loop || route.legs.length === 1) for (const at of [...along, far]) { dry = Math.max(dry, at - last); last = at; }
    else dry = gap(route, clean.map((s) => s.mile), from, to).miles;
    const sure = clean.filter((s) => s.p.rate >= 3).map((s) => ({ ...s, before: far - Math.max(0, distance(route, loop, from, s.mile)) })).sort((a, b) => a.before - b.before)[0] ?? null;
    return { ...total, hours: hours(total), water: clean.length, dry, last: sure };
  }

  // A distance to read at a glance.
  const far = (miles) => (miles < HERE ? "Here" : miles < 0.19 ? `${Math.max(50, Math.round((miles * 5280) / 50) * 50)} ft` : `${miles.toFixed(1)} mi`);
  const time = (hours) => { const quarters = Math.max(1, Math.round(hours * 4)), whole = quarters >> 2, rest = (quarters % 4) * 15; return [whole && `${whole} h`, rest && `${rest} min`].filter(Boolean).join(" "); };

  // Put the goals of a trip in the order they are reached from its start.
  const inOrder = (route, loop, start, goals) => goals.map((g) => ({ ...g, far: distance(route, loop, start, g.mile) })).sort((a, b) => a.far - b.far);

  // Says when someone has left the trail. One bad reading under trees is not enough, and neither is one good one
  // to say that they are back.
  function strays() {
    let out = 0, back = 0, off = false;
    return (metres, accuracy) => {
      if (metres > Math.max(OFF, accuracy)) { out++; back = 0; } else { back++; out = 0; }
      if (out >= 3) off = true;
      if (back >= 2) off = false;
      return off;
    };
  }

  // Says when the miles have been running backward for a while.
  function wayCheck(least = 0.2) {
    let last = null, sum = 0, top = 0;
    const check = (route, loop, mile) => {
      if (last !== null) {
        let step = mile - last;
        if (loop && Math.abs(step) > route.miles / 2) step -= Math.sign(step) * route.miles;
        sum += step;
        top = Math.max(top, sum);
      }
      last = mile;
      return top - sum >= least;
    };
    check.reset = () => { last = null; sum = top = 0; };
    // Off the trail, the miles say nothing about the way someone walks.
    check.pause = () => { last = null; };
    return check;
  }

  // ---------- compass ----------
  const RAD = Math.PI / 180, circle = (deg) => ((deg % 360) + 360) % 360;
  // Which way the top of the screen points, by a phone that gives its three angles to the ground. It follows the
  // right edge of the screen, because that one stays level however far the phone is tipped toward its owner.
  function facing(alpha, beta, gamma, screen = 0) {
    const [a, b, g] = [alpha, beta, gamma].map((v) => v * RAD), [sa, ca, sb, cb, sg, cg] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(g), Math.cos(g)];
    const x = [ca * cg - sa * sb * sg, cg * sa + ca * sb * sg], y = [-cb * sa, ca * cb], s = screen * RAD;
    const right = [0, 1].map((d) => x[d] * Math.cos(s) - y[d] * Math.sin(s));
    return circle(Math.atan2(right[0], right[1]) / RAD - 90);
  }
  // What to add to a compass to get true north. Fitted to the World Magnetic Model for 2027, from Ohio to Long Island;
  // it is within 0.1 degree of it there, and changes by less than 0.3 until 2030.
  const declination = ([lon, lat]) => { const x = lon + 78, y = lat - 41; return -10.481 - 0.5562 * x - 0.1556 * y + 0.0128 * x * x - 0.0034 * x * y - 0.0048 * y * y; };
  // The compass heading in one event from the phone, or null. iPhones give it outright, others through angles.
  function compass(event, screen = 0) {
    if (Number.isFinite(event.webkitCompassHeading)) return event.webkitCompassAccuracy < 0 ? null : circle(event.webkitCompassHeading + screen);
    if (!event.absolute || event.alpha === null || event.alpha === undefined) return null;
    return facing(event.alpha, event.beta ?? 0, event.gamma ?? 0, screen);
  }
  const turnFrom = (a, b) => ((((b - a) % 360) + 540) % 360) - 180; // the short way around
  const toward = (a, b, part) => circle(a + turnFrom(a, b) * part);

  return { HERE, OFF, isLoop, distance, climb, hours, merge, next, leaves, water, camps, day, far, time, inOrder, strays, wayCheck, facing, declination, compass, turnFrom, toward, circle };
})();
