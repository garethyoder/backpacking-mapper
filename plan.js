"use strict";
// Goals for each day of a trip, and places someone marked. Both are kept as places on the ground, so that turning
// the trail around does not move them.
window.planner = function ({ app, say, onChange }) {
  const { map, page, state, trails, byId, shape, collection, pointPopup } = app;
  const { ahead, store, measure, el: h } = window;
  const trips = () => store.read("trips", {}), markers = () => store.read("markers", []);
  const tripOf = (id) => trips()[id] ?? { start: null, goals: [] };
  const mi = (v) => v.toFixed(1).replace(".0", "");
  const id = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const button = (text, what, className = "") => { const b = h("button", { type: "button", className }, text); b.addEventListener("click", what); return b; };

  function keep(trail, trip) {
    if (!store.write("trips", { ...trips(), [trail]: trip })) say("The phone did not save this. It may be out of space.");
    changed();
  }
  function keepMarkers(list) { if (!store.write("markers", list)) say("The phone did not save this. It may be out of space."); changed(); }
  function changed() { draw(); onChange(); }

  // The goals of a trip with their miles as they are counted now, in the order they are reached.
  function days(trail) {
    const { route, loop, stops } = page.about(trail), { start, goals } = tripOf(trail);
    const from = start ? page.mileOn(trail, start.mile) : 0;
    const list = ahead.inOrder(route, loop, from, goals.map((g) => ({ ...g, mile: page.mileOn(trail, g.mile) }))).map((g) => (loop && g.far < 0.05 ? { ...g, far: route.miles } : g)).sort((a, b) => a.far - b.far);
    let last = from, reached = 0;
    const out = list.map((goal, i) => {
      const row = { goal, n: i + 1, from: last, to: goal.mile, behind: goal.far < -0.05, camp: page.campAt(trail, goal.mile) };
      if (!row.behind) { row.day = ahead.day(route, loop, last, goal.mile === last && loop ? last - 1e-6 : goal.mile, stops); last = goal.mile; reached = goal.far; }
      return row;
    });
    const end = loop ? from : route.miles, left = loop ? route.miles - reached : route.miles - last;
    return { list: out, from, start, rest: left > 0.1 && ahead.day(route, loop, last, end, stops) };
  }
  // The first goal that is not done, seen from where someone is now.
  function today(trail, mile) {
    const { list } = days(trail), row = list.find(({ goal }) => !goal.done);
    if (!row) return { count: list.length };
    const { route, loop, stops } = page.about(trail);
    let far = ahead.distance(route, loop, mile, row.goal.mile);
    // On a loop everything is ahead, but a goal that was just passed is behind.
    if (loop && far > route.miles - 2) far -= route.miles;
    return { ...row, count: list.length, ahead: far, left: far > 0 ? ahead.day(route, loop, mile, row.goal.mile, stops) : null };
  }

  function placeOn(trail, at, p) {
    const { route } = page.about(trail), own = p?.near.find(([t, , mile]) => t === trail && mile !== null);
    if (own) return { mile: own[2], metres: own[1] };
    const { mile, metres } = measure.mileAt(route, at);
    return { mile: page.turnMile(trail, mile), metres };
  }
  function addGoal(trail, at, p) {
    const trip = tripOf(trail), { mile, metres } = placeOn(trail, at, p), counted = page.mileOn(trail, mile);
    const goal = { id: id(), at, mile, metres, name: p ? p.name || p.kind : "" };
    keep(trail, { ...trip, goals: [...trip.goals, goal] });
    const row = days(trail).list.find((r) => r.goal.id === goal.id);
    say(`Goal for day ${row.n}: ${goal.name || `mile ${mi(counted)}`}.${row.behind ? " It is behind the start of your trip." : ` ${mi(row.day.miles)} miles.`}`);
  }
  const dropGoal = (trail, goal) => { const trip = tripOf(trail); keep(trail, { ...trip, goals: trip.goals.filter((g) => g.id !== goal) }); };
  const setDone = (trail, goal, done = true) => { const trip = tripOf(trail); keep(trail, { ...trip, goals: trip.goals.map((g) => (g.id === goal ? { ...g, done } : g)) }); };

  // For the box about a place, and the list of camps on a trail's page.
  function goalButton(p, trail) {
    const same = tripOf(trail).goals.find((g) => g.at[0] === p.at[0] && g.at[1] === p.at[1]);
    const b = button(same ? "Remove goal" : "Set as goal", () => {
      if (same) dropGoal(trail, same.id); else addGoal(trail, p.at, p);
      if (pointPopup.isOpen()) pointPopup.remove();
      page.refresh();
    }, "link goal");
    return b;
  }

  // ---------- on the map ----------
  const popup = new maplibregl.Popup({ className: "point", maxWidth: "270px", offset: 12, closeOnClick: true });
  function draw() {
    const show = (trail) => days(trail).list.map(({ goal, n }) => shape("Point", goal.at, { goal: goal.id, trail, icon: `goal ${goal.done ? "#6a736d" : "#1d2a24"} Day ${n}` }));
    const chosen = state.selected;
    app.whenReady(() => map.getSource("mine").setData(collection([...markers().map((m) => shape("Point", m.at, { marker: m.id, icon: "pin #b3261e" })), ...(chosen ? show(chosen) : [])])));
  }
  // Out from under the page, with room above the place for the box.
  function open(at, ...kids) {
    popup.setLngLat(at).setDOMContent(h("div", { className: "menu" }, kids)).addTo(map);
    app.setPanel(false);
    app.goTo(at, 0, 100);
  }
  const close = () => popup.remove();

  // What someone gets for holding a finger on the map.
  function menu(at) {
    let trail = state.selected;
    if (!trail) {
      const close = trails.filter((t) => state.shown.has(t.id)).map((t) => ({ id: t.id, metres: measure.nearest(t.lines, at).metres })).sort((a, b) => a.metres - b.metres)[0];
      if (close?.metres < 5000) trail = close.id;
    }
    const spot = trail && placeOn(trail, at), mile = trail && page.mileOn(trail, spot.mile), camp = trail && page.campAt(trail, mile);
    app.pointPopup.remove();
    open(at, trail && h("p", {}, h("b", {}, `Mile ${mi(mile)}`), ` of the ${byId.get(trail).name}, ${measure.away(spot.metres)}`), trail && h("p", { className: "far" }, `${camp.name}: ${camp.means}`),
      trail && button("Set as goal", () => { close(); addGoal(trail, at); if (!state.selected) app.select(trail); }, "main"),
      trail && button("Start my trip here", () => { close(); keep(trail, { ...tripOf(trail), start: { at, mile: spot.mile } }); say(`Your trip starts at mile ${mi(mile)}.`); }),
      button("Add a marker", () => edit(null, at)));
  }
  function edit(marker, at = marker.at) {
    const name = h("input", { type: "text", maxLength: 60, value: marker?.name ?? "", placeholder: "Spring, blowdown, view", ariaLabel: "Name of this marker" });
    const form = h("form", {}, h("label", {}, "Marker name", name), h("button", { className: "main" }, "Save"), marker && button("Delete marker", () => { close(); keepMarkers(markers().filter((m) => m.id !== marker.id)); }, "link"));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = name.value.trim() || "Marker";
      keepMarkers(marker ? markers().map((m) => (m.id === marker.id ? { ...m, name: text } : m)) : [...markers(), { id: id(), at, name: text, date: Date.now() }]);
      close();
    });
    open(at, form);
    if (!marker) name.focus({ preventScroll: true });
  }
  // Someone tapped one of their own places.
  function tapped({ marker, goal, trail }) {
    if (marker) return edit(markers().find((m) => m.id === marker));
    const row = days(trail).list.find((r) => r.goal.id === goal);
    open(row.goal.at, h("p", {}, h("b", {}, `Day ${row.n}: ${row.goal.name || `mile ${mi(row.goal.mile)}`}`)), h("p", { className: "far" }, `${row.camp.name}: ${row.camp.means}`), button("Remove goal", () => { close(); dropGoal(trail, goal); }));
  }

  // ---------- the page ----------
  const facts = (day) => `${mi(day.miles)} miles, ${Math.round(day.up).toLocaleString("en-US")} ft up, about ${ahead.time(day.hours)}`;
  function render(box) {
    const trail = state.selected;
    if (!trail) return box.replaceChildren(h("h2", {}, "Plan"), h("p", {}, "Choose a trail first. Then hold your finger on the map, or tap a camp, to set a goal for each day."), button("Choose a trail", () => app.showTab("trails"), "main"));
    const { list, start, from, rest } = days(trail), { loop } = page.about(trail);
    box.replaceChildren(...[
      h("h2", {}, byId.get(trail).name),
      h("p", {}, start ? `Your trip starts at mile ${mi(from)}. ` : "Your trip starts at mile 0. ", start ? button("Start at mile 0", () => keep(trail, { ...tripOf(trail), start: null }), "link") : "To change that, hold your finger on the map."),
      ...list.map(({ goal, n, day, behind, camp }) => h("section", { className: `day${goal.done ? " done" : ""}` },
        h("h3", {}, `Day ${n}: ${goal.name ? `${goal.name}, ` : ""}mile ${mi(goal.mile)}`),
        behind ? h("p", { className: "alert" }, "This is behind the start of your trip, the way the trail runs now.") : h("p", {}, facts(day)),
        day && h("p", {}, day.water ? `${day.water} ${day.water === 1 ? "place" : "places"} with water. The longest dry stretch is ${mi(day.dry)} miles.` : "No clean water is mapped on this day."),
        day && h("p", {}, day.last ? `Last reliable water: ${day.last.p.name || day.last.p.kind.toLowerCase()}, ${day.last.before < 0.1 ? "at the goal" : `${mi(day.last.before)} miles before the goal`}.` : "No reliable water on this day."),
        h("p", { className: camp.camp === "no" ? "alert" : "" }, h("i", { className: `camp ${camp.camp}` }), ` ${camp.name}: ${camp.means}.${goal.metres > 150 ? ` The goal is ${measure.away(goal.metres).replace(" away", "")} from the trail.` : ""}`),
        h("p", { className: "acts" }, button("Show", () => app.goTo(goal.at, 14), "link"), button(goal.done ? "Not done yet" : "Done", () => setDone(trail, goal.id, !goal.done), "link"), button("Remove", () => dropGoal(trail, goal.id), "link")))),
      !list.length && h("p", {}, "Hold your finger on the map where you want to stop for the night, or tap a camp and choose “Set as goal”. The first goal is for today, the next one for tomorrow."),
      list.length > 0 && rest && h("p", {}, `After that, ${facts(rest)} to the ${loop ? "place where you started" : "end of the trail"}.`),
      h("p", { className: "small" }, "Camping rules and water ratings come from public maps. Check them with the office on the trail’s page."),
    ].flat().filter(Boolean));
  }

  return { draw, menu, tapped, today, setDone, goalButton, render, markers, removeMarker: (m) => keepMarkers(markers().filter((o) => o.id !== m)), edit };
};
