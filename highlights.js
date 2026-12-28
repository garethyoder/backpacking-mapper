"use strict";
// What a hiker should know about a trail before anything else: the steepest climbs, the longest walks between water, the
// longest road walk, and the best known sights. The flyover shows them on the way. Nothing here touches the page or the map.
window.highlights = (() => {
  const { clamp } = window.measure;
  const STEEP = 400; // feet up in a mile: a climb goes on for as long as it is steeper than this
  const CLIMB = 500; // feet: a shorter climb is not worth a word
  const DRY = 5, ROAD = 2; // miles: the same for a walk between water, and for one along roads
  const EVERY = 14; // seconds of flight for each highlight, so that there are never too many
  const REST = 8; // seconds between a sight and anything else
  const n = (v) => Math.round(v).toLocaleString("en-US"), mi = (v) => String(Math.round(v * 10) / 10);

  // The steepest climbs, best first. Each is the part of the way that gains the most over a steady slope of STEEP.
  function climbs({ legs }, from, to, most) {
    const found = [];
    for (const { from: start, to: end, heights } of legs) {
      const size = heights.length - 1, per = (end - start) / size;
      const look = (first, last) => {
        let best = null, sum = 0, a = first;
        for (let i = first + 1; i <= last; i++) {
          if (sum <= 0) { sum = 0; a = i - 1; }
          sum += heights[i] - heights[i - 1] - STEEP * per;
          if (sum > (best?.sum ?? 0)) best = { sum, a, b: i };
        }
        if (!best) return;
        const up = heights[best.b] - heights[best.a], miles = (best.b - best.a) * per;
        if (up < CLIMB) return; // what is left on either side is less than this one
        found.push({ kind: "climb", from: start + best.a * per, to: start + best.b * per, up, miles, sum: best.sum });
        look(first, best.a);
        look(best.b, last);
      };
      const first = Math.max(0, Math.ceil((from - start) / per)), last = Math.min(size, Math.floor((to - start) / per));
      if (last > first) look(first, last);
    }
    return found.sort((a, b) => b.sum - a.sum).slice(0, most);
  }

  // The longest walks from one of some miles to the next, best first. The start, the end and the edges of a gap count too.
  function carries({ legs }, water, from, to, most) {
    const found = [];
    for (const leg of legs) {
      const a = Math.max(from, leg.from), b = Math.min(to, leg.to);
      if (a >= b) continue;
      const stops = [a, ...water.filter((m) => m > a && m < b).sort((p, q) => p - q), b];
      for (let i = 1; i < stops.length; i++) if (stops[i] - stops[i - 1] >= DRY) found.push({ kind: "dry", from: stops[i - 1], to: stops[i], miles: stops[i] - stops[i - 1], last: i === stops.length - 1 });
    }
    return found.sort((p, q) => q.miles - p.miles).slice(0, most);
  }

  // A few sights, spread along the way. No source says which are popular, so a place that has a name comes first.
  function sights(stops, taken, from, to, apart, most) {
    const worth = ({ p }) => (p.name ? 2 : 0) + (p.layer === "waterfall" || p.kind === "Lookout tower" ? 1.5 : p.layer === "vista" ? 1 : 0);
    const left = stops.filter(({ p, mile, metres }) => mile >= from && mile <= to && metres <= 200 && (p.layer !== "landmark" || (p.name && !["Historic site", "Landmark"].includes(p.kind))));
    const picked = [], miles = [...taken];
    while (left.length && picked.length < most) {
      let best = null;
      for (const s of left) {
        const far = Math.min(to - from, ...miles.map((m) => Math.abs(m - s.mile)));
        if (far < apart) continue;
        const score = worth(s) + (3 * far) / (to - from);
        if (!best || score > best.score) best = { s, score };
      }
      if (!best) break;
      picked.push({ kind: "sight", from: best.s.mile, to: best.s.mile, p: best.s.p });
      miles.push(best.s.mile);
      left.splice(left.indexOf(best.s), 1);
    }
    return picked;
  }

  // `pace` is how many miles the flight covers in a second. `water` leaves out what is polluted or only a trickle.
  function find({ route, from, to, water, roads, stops, pace }) {
    const room = clamp(Math.round((to - from) / pace / EVERY), 3, 14);
    const warnings = [
      ...climbs(route, from, to, clamp(Math.round(room / 4), 1, 3)),
      ...carries(route, water, from, to, room > 6 ? 2 : 1),
      ...roads.filter((r) => r.to - r.from >= ROAD).sort((a, b) => b.to - b.from - (a.to - a.from)).slice(0, 1).map((r) => ({ kind: "road", from: r.from, to: r.to, miles: r.to - r.from })),
    ];
    const seen = sights(stops, warnings.map((w) => w.from), from, to, REST * pace, Math.max(1, room - warnings.length));
    return [...warnings, ...seen].sort((a, b) => a.from - b.from);
  }

  // What to say about one: a few words, and one line more.
  function words(one) {
    if (one.kind === "climb") return [`Steep climb: ${n(Math.round(one.up / 10) * 10)} ft`, `In ${mi(one.miles)} ${mi(one.miles) === "1" ? "mile" : "miles"}, up to mile ${mi(one.to)}`];
    if (one.kind === "dry") return [`Long water carry: ${mi(one.miles)} miles`, one.last ? "At best trickles from here to the end" : `At best trickles until mile ${mi(one.to)}`];
    if (one.kind === "road") return [`Long road walk: ${mi(one.miles)} miles`, `Until mile ${mi(one.to)}`];
    return [one.p.name || one.p.kind, one.p.name && one.p.name !== one.p.kind ? `${one.p.kind}, mile ${mi(one.from)}` : `Mile ${mi(one.from)}`];
  }

  // What is worth showing at a mile: from a moment before it comes until a few seconds after. Never more than two.
  const at = (all, mile, pace) => all.filter((one) => mile >= one.from - 1.5 * pace && mile <= one.from + 6 * pace).slice(-2);
  return { find, climbs, carries, words, at };
})();
