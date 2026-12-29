"use strict";
// One trail's page in the side panel, and its elevation chart. app.js owns the map and is told what to show.
window.trailPage = function ({ points, sides, kinds, levels, levelOf, icon, onPick, onSection, onTurn, onHover, onGo, onPoint, onSide, onFly, backward = [], saveBox = () => null, goalButton = () => null, planButton = () => null, ratings = () => null }) {
  const { names, phones, trails: profiles } = window.PROFILE_DATA;
  const { read, trails: guides } = window.GUIDE;
  const { say, swatch, list: words } = window.blazes;
  const { route: makeRoute, heightAt, spotAt, between, ground, gap, clamp } = window.measure;
  const trails = new Map(window.TRAIL_DATA.trails.map((t) => [t.id, t])), roadNames = window.TRAIL_DATA.roads;
  const $ = (id) => document.getElementById(id);

  const h = window.el;
  const svg = (tag, set = {}, ...kids) => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(set)) el.setAttribute(k, v);
    el.append(...kids);
    return el;
  };
  const link = (text, href) => h("a", { href, target: "_blank", rel: "noopener" }, text);
  const n = (v) => Math.round(v).toLocaleString("en-US");
  const mi = (v) => String(Math.round(v * 10) / 10);
  const miles = (v) => `${mi(v)} ${mi(v) === "1" ? "mile" : "miles"}`;
  const count = (v, one, many = `${one}s`) => `${v} ${v === 1 ? one : many}`;

  // ---------- the trail being shown ----------
  let now = null;
  const CAMP = {
    yes: { key: "Allowed", means: "camping allowed" },
    limited: { key: "Limited", means: "camping only in marked places or by permit" },
    no: { key: "Not allowed", means: "no camping" },
    ask: { key: "Ask first", means: "ask before you camp" },
  };

  // Miles in the data files run the preferred way. A trail that is turned around counts them from its other end.
  // `back` asks about one of the two ways, as a trip does. Without it, the answer is for the way the trail runs now.
  const turned = new Set(backward), routes = new Map();
  function routeOf(id, back = turned.has(id)) {
    const key = `${id} ${back}`;
    if (!routes.has(key)) routes.set(key, makeRoute(trails.get(id), profiles[id].feet, back));
    return routes.get(key);
  }
  const turnMile = (id, mile, back = turned.has(id)) => (back ? routeOf(id, back).miles - mile : mile);
  // Where a place is along the trail. The trailhead of a loop is at mile 0 either way.
  const mileOn = (id, mile, back) => (mile === 0 && trails.get(id).kind !== "Point to point" ? 0 : turnMile(id, mile, back));

  // Stretches of a trail, given as [from, to, ...more], in the order they are walked.
  const stretches = (id, back, rows, tell) => rows.map(([a, b, ...more]) => {
    const [from, to] = [a, b].map((mile) => turnMile(id, mile, back)).sort((p, q) => p - q);
    return { from, to, ...tell(...more) };
  }).sort((p, q) => p.from - q.from || p.to - q.to);
  // Some streets are called a trail. Say that they are roads.
  const roadName = (name) => (!name ? "an unnamed road" : /trail$/i.test(name) ? `a road called ${name}` : name);
  const roadsOf = (id, back) => stretches(id, back, trails.get(id).roads, (name) => ({ name: roadName(roadNames[name]) }));

  function load(id, back) {
    const trail = trails.get(id), guide = guides[id], { land, meets } = profiles[id], allow = guide.allow ?? {}, route = routeOf(id, back);
    return {
      trail, guide, route, from: 0, to: route.miles,
      stops: points.flatMap((p) => p.near.filter(([t, , mile]) => t === id && mile !== null).map(([, metres, mile]) => ({ p, metres, mile: mileOn(id, mile, back) }))).sort((a, b) => a.mile - b.mile),
      land: stretches(id, back, land, (usual, name) => {
        const own = allow["*"] ?? (names[name] ? allow[Object.keys(allow).find((k) => names[name].startsWith(k))] : allow.private);
        return { name: names[name], camp: own ?? usual };
      }),
      // The side trails, in the order they are met. A few official ones are not joined to the trail in the map data.
      sides: sides.flatMap((s) => s.meets.filter(([t]) => t === id).map(([, ...at]) => ({ s, at: at.map((mile) => mileOn(id, mile, back)).sort((a, b) => a - b) }))).sort((a, b) => (a.at[0] ?? Infinity) - (b.at[0] ?? Infinity)),
      roads: roadsOf(id, back),
      meets: stretches(id, back, meets.map(([other, from, to]) => [from, to, other]), (other) => ({ other })),
    };
  }
  // In the notes, {44} stands for mile 44 of the preferred way.
  const note = (text) => text?.replace(/\{([\d.]+)\}/g, (_, mile) => mileOn(now.trail.id, Number(mile)).toFixed(mile.split(".")[1]?.length ?? 0));
  const whole = () => now.from <= 0 && now.to >= now.route.miles;
  const inside = ({ mile }) => mile >= now.from - 0.05 && mile <= now.to + 0.05;
  const of = (...layers) => now.stops.filter((s) => layers.includes(s.p.layer) && inside(s));
  const clean = (stops) => stops.filter((s) => s.p.layer === "water" && !s.p.bad);
  const reliable = (stops) => clean(stops).filter((s) => s.p.rate >= 3);
  const landAt = (mile) => now.land.find((l) => mile <= l.to) ?? now.land[now.land.length - 1];
  const roadAt = (mile) => now.roads.find((r) => mile >= r.from && mile <= r.to);
  // The parts of some stretches that are inside the one being shown.
  const clip = (some) => some.map((s) => ({ ...s, from: Math.max(s.from, now.from), to: Math.min(s.to, now.to) })).filter((s) => s.to > s.from);
  const nameOf = (p) => (!p.name || p.name === p.kind ? p.kind : `${p.name} (${p.kind.toLowerCase()})`);

  // ---------- page ----------
  const open = new Set(["water", "camp"]);
  const group = (key, title, ...kids) => {
    const el = h("details", { className: "group", open: open.has(key) }, h("summary", {}, title), ...kids);
    el.addEventListener("toggle", () => { if (el.open) open.add(key); else open.delete(key); });
    return el;
  };
  const list = (items, className = "") => h("ul", { className }, items);
  const place = ({ p, mile, metres }, ...more) => {
    const go = h("button", { className: "place" }, h("img", { src: icon(p), alt: "" }), h("span", {}, h("b", {}, p.name || p.kind), h("small", {}, `Mile ${mi(mile)}, ${window.measure.away(metres)}`)));
    go.addEventListener("click", () => onPoint(p));
    return h("li", {}, go, ...more, p.note && h("p", {}, p.note));
  };
  const jump = (text, from, to) => {
    const el = h("button", { className: "link" }, text);
    el.addEventListener("click", () => setSection(from, to));
    return el;
  };

  function numbers() {
    const g = ground(now.route, now.from, now.to), hours = window.ahead.hours(g);
    const tile = (value, label) => h("div", {}, h("b", {}, value), h("small", {}, label));
    const days = [12, 8].map((pace) => Math.ceil(g.miles / pace));
    const quarters = Math.max(1, Math.round(hours * 4));
    const time = hours >= 10 ? `${Math.round(hours)} hours` : [quarters >= 4 && count(quarters >> 2, "hour"), quarters % 4 && `${(quarters % 4) * 15} minutes`].filter(Boolean).join(" ");
    return h("section", { className: "numbers" },
      h("h3", {}, whole() ? (now.trail.kind === "Network" ? "The usual loop" : "Whole trail") : `Mile ${mi(now.from)} to ${mi(now.to)}`, !whole() && jump("Show the whole trail", 0, now.route.miles)),
      h("div", { className: "tiles" }, tile(mi(g.miles), "miles"), tile(n(g.up), "feet up"), tile(n(g.down), "feet down")),
      h("p", {}, `Lowest ${n(g.low)} ft, highest ${n(g.high)} ft. About ${time} of walking`, h("small", {}, " (2 miles an hour, plus 30 minutes for each 1,000 feet up)"),
        whole() && days[1] > 1 && now.guide.allow?.["*"] !== "no" ? `, or ${days[0] === days[1] ? days[0] : `${days[0]} to ${days[1]}`} days at 8 to 12 miles a day.` : "."));
  }

  function flyover() {
    const go = h("button", { id: "fly" }, `Fly over ${whole() ? "the trail" : "this stretch"} in 3D`);
    go.addEventListener("click", () => onFly(now.from, now.to));
    return go;
  }

  const opposite = (go) => (/clockwise/.test(go) ? (go === "clockwise" ? "counterclockwise" : "clockwise") : go.split(" to ").reverse().join(" to "));
  function direction() {
    const { trail: { id }, guide: { way } } = now, back = turned.has(id);
    const turn = h("button", { id: "turn" }, "Reverse");
    turn.setAttribute("aria-describedby", "way");
    turn.addEventListener("click", () => { turnAround(); $("turn").focus({ preventScroll: true }); });
    return h("section", { className: "way" }, h("h3", { id: "way" }, `Direction: ${back ? opposite(way.go) : way.go}`), turn,
      h("p", {}, way.either ? "There is no preferred direction. " : back ? `The preferred direction is ${way.go}. ` : "This is the preferred direction. ", way.why, way.link && [" ", link("Source", way.link)]));
  }

  const SOURCES = { DCNR: "Pennsylvania DCNR" };
  function facts() {
    const { trail: t, guide: g } = now, ends = [g.start, g.end];
    if (g.end && turned.has(t.id)) ends.reverse();
    const rows = [["Listed length", t.miles.replace("DCNR: ", "the state says ").replace(/^[\d.]+\+?( to [\d.]+)?/, "$& miles")], ["Type", t.kind], ["Start (mile 0)", ends[0]], ["End", ends[1]], ["Blazes", [swatch(g.blaze, true), " ", g.blazes]], ["Route from", t.sources.map((s) => SOURCES[s] ?? s).join(" and ")], ["Difficulty", g.level && `${g.level}${/\./.test(g.level) ? "" : " (state rating)"}`]];
    return h("dl", {}, rows.filter(([, v]) => v).map(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]));
  }

  function water() {
    const found = of("water"), bad = found.filter((s) => s.p.bad).length, use = clean(found);
    const row = (level) => {
      const some = use.filter((s) => levelOf(s.p) === level.id);
      return some.length > 0 && h("li", {}, h("img", { src: level.icon, alt: "" }), h("b", {}, some.length), h("span", {}, level.name, h("small", {}, level.means)));
    };
    const dry = (stops, what, then = "") => {
      const { miles: long, from } = gap(now.route, stops.map((s) => s.mile), now.from, now.to);
      if (!stops.length) return h("p", {}, h("b", {}, "None: "), `this part of the trail does not have ${what}.`, then);
      return h("p", {}, h("b", {}, miles(long)), ` is the longest stretch without ${what}, from `, jump(`mile ${mi(from)} to ${mi(from + long)}`, from, from + long), ".", then);
    };
    return group("water", `Water (${use.length})`,
      list(levels.map(row).filter(Boolean), "levels"),
      now.guide.water && h("p", {}, h("b", {}, note(now.guide.water))),
      dry(reliable(found), "a reliable stream, river or lake", " Springs and taps are not counted, because most have no rating."),
      dry(use, "any clean water on the map"),
      bad > 0 && h("p", { className: "alert" }, `${count(bad, "stream or river is", "streams or rivers are")} listed by the state as polluted by chemicals or metals. A filter does not remove those, so they are left out here.`),
      now.trail.states && h("p", { className: "alert" }, "This map has no list of polluted streams for this state. Mines and farms can spoil water in ways that a filter does not remove."),
      h("p", { className: "small" }, "The ratings are estimates from USGS stream maps, the area of land each stream drains and years of stream gauge records in Pennsylvania. Nobody has checked every stream, and in a drought even a reliable one can stop. Treat all water."));
  }

  // The usual rule for each kind of land in Pennsylvania, from state and federal regulations.
  const KINDS = [
    [/Natural Area.*State Forest$/, "no", () => "State forest natural areas", "No camping."],
    [/Pine Creek Gorge/, "limited", () => "Pine Creek Gorge", "You always need a permit. It is free from the forest office."],
    [/State Forest$/, "yes", (s) => s.join(", "), "One night in a place needs no permit. Stay 200 feet from forest roads, 100 feet from water and 25 feet from the trail. A second night, or a campfire in spring, needs a free permit. Groups over 10 need written permission."],
    [/State Forest$/, "no", (s) => `${s.join(", ")}, closed parts`, "No camping, according to the North Country Trail Association."],
    [/^State Game Lands/, "no", (s) => `State game lands ${s.map((v) => v.match(/\d+/)[0]).join(", ")}`, "No camping."],
    [/^State Game Lands/, "limited", (s) => `State game lands ${s.map((v) => v.match(/\d+/)[0]).join(", ")}`, "Through hikers only."],
    [/^Allegheny National/, "yes", (s) => s[0], "Camping is allowed in most places."],
    [/^Allegheny National/, "limited", () => "Allegheny National Forest, near the reservoir", "Within 1,500 feet of Allegheny Reservoir, camp only in campgrounds. The same goes for the reservoir’s scenic drive, which uses parts of PA 59, 321 and 346."],
    [/^Allegheny National/, "no", () => "Allegheny National Forest, closed parts", "No camping, according to the North Country Trail Association."],
    [/^Appalachian Trail land/, "limited", (s) => s[0], "Camp only at the marked shelters and campsites."],
    [/^Delaware Water Gap/, "limited", (s) => s[0], "Appalachian Trail hikers on trips of two days or more may camp one night in a place. Up to 10 people, camp stoves only."],
    [/^(Valley Forge|Hopewell)/, "no", (s) => s.join(", "), "No camping."],
    [/^$/, "ask", () => "Private or other land", "Ask the owner first."],
    [/^$/, "no", () => "Private or other land", "No camping."],
    [/(Park|Center|Area|Preserve|Riverlands)$/, "limited", (s) => s.join(", "), "Camp only at the park’s own campsites, if it has any. Book ahead."],
    // Anything the rules above do not cover is still listed, with what the chart says about it.
    ...Object.entries(CAMP).map(([camp, { means }]) => [/^/, camp, (s) => s.map((v) => v || "Private or other land").join(", "), `${means[0].toUpperCase()}${means.slice(1)}.`]),
  ];
  // Other states have rules of their own. What a trail's own page says comes first, above this list.
  const AWAY = [
    [/above 3,500 feet$/, "no", (s) => s.join(", "), "No camping, except from December 21 to March 21."],
    [/above 4,000 feet$/, "no", (s) => s.join(", "), "No camping."],
    [/^$/, "ask", () => "Private or other land", "Ask the owner first."],
    ...KINDS.slice(-Object.keys(CAMP).length),
  ];
  function camping() {
    const found = new Map(), kinds = now.trail.states ? AWAY : KINDS;
    for (const l of clip(now.land)) {
      const kind = kinds.find(([test, camp]) => test.test(l.name) && camp === l.camp);
      const row = found.get(kind) ?? found.set(kind, { miles: 0, names: new Set() }).get(kind);
      row.miles += l.to - l.from;
      row.names.add(l.name);
    }
    const rows = [...found].sort((a, b) => b[1].miles - a[1].miles).map(([[, camp, title, rule], row]) =>
      h("li", {}, h("i", { className: `camp ${camp}` }), h("span", {}, h("b", {}, title([...row.names])), ` ${miles(row.miles)}. ${rule}`)));
    return group("camp", "Camping rules", now.guide.camp && h("p", {}, note(now.guide.camp)), !now.guide.allow?.["*"] && list(rows, "lands"));
  }

  function beds() {
    const found = of("shelter", "camp");
    return found.length > 0 && group("beds", `Shelters and campsites (${found.length})`, list(found.map((s) => place(s, goalButton(s.p, now.trail.id))), "places"),
      h("p", { className: "small" }, "Shown on public maps. Check the camping rules above: some may be private, need a reservation or be closed."));
  }

  function parking() {
    const found = of("parking");
    const directions = ({ at: [lon, lat] }) => link("Directions", `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`);
    return group("parking", `Parking (${found.length || "none"})`, found.length ? list(found.map((s) => place(s, directions(s.p))), "places") : h("p", {}, "No parking is mapped near this stretch. Ask the office listed under “Maps and contacts” where to leave a car."),
      h("p", { className: "small" }, "Distances are in a straight line. Ask before you leave a car overnight, because not every lot allows it."));
  }

  function food() {
    const towns = new Map();
    for (const s of of("supplies", "lodging")) {
      const town = s.p.town ?? "Near the trail";
      towns.set(town, [...(towns.get(town) ?? []), s]);
    }
    const rows = [...towns].map(([town, stops]) => {
      const near = stops.reduce((a, b) => (b.metres < a.metres ? b : a));
      const kindsHere = new Map();
      for (const { p } of stops) kindsHere.set(p.kind, [...(kindsHere.get(p.kind) ?? []), p]);
      const show = h("button", { className: "place" }, h("span", {}, h("b", {}, town), h("small", {}, `Mile ${mi(near.mile)}, ${window.measure.away(near.metres)}`)));
      show.addEventListener("click", () => onPoint(near.p));
      return h("li", {}, show, [...kindsHere].map(([kind, some]) => {
        const named = [...new Set(some.map((p) => p.name).filter(Boolean))];
        return h("p", {}, `${kind}: ${named.slice(0, 4).join(", ") || some.length}${named.length > 4 ? ` and ${named.length - 4} more` : ""}`);
      }));
    });
    return group("food", `Food, stores and lodging (${rows.length ? count(rows.length, "place") : "none"})`,
      rows.length ? list(rows, "places towns") : h("p", {}, "No stores or places to stay are mapped within 2 miles of this stretch. Carry all your food."),
      rows.length > 0 && h("p", { className: "small" }, "Within 2 miles of the trail, or half a mile for restaurants. Call ahead: hours change and places close."));
  }

  // Roads that follow on from each other make up one road walk, unless the trail leaves the map in between.
  function roadWalks() {
    const walks = [], resumes = (mile) => now.route.legs.some((leg) => Math.abs(leg.from - mile) < 0.01);
    for (const { from, to, name } of clip(now.roads)) {
      const last = walks[walks.length - 1];
      if (last && from - last.to < 0.02 && !resumes(from)) { last.to = to; last.names.add(name); } else walks.push({ from, to, names: new Set([name]) });
    }
    return walks;
  }
  function roads() {
    const walks = roadWalks(), size = (w) => w.to - w.from, total = walks.reduce((sum, w) => sum + size(w), 0), share = Math.round((100 * total) / (now.to - now.from));
    const longest = new Set([...walks].sort((a, b) => size(b) - size(a)).slice(0, 12)), left = walks.length - longest.size;
    const say = (names) => {
      // A road can have a route number on only part of its length. Say it once, with the number.
      const all = [...names].filter((a, _, list) => !list.some((b) => b.startsWith(`${a} (`)));
      return `${all.slice(0, 6).join(", ")}${all.length > 6 ? ` and ${all.length - 6} more` : ""}`;
    };
    return group("roads", `Road walks (${walks.length ? miles(total) : "none"})`,
      walks.length ? [
        h("p", {}, `${share || "Less than 1"}% of ${whole() ? "the trail" : "this stretch"} follows roads.${left ? " The longest road walks:" : ""}`),
        list(walks.filter((w) => longest.has(w)).map((w) => h("li", {}, jump(`Mile ${mi(w.from)} to ${mi(w.to)}`, w.from, w.to), `, ${miles(size(w))}: ${say(w.names)}`))),
        left > 0 && h("p", {}, `The other ${left} are listed under “Mile by mile”.`),
        h("p", {}, "Use the sidewalk or the shoulder. Where there is neither, walk on the left, facing traffic. Wear something bright. ", !now.trail.states && link("PennDOT’s advice", "https://www.pa.gov/agencies/penndot/traveling-in-pa/walking/pedestrian-safety")),
      ] : h("p", {}, `${whole() ? "The trail" : "This stretch"} does not follow any road for more than 500 feet.`),
      h("p", { className: "small" }, "Taken from OpenStreetMap. Not counted: forest and farm tracks, private roads, roads that are closed to cars, and anything shorter than 0.1 mile."));
  }

  function connections() {
    const rows = now.meets.filter(({ from, to }) => to >= now.from && from <= now.to).map(({ other, from, to }) => {
      const go = h("button", { className: "link" }, trails.get(other).name);
      go.addEventListener("click", () => onPick(other));
      return h("li", {}, go, to - from >= 0.3 ? ` shares this path from mile ${mi(from)} to ${mi(to)}.` : ` meets it at mile ${mi(from)}.`);
    });
    return rows.length > 0 && group("meets", `Connecting trails (${new Set(now.meets.map(({ other }) => other)).size})`, list(rows));
  }

  // Paths that do not touch the trail, but a side trail of it.
  function branches() {
    const found = whole() ? now.sides.filter(({ s }) => s.via).map(({ s }) => s).sort((a, b) => a.via.localeCompare(b.via) || b.miles - a.miles) : [];
    return found.length > 0 && group("branches", `Paths off the side trails (${found.length})`,
      h("p", {}, "These leave from a side trail, not from the main trail. Together they can make a shorter loop. This map cannot add up such a loop for you, so check the miles and the junctions on a current map."),
      list(found.map((s) => {
        const go = h("button", { className: "place" }, swatch(s.blaze), h("span", {}, h("b", {}, sideName(s)), h("small", {}, `Off the ${s.via}: ${aboutSide(s)}`)));
        go.addEventListener("click", () => onSide(s));
        return h("li", {}, go);
      }), "places"));
  }

  const long = (v) => (v < 0.1 ? `${Math.round(v * 52.8) * 100 || 100} feet` : miles(v));
  const sideName = (s) => s.name || "Path without a name";
  const aboutSide = (s) => `${long(s.miles)}, ${say(s.blaze)}`;
  function sideTrails() {
    const found = now.sides.filter(({ s, at }) => !s.via && (at.length ? at.some((mile) => inside({ mile })) : whole()));
    const rows = found.map(({ s, at }) => {
      const where = !at.length ? "" : at.length > 4 ? `Mile ${mi(at[0])} to ${mi(at[at.length - 1])}, in ${at.length} places: ` : `Mile ${words(at.map(mi))}: `;
      const go = h("button", { className: "place" }, swatch(s.blaze), h("span", {}, h("b", {}, sideName(s)), h("small", {}, where, aboutSide(s))));
      go.addEventListener("click", () => onSide(s));
      return h("li", {}, go, s.note && h("p", {}, s.note));
    });
    const forest = !now.trail.states && clip(now.land).some((l) => /State Forest$/.test(l.name));
    return group("sides", `Side trails and connectors (${found.length || "none"})`,
      h("p", {}, found.length ? "Paths that branch off from the main trail, cut across it or go around a part of it. Pick one to see it on the map." : "No side trails are mapped on this stretch."),
      found.length > 0 && [list(rows, "places"),
        h("p", { className: "small" }, "Blaze colors come from state parks and forests, trail clubs and OpenStreetMap. Where none of them gives one, the line is gray and dashed. Not every path here is kept up, so check a current map before you count on one."),
        forest && h("p", { className: "small" }, "In state forests, yellow blazes usually mean a path for hikers only, red ones a path that is shared with bicycles and horses, and blue ones a ski trail. ", link("Source", "https://hike-mst.org/index.php/resources/forms/224-blazing-questions"))]);
  }

  function sights() {
    const found = of("vista", "waterfall", "landmark");
    return found.length > 0 && group("sights", `Vistas and landmarks (${found.length})`, list(found.map((s) => place(s)), "places"));
  }

  function planning() {
    const { guide: g, trail: t, route } = now, here = clip(now.land), long = new Map();
    for (const l of here) { const office = l.name.split(", ").pop(); if (phones[office]) long.set(office, (long.get(office) ?? 0) + l.to - l.from); }
    const game = here.filter((l) => l.name.startsWith("State Game Lands")).reduce((sum, l) => sum + l.to - l.from, 0);
    const forest = !t.states && here.some((l) => /(State|National) Forest$/.test(l.name));
    let top = now.from;
    for (let mile = now.from; mile <= now.to; mile += 0.1) if (heightAt(route, mile) > heightAt(route, top)) top = mile;
    const [lon, lat] = spotAt(route, top);
    return [
      group("rules", "Before you go",
        g.know && list(g.know.map((text) => h("li", {}, note(text)))),
        game > 0 && h("p", {}, h("b", {}, "Wear orange on game lands. "), `This stretch has ${miles(game)} of them. From October 1 to January 31, and April 20 to May 31, hikers there must wear a fluorescent orange hat, or 250 square inches of orange on the head, chest and back.`),
        forest && h("p", {}, h("b", {}, "Fires. "), "In state forests, no open fires from March 1 to May 25 without a permit, or whenever the fire danger is high. Keep fire rings under 2 feet wide."),
        h("p", {}, link("Weather forecast for the highest point", `https://forecast.weather.gov/MapClick.php?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`), ` (${n(heightAt(route, top))} ft, mile ${mi(top)})`)),
      group("contacts", "Maps and contacts",
        g.maps && h("p", {}, "Official maps (PDF): ", g.maps.map(([name, url], i) => [i > 0 && ", ", link(name, url)])),
        list([t.link && [t.link.includes("kta-hike") ? "Keystone Trails Association’s page" : "Trail information", t.link], ...(g.links ?? [])].filter(Boolean).filter(([, url], i, all) => all.findIndex((o) => o[1] === url) === i).map(([name, url]) => h("li", {}, link(name, url)))),
        long.size > 0 && [h("p", {}, "Forest and park offices:"), list([...long].sort((a, b) => b[1] - a[1]).map(([office]) => h("li", {}, `${office}: `, h("a", { href: `tel:+1-${phones[office]}` }, phones[office]))))]),
    ];
  }

  // Everything on the chart as text, in walking order.
  function byMile() {
    const rows = of("water", "shelter", "camp", "parking", "vista", "waterfall", "landmark", "toilets").map((s) => [s.mile, h("span", {}, h("img", { src: icon(s.p), alt: "" }), `${nameOf(s.p)}${s.p.bad ? ", polluted" : ""}${s.p.ford ? ", no bridge" : ""}${s.metres >= 50 ? `, ${window.measure.away(s.metres)}` : ""}`)]);
    for (const l of clip(now.land)) rows.push([l.from, h("em", {}, `${l.name || "Private or other land"}: ${CAMP[l.camp].means}`)]);
    for (const r of clip(now.roads)) rows.push([r.from, h("em", {}, `Along ${r.name} until mile ${mi(r.to)}`)]);
    for (const { other, from, to } of now.meets) if (from >= now.from && from <= now.to) rows.push([from, h("em", {}, `${trails.get(other).name} ${to - from >= 0.3 ? `joins until mile ${mi(to)}` : "meets here"}`)]);
    for (const { s, at } of now.sides) for (const mile of at) if (inside({ mile })) rows.push([mile, h("span", {}, swatch(s.blaze), `${sideName(s)}: side trail, ${aboutSide(s)}`)]);
    rows.sort((a, b) => a[0] - b[0]);
    const el = group("table", "Mile by mile"), fill = () => {
      if (el.open && !el.querySelector("table")) el.append(h("table", {}, h("thead", {}, h("tr", {}, ["Mile", "Feet", "What is there"].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", {}, rows.map(([mile, what]) => h("tr", {}, h("td", {}, mi(mile)), h("td", {}, n(heightAt(now.route, mile))), h("td", {}, what))))));
    };
    el.addEventListener("toggle", fill);
    fill();
    return el;
  }

  function writePage() {
    const { trail: t, guide: g } = now, body = $("trail-body");
    body.replaceChildren(...[
      h("div", { className: "starts" }, flyover(), planButton(now.trail.id)),
      saveBox(now.trail.id, whole() ? null : [now.from, now.to].map((mile) => Math.round(turnMile(now.trail.id, mile) * 100) / 100).sort((a, b) => a - b)),
      g.alerts && h("section", { className: "alert" }, h("h3", {}, "Notices"), g.alerts.map((a) => h("p", {}, h("b", {}, `${a.when}. `), note(a.text), " ", link("Source", a.link))), h("p", { className: "small" }, `Read on ${read}. Check for newer ones before you go.`)),
      t.limited && !now.guide.allow?.["*"] && h("p", { className: "alert" }, "Few legal places to camp. Plan each night before you go."),
      direction(), numbers(), facts(), ratings(now.trail.id), water(), camping(), beds(), parking(), food(), roads(), connections(), sideTrails(), branches(), sights(), planning(), byMile(),
      h("p", { className: "small" }, `Miles are measured along the line on this map, so they can differ from guidebooks and trail signs. ${t.states ? "Nobody has read this trail’s own rules and notices for this map yet, so look at its page first." : `Trail notes are from the trails’ own pages, read on ${read}.`} For planning only: carry a current official map.`),
    ].flat().filter(Boolean));
  }

  // ---------- chart ----------
  const chart = $("chart"), tip = h("div", { className: "tip", hidden: true });
  const LEFT = 62, RIGHT = 14, TOP = 8, LANE = { water: 20, beds: 12, camp: 8, roads: 4 };
  const TICK = { 1: 5, 2: 9, 3: 14, 4: 19 };
  let plot = null, cross = null, at = null, drag = null;

  const stepFor = (span, most, steps) => steps.find((s) => span / s <= most) ?? steps[steps.length - 1];
  function draw() {
    const width = chart.clientWidth;
    if (!now || !width) return;
    // During a flight on a phone there is room for the heights only, without the rows under them.
    const small = Boolean(chart.closest("#flight"));
    const { route, from, to } = now, tall = small ? clamp(innerHeight * 0.1, 44, 80) : clamp(innerHeight * 0.14, 84, 130), floor = TOP + tall;
    const lanes = { water: floor + 8 + LANE.water, beds: floor + 14 + LANE.water + LANE.beds, camp: floor + 21 + LANE.water + LANE.beds + LANE.camp };
    lanes.roads = lanes.camp + 9 + LANE.roads;
    const bottom = small ? floor + 2 : lanes.roads + 6, x = (mile) => LEFT + ((mile - from) / (to - from)) * (width - LEFT - RIGHT);
    const g = ground(route, from, to), step = stepFor(Math.max(g.high - g.low, 300), 3, [100, 200, 500, 1000]);
    const low = Math.floor(g.low / step) * step, high = Math.max(Math.ceil(g.high / step) * step, low + 300), y = (feet) => floor - ((feet - low) / (high - low)) * tall;
    chart.style.setProperty("--trail", now.trail.paint.ink);
    const out = svg("svg", { width, height: bottom + 18, "aria-hidden": "true" });
    const text = (words, set) => { const el = svg("text", set); el.textContent = words; return el; };

    for (let feet = low; feet <= high; feet += step) out.append(svg("line", { x1: LEFT, x2: width - RIGHT, y1: y(feet), y2: y(feet), class: "grid" }), text(`${n(feet)}${feet + step > high ? " ft" : ""}`, { x: LEFT - 8, y: y(feet) + 4, class: "end" }));
    const every = stepFor(to - from, Math.max(3, (width - LEFT) / 64), [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50]);
    for (let i = Math.ceil(from / every - 1e-6); i * every <= to + 1e-6; i++) {
      const px = x(i * every);
      out.append(svg("line", { x1: px, x2: px, y1: TOP, y2: bottom, class: "grid" }));
      const words = mi(i * every);
      if (px + words.length * 3.5 < width - RIGHT - 36) out.append(text(words, { x: px, y: bottom + 13, class: "middle" }));
    }
    out.append(text("miles", { x: width - RIGHT, y: bottom + 13, class: "end" }));

    for (const leg of route.legs) {
      if (leg.to <= from || leg.from >= to) continue;
      const size = leg.heights.length - 1, per = (leg.to - leg.from) / size;
      const first = Math.max(0, Math.floor((from - leg.from) / per)), last = Math.min(size, Math.ceil((to - leg.from) / per));
      // On a long trail many heights fall on one pixel. Keep the lowest and highest of each, in order.
      const bin = Math.max(1, Math.floor((last - first) / (width * 0.8))), dots = [];
      for (let i = first; i <= last; i += bin) {
        let a = i, b = i;
        for (let j = i; j < Math.min(i + bin, last + 1); j++) { if (leg.heights[j] < leg.heights[a]) a = j; if (leg.heights[j] > leg.heights[b]) b = j; }
        for (const j of a === b ? [a] : [Math.min(a, b), Math.max(a, b)]) dots.push(`${clamp(x(leg.from + j * per), LEFT, width - RIGHT).toFixed(1)},${y(leg.heights[j]).toFixed(1)}`);
      }
      const ends = [Math.max(from, leg.from), Math.min(to, leg.to)].map((m) => x(m).toFixed(1));
      out.append(svg("path", { d: `M${ends[0]},${floor}L${dots.join("L")}L${ends[1]},${floor}Z`, style: "fill: var(--own); fill-opacity: var(--shade, 0.12)" }), svg("path", { d: `M${dots.join("L")}`, fill: "none", style: "stroke: var(--own)", "stroke-width": 2, "stroke-linejoin": "round" }));
      if (leg.to < route.miles && leg.to < to) out.append(svg("line", { x1: ends[1], x2: ends[1], y1: TOP, y2: bottom, class: "break" }));
    }

    if (!small) {
      for (const [name, line] of [["Water", lanes.water - 4], ["Sleep", lanes.beds - 1], ["Camping", lanes.camp + 1], ["Roads", lanes.roads + 2]]) out.append(text(name, { x: LEFT - 8, y: line, class: "end" }));
      out.append(svg("line", { x1: LEFT, x2: width - RIGHT, y1: lanes.water, y2: lanes.water, class: "base" }));
      // The most reliable water is drawn last, on top.
      for (const { p, mile } of of("water").sort((a, b) => (a.p.rate ?? 0) - (b.p.rate ?? 0))) {
        const px = clamp(x(mile), LEFT + 1, width - RIGHT - 1), level = levels.find((l) => l.id === levelOf(p));
        if (p.bad) out.append(svg("path", { d: `M${px - 3},${lanes.water - 8}l6,6m0,-6l-6,6`, class: "bad" }));
        else if (p.rate) out.append(svg("line", { x1: px, x2: px, y1: lanes.water, y2: lanes.water - TICK[p.rate], style: `stroke: var(--${level.id})`, "stroke-width": 2 }));
        else out.append(svg("circle", { cx: clamp(px, LEFT + 4, width - RIGHT - 4), cy: lanes.water - 5, r: 3, style: "fill: var(--field); stroke: var(--w3)", "stroke-width": 1.75 }));
      }
      for (const { p, mile } of of("camp", "shelter").filter((s) => !s.p.kind.startsWith("Unconfirmed")).sort((a, b) => (a.p.layer < b.p.layer ? -1 : 1))) {
        const px = clamp(x(mile), LEFT + 5, width - RIGHT - 5), base = lanes.beds;
        out.append(svg("path", { d: p.layer === "camp" ? `M${px - 5},${base}h10l-5,-10z` : `M${px - 5},${base}v-6l5,-5l5,5v6z`, style: `fill: var(--${p.layer})`, class: "mark" }));
      }
      for (const w of roadWalks()) out.append(svg("rect", { x: x(w.from), y: lanes.roads - LANE.roads, width: Math.max(1, x(w.to) - x(w.from)), height: LANE.roads, class: "road" }));
      for (const l of clip(now.land)) {
        const a = x(l.from), wide = Math.max(1, x(l.to) - a - 1);
        out.append(svg("rect", { x: a, y: lanes.camp - LANE.camp, width: wide, height: LANE.camp, fill: l.camp === "no" ? "url(#no-camping)" : `var(--${l.camp})` }));
      }
    }
    const hatch = svg("pattern", { id: "no-camping", width: 5, height: 5, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, svg("rect", { width: 5, height: 5, style: "fill: var(--no)" }), svg("rect", { width: 1.6, height: 5, style: "fill: var(--paper)" }));
    cross = svg("g", { class: "cross", visibility: "hidden" }, svg("line", { y1: TOP, y2: bottom }), svg("circle", { r: 4.5, style: "fill: var(--own)" }));
    out.append(svg("defs", {}, hatch), cross);
    plot = { x, y, width, floor, bottom, mile: (px) => clamp(from + ((px - LEFT) / (width - LEFT - RIGHT)) * (to - from), from, to) };
    chart.replaceChildren(out, tip);
    if (at !== null) point(clamp(at, from, to));
  }

  function writeKey() {
    const water = (level) => { const el = svg("svg", { width: 10, height: 20 }); el.append(level.id === "spring" ? svg("circle", { cx: 5, cy: 14, r: 3, style: "fill: var(--field); stroke: var(--w3)", "stroke-width": 1.75 }) : svg("line", { x1: 5, x2: 5, y1: 19, y2: 19 - TICK[level.rate], style: `stroke: var(--${level.id})`, "stroke-width": 2 })); return h("span", {}, el, level.short); };
    const bed = (layer, d, name) => { const el = svg("svg", { width: 12, height: 12 }); el.append(svg("path", { d, style: `fill: var(--${layer})` })); return h("span", {}, el, name); };
    const bad = svg("svg", { width: 10, height: 12 });
    bad.append(svg("path", { d: "M2,3l6,6m0,-6l-6,6", class: "bad" }));
    $("key").replaceChildren(
      h("p", {}, h("b", {}, "Water"), levels.filter((l) => l.id !== "tap").map(water), h("span", {}, bad, "Polluted")),
      h("p", {}, h("b", {}, "Sleep"), bed("shelter", "M1,11v-6l5,-5l5,5v6z", "Shelter"), bed("camp", "M1,11h10l-5,-10z", "Campsite")),
      h("p", {}, h("b", {}, "Camping"), Object.entries(CAMP).map(([id, c]) => h("span", {}, h("i", { className: `camp ${id}` }), c.key))),
      h("p", {}, h("b", {}, "Roads"), h("span", {}, h("i", { className: "road" }), "Follows a road")));
  }

  // Put the crosshair at a mile and say what is there.
  function point(mile, tell = false) {
    at = mile;
    const { route } = now, feet = heightAt(route, mile), px = plot.x(mile), land = landAt(mile), road = roadAt(mile);
    cross.setAttribute("visibility", "visible");
    cross.firstChild.setAttribute("x1", px); cross.firstChild.setAttribute("x2", px);
    cross.lastChild.setAttribute("cx", px); cross.lastChild.setAttribute("cy", plot.y(feet));
    const reach = Math.max(0.06, Math.abs(plot.mile(px + 5) - plot.mile(px - 5)) / 2);
    const here = now.stops.filter((s) => Math.abs(s.mile - mile) <= reach && !["supplies", "lodging"].includes(s.p.layer)).sort((a, b) => Math.abs(a.mile - mile) - Math.abs(b.mile - mile) || (b.p.rate ?? 0) - (a.p.rate ?? 0));
    const sure = reliable(now.stops), back = sure.filter((s) => s.mile <= mile).pop(), next = sure.find((s) => s.mile > mile);
    const far = [back && `${miles(mile - back.mile)} back`, next && `${miles(next.mile - mile)} ahead`].filter(Boolean).join(", ");
    const where = `${land.name || "Private or other land"}: ${CAMP[land.camp].means}`;
    tip.replaceChildren(h("p", {}, h("b", {}, `Mile ${mi(mile)}`), h("b", {}, `${n(feet)} ft`)),
      h("p", {}, h("i", { className: `camp ${land.camp}` }), where),
      road ? h("p", {}, h("i", { className: "road" }), `Along ${road.name}`) : "",
      ...here.slice(0, 3).map((s) => h("p", {}, h("img", { src: icon(s.p), alt: "" }), `${nameOf(s.p)}${s.p.bad ? ", polluted" : ""}${Math.abs(s.mile - mile) > 0.15 ? `, at mile ${mi(s.mile)}` : ""}`)), here.length > 3 ? h("p", {}, `and ${here.length - 3} more`) : "",
      h("p", { className: "far" }, far ? `Reliable water: ${far}` : "No reliable stream on this trail"));
    tip.hidden = false;
    const wide = tip.offsetWidth;
    tip.style.left = `${clamp(px - wide / 2, 4, Math.max(4, plot.width - wide - 4))}px`;
    chart.setAttribute("aria-valuenow", mi(mile));
    chart.setAttribute("aria-valuetext", `Mile ${mi(mile)}, ${n(feet)} feet. ${where}. ${road ? `Along ${road.name}. ` : ""}${here.slice(0, 3).map((s) => nameOf(s.p)).join(", ")}`);
    if (tell) onHover(spotAt(route, mile));
  }
  function unpoint() {
    at = null;
    cross?.setAttribute("visibility", "hidden");
    tip.hidden = true;
    onHover(null);
  }

  const mouse = matchMedia("(hover: hover)");
  // With a mouse, dragging picks a stretch. With a finger it moves the crosshair, so the page can still scroll.
  const mileOf = (e) => plot.mile(e.clientX - chart.getBoundingClientRect().left);
  chart.addEventListener("pointerdown", (e) => {
    if (!plot || e.button) return;
    drag = { from: mileOf(e), x: e.clientX, touch: e.pointerType !== "mouse", moved: false };
    chart.setPointerCapture(e.pointerId);
    point(drag.from, true);
  });
  chart.addEventListener("pointermove", (e) => {
    if (!plot || (!drag && e.pointerType !== "mouse")) return;
    const mile = mileOf(e);
    point(mile, true);
    if (!drag) return;
    drag.moved ||= Math.abs(e.clientX - drag.x) > 6;
    if (drag.touch || !drag.moved) return;
    drag.box ??= chart.querySelector("svg").appendChild(svg("rect", { y: TOP, height: plot.bottom - TOP, class: "pick" }));
    const [a, b] = [plot.x(drag.from), plot.x(mile)].sort((p, q) => p - q);
    drag.box.setAttribute("x", a); drag.box.setAttribute("width", b - a);
  });
  chart.addEventListener("pointerup", (e) => {
    if (!drag) return;
    const { from, touch, moved, box } = drag, to = mileOf(e);
    drag = null;
    box?.remove();
    if (moved && !touch) setSection(Math.min(from, to), Math.max(from, to));
    else if (!moved) onGo(spotAt(now.route, to), to);
  });
  chart.addEventListener("pointercancel", () => { drag?.box?.remove(); drag = null; });
  chart.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !drag) unpoint(); });
  chart.addEventListener("blur", unpoint);
  chart.addEventListener("keydown", (e) => {
    if (!now) return;
    const { from, to } = now, mile = at ?? from, far = (to - from) / 10;
    const next = { ArrowRight: mile + 0.1, ArrowUp: mile + 0.1, ArrowLeft: mile - 0.1, ArrowDown: mile - 0.1, PageUp: mile + far, PageDown: mile - far, Home: from, End: to }[e.key];
    if (next !== undefined) { e.preventDefault(); point(clamp(next, from, to), true); }
    if (e.key === "Enter" && at !== null) onGo(spotAt(now.route, at), at);
    if (e.key === "Escape") unpoint();
  });

  // ---------- picking a stretch ----------
  function setSection(from, to) {
    const all = now.route.miles;
    [from, to] = [from, to].map((v) => clamp(v, 0, all));
    if (to - from < 0.3) to = Math.min(all, from + 0.3), from = Math.max(0, to - 0.3);
    // A stretch that comes within a few steps of the ends means the ends.
    Object.assign(now, { from: from < 0.05 ? 0 : from, to: to > all - 0.05 ? all : to });
    unpoint();
    showSection();
    onSection(whole() ? null : between(now.route, now.from, now.to));
    $("profile").scrollIntoView({ block: "nearest" });
  }
  // Everything about a trail that someone walking it needs, whether or not its page is open.
  const known = new Map();
  function about(id, back = turned.has(id)) {
    const key = `${id} ${back}`;
    if (!known.has(key)) { const { trail, guide, route, stops, land } = load(id, back); known.set(key, { trail, guide, route, stops, land, loop: window.ahead.isLoop(trail, route) }); }
    return known.get(key);
  }
  // Whose land a mile is on, and whether camping is allowed there.
  function campAt(id, mile, back) {
    const { land } = about(id, back), { name, camp } = land.find((l) => mile <= l.to) ?? land[land.length - 1];
    return { name: name || "Private or other land", camp, means: CAMP[camp].means };
  }

  // Walk the trail the other way. A stretch that was picked out stays where it is on the ground.
  function turnAround() {
    const { trail: { id }, from, to, route: { miles } } = now, all = whole();
    if (!turned.delete(id)) turned.add(id);
    unpoint();
    now = load(id);
    if (!all) Object.assign(now, { from: miles - to, to: miles - from });
    showSection();
    onTurn(now.from, now.to);
  }
  function showSection() {
    $("from").value = mi(now.from); $("to").value = mi(now.to);
    $("from").max = $("to").max = mi(now.route.miles);
    $("whole").hidden = whole(); $("drag-hint").hidden = !whole();
    chart.setAttribute("aria-valuemin", mi(now.from)); chart.setAttribute("aria-valuemax", mi(now.to)); chart.setAttribute("aria-valuenow", mi(now.from));
    draw();
    writePage();
  }
  for (const id of ["from", "to"]) {
    $(id).addEventListener("change", () => {
      const [a, b] = ["from", "to"].map((k) => ($(k).value === "" ? now[k] : Number($(k).value)));
      setSection(Math.min(a, b), Math.max(a, b));
    });
  }
  $("stretch").addEventListener("submit", (e) => e.preventDefault());
  $("whole").addEventListener("click", () => setSection(0, now.route.miles));
  $("back").addEventListener("click", () => onPick(null));
  $("fold").addEventListener("click", () => {
    const folded = $("profile").classList.toggle("folded");
    $("fold").textContent = folded ? "Show chart" : "Hide";
    $("fold").setAttribute("aria-expanded", !folded);
    draw();
  });
  // Only where the chart runs under the map. On a phone it is a part of the trail's page.
  const closeChart = (yes) => document.body.classList.toggle("chart-closed", yes);
  $("chart-close").addEventListener("click", () => { closeChart(true); $("chart-show").focus({ preventScroll: true }); });
  $("chart-show").addEventListener("click", () => { closeChart(false); $("chart-close").focus({ preventScroll: true }); });
  const showKey = (show) => { $("key").hidden = !show; $("key-toggle").setAttribute("aria-expanded", show); };
  $("key-toggle").addEventListener("click", () => showKey($("key").hidden));
  showKey(innerWidth > 900);
  new ResizeObserver(draw).observe(chart);
  writeKey();

  return {
    sideName, aboutSide, long,
    // Shows a trail, or hides the page when there is none.
    show(id) {
      $("trail").hidden = $("profile").hidden = !id;
      if (!id) { now = null; at = null; return; }
      if (now?.trail.id === id) return;
      now = load(id);
      at = null;
      tip.hidden = true;
      closeChart(false);
      $("trail-name").replaceChildren(swatch(now.guide.blaze, true), now.trail.name);
      $("trail-where").textContent = now.trail.where;
      showSection();
      $("trail").scrollTop = $("trail-body").scrollTop = 0;
    },
    // The map says the pointer is at this mile of the trail.
    hover(mile) { if (now && plot && mile !== null && mile >= now.from && mile <= now.to) point(mile); else if (now) unpoint(); },
    // The flight is at this mile. Someone who is pointing at the chart comes first, but a finger that is long gone does not.
    follow(mile) { if (now && plot && !chart.matches(mouse.matches ? ":hover, :focus-visible" : ":focus-visible")) point(clamp(mile, now.from, now.to)); },
    // What is worth calling out on a flight over the stretch that is shown.
    highlights: (pace) => window.highlights.find({ route: now.route, from: now.from, to: now.to, pace, water: clean(now.stops).filter((s) => s.p.rate !== 1).map((s) => s.mile), roads: roadWalks(), stops: of("vista", "waterfall", "landmark") }),
    routeOf, mileOn, roadsOf, about, campAt, turnMile,
    turn: () => now && turnAround(),
    redraw: draw,
    isBack: (id) => turned.has(id),
    // Which way the miles of a trail are counted.
    wayOf(id, back = turned.has(id)) { const { go } = guides[id].way; return back ? opposite(go) : go; },
    // The road that the trail being shown follows at this mile, if it does.
    roadAt: (mile) => roadAt(mile)?.name,
  };
};
