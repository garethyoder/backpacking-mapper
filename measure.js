"use strict";
// Miles, heights and gaps along a trail's main route. Nothing here touches the page or the map.
window.measure = (() => {
  // Metres per degree at 41 N, treating the ground as flat, as in scripts/common.py.
  const KY = 111100, wide = (lat) => 111320 * Math.cos((lat * Math.PI) / 180); // metres in a degree north, and in one east
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

  // A route is one leg, or several where it leaves Pennsylvania. Miles run on from one leg to the next.
  // Walked backward, it starts from the other end.
  function route(trail, feet, backward = false) {
    let end = 0;
    const KX = wide(trail.north ?? 41); // as the scripts measured it, so that the miles of the places fit
    const turn = (list) => (backward ? [...list].reverse() : list);
    const legs = turn(trail.legs.map((miles, i) => {
      let height = 0;
      return { miles, line: turn(trail.lines[i]), heights: turn(feet[i].map((change) => (height += change))) };
    })).map(({ miles, line, heights }) => {
      const reach = [0], from = end;
      for (let n = 1; n < line.length; n++) reach.push(reach[n - 1] + Math.hypot((line[n][0] - line[n - 1][0]) * KX, (line[n][1] - line[n - 1][1]) * KY));
      end += miles;
      return { from, to: end, line, reach, heights };
    });
    return { legs, miles: end, KX };
  }

  const legAt = ({ legs }, mile) => legs.find((leg) => mile <= leg.to) ?? legs[legs.length - 1];
  const share = (leg, mile) => clamp((mile - leg.from) / (leg.to - leg.from), 0, 1);

  function heightAt(route, mile) {
    const leg = legAt(route, mile), { heights } = leg;
    const k = share(leg, mile) * (heights.length - 1), i = Math.min(Math.floor(k), heights.length - 2);
    return heights[i] + (heights[i + 1] - heights[i]) * (k - i);
  }

  function spotAt(route, mile) {
    const leg = legAt(route, mile), { line, reach } = leg, want = share(leg, mile) * reach[reach.length - 1];
    let low = 0, high = reach.length - 1;
    while (high - low > 1) { const mid = (low + high) >> 1; if (reach[mid] <= want) low = mid; else high = mid; }
    const k = (want - reach[low]) / (reach[high] - reach[low] || 1);
    return [0, 1].map((d) => line[low][d] + (line[high][d] - line[low][d]) * k);
  }

  // The mile closest to a place, and how many metres away it is. Some trails come back close to themselves, or walk
  // the same path twice. There, `near`, the mile someone was at a moment ago, decides which of the two it is.
  function mileAt({ legs, miles, KX = wide(41) }, [lon, lat], near = null, loop = false) {
    let best = { metres: Infinity, mile: 0 }, least = Infinity;
    const jump = (mile) => {
      if (near === null) return 0;
      const far = Math.abs(mile - near);
      return Math.min(60, 40 * (loop ? Math.min(far, miles - far) : far));
    };
    for (const { from, to, line, reach } of legs) {
      for (let n = 1; n < line.length; n++) {
        const ax = (line[n - 1][0] - lon) * KX, ay = (line[n - 1][1] - lat) * KY;
        const dx = (line[n][0] - line[n - 1][0]) * KX, dy = (line[n][1] - line[n - 1][1]) * KY;
        const k = clamp(-(ax * dx + ay * dy) / (dx * dx + dy * dy || 1), 0, 1), metres = Math.hypot(ax + k * dx, ay + k * dy);
        if (metres >= least) continue;
        const mile = from + ((to - from) * (reach[n - 1] + k * (reach[n] - reach[n - 1]))) / reach[reach.length - 1], cost = metres + jump(mile);
        if (cost < least) { least = cost; best = { metres, mile }; }
      }
    }
    return best;
  }

  // The closest place on any of some lines, and how many metres away it is.
  function nearest(lines, [lon, lat]) {
    const KX = wide(lat);
    let best = { metres: Infinity, spot: null };
    for (const line of lines) {
      for (let n = 1; n < line.length; n++) {
        const ax = (line[n - 1][0] - lon) * KX, ay = (line[n - 1][1] - lat) * KY;
        const dx = (line[n][0] - line[n - 1][0]) * KX, dy = (line[n][1] - line[n - 1][1]) * KY;
        const k = clamp(-(ax * dx + ay * dy) / (dx * dx + dy * dy || 1), 0, 1), metres = Math.hypot(ax + k * dx, ay + k * dy);
        if (metres < best.metres) best = { metres, spot: [0, 1].map((d) => line[n - 1][d] + k * (line[n][d] - line[n - 1][d])) };
      }
    }
    return best;
  }
  const metresBetween = (a, b) => Math.hypot((a[0] - b[0]) * wide(a[1]), (a[1] - b[1]) * KY);
  // Which way one place lies from another: 0 is north, 90 is east.
  const bearing = (a, b) => ((Math.atan2((b[0] - a[0]) * wide(a[1]), (b[1] - a[1]) * KY) * 180) / Math.PI + 360) % 360;

  // The part of the route between two miles, as one line for each leg it touches.
  const between = (route, from, to) => route.legs.filter((leg) => leg.to > from && leg.from < to).map((leg) => {
    const a = Math.max(from, leg.from), b = Math.min(to, leg.to), length = leg.reach[leg.reach.length - 1];
    const inside = leg.line.filter((_, n) => { const mile = leg.from + ((leg.to - leg.from) * leg.reach[n]) / length; return mile > a && mile < b; });
    return [spotAt({ legs: [leg] }, a), ...inside, spotAt({ legs: [leg] }, b)];
  });

  // Feet climbed and dropped. Rises and dips under 30 feet are ignored: they are mostly noise in the height data.
  // The turning points are the same from either end, so walking the other way swaps the two numbers.
  function climb(heights, least = 30) {
    const turns = [heights[0]];
    let low = heights[0], high = heights[0], going = 0;
    for (const h of heights) {
      if (going >= 0 && high - h >= least) { turns.push(high); going = -1; low = high = h; }
      else if (going <= 0 && h - low >= least) { turns.push(low); going = 1; low = high = h; }
      low = Math.min(low, h); high = Math.max(high, h);
    }
    if (going) turns.push(going > 0 ? high : low);
    turns.push(heights[heights.length - 1]);
    let up = 0, down = 0;
    for (let n = 1; n < turns.length; n++) { const change = turns[n] - turns[n - 1]; if (change > 0) up += change; else down -= change; }
    return { up, down };
  }

  function ground({ legs }, from, to) {
    const found = { miles: to - from, up: 0, down: 0, low: Infinity, high: -Infinity };
    for (const leg of legs) {
      if (leg.to <= from || leg.from >= to) continue;
      const at = (mile) => Math.round(share(leg, mile) * (leg.heights.length - 1));
      const heights = leg.heights.slice(at(from), at(to) + 1), { up, down } = climb(heights);
      found.up += up;
      found.down += down;
      for (const h of heights) { found.low = Math.min(found.low, h); found.high = Math.max(found.high, h); }
    }
    return found;
  }

  // The longest walk between two of the given miles, counting the ends of the stretch and of each leg.
  function gap({ legs }, miles, from, to) {
    let best = { miles: 0, from };
    for (const leg of legs) {
      const a = Math.max(from, leg.from), b = Math.min(to, leg.to);
      let last = a;
      for (const mile of a < b ? [...miles.filter((m) => m >= a && m <= b), b] : []) {
        if (mile - last > best.miles) best = { miles: mile - last, from: last };
        last = mile;
      }
    }
    return best;
  }

  // How far off the trail a place is, in a straight line.
  const away = (metres) => (metres < 50 ? "on the trail" : metres < 320 ? `${(Math.round((metres * 3.281) / 50) * 50).toLocaleString("en-US")} feet away` : `${(metres / 1609).toFixed(1)} miles away`);

  return { route, heightAt, spotAt, mileAt, nearest, metresBetween, bearing, between, climb, ground, gap, away, clamp };
})();
