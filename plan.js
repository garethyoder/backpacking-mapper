"use strict";
// Trips and their pages: a goal for each day, on the map and in the list. Also the markers that someone sets. Goals and markers
// are places on the ground, so turning the trail around does not move them. What a trip is, and keeping it, is in trips.js.
window.planner = function ({ app, say, others, onChange }) {
  const { map, page, phone, state, trails, byId, shape, collection, pointPopup } = app;
  const { ahead, store, measure, trips, reviews, el: h } = window, { button, twice } = h, { tell, live } = h.news(), $ = (id) => document.getElementById(id);
  const markers = () => store.read("markers", []);
  const mi = (v) => v.toFixed(1).replace(".0", ""), count = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`, big = (text) => text[0].toUpperCase() + text.slice(1);
  const newId = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  // A phone has no right button.
  const point = () => (phone.matches ? "hold your finger on the map" : "right-click the map"), press = () => (phone.matches ? "tap" : "click");
  const kept = (yes) => { if (!yes) say("This was not saved. Your device may be out of space."); return yes; };
  // Days are kept as 2027-06-12: the date where someone is, not the one in some other part of the world.
  const dayOf = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  const noon = (day) => new Date(`${day}T12:00`), later = (day, n) => { const date = noon(day); date.setDate(date.getDate() + n); return dayOf(date); };
  const written = (day, how = { dateStyle: "medium" }) => noon(day).toLocaleDateString("en-US", how);

  let open = null; // the trip whose page is open
  const inView = () => (document.body.dataset.tab === "plan" ? trips.get(open) : null);
  // The trip on the map: the one whose page is open, or else the one that the chosen trail's goals go to.
  const shown = () => inView() ?? (state.selected && trips.current(state.selected)) ?? null;

  // ---------- the days of a trip ----------
  // Its goals with their miles, in the order they are reached, counted the way the trip goes.
  function days({ trail, back, start, goals }) {
    const { route, loop, stops } = page.about(trail, back), from = start ? page.mileOn(trail, start.mile, back) : 0;
    const list = ahead.inOrder(route, loop, from, goals.map((g) => ({ ...g, mile: page.mileOn(trail, g.mile, back) }))).map((g) => (loop && g.far < 0.05 ? { ...g, far: route.miles } : g)).sort((a, b) => a.far - b.far);
    let last = from, reached = 0;
    const out = list.map((goal, i) => {
      const row = { goal, n: i + 1, from: last, to: goal.mile, behind: goal.far < -0.05, camp: page.campAt(trail, goal.mile, back) };
      if (!row.behind) { row.day = ahead.day(route, loop, last, goal.mile === last && loop ? last - 1e-6 : goal.mile, stops); last = goal.mile; reached = goal.far; }
      return row;
    });
    const end = loop ? from : route.miles, left = loop ? route.miles - reached : route.miles - last;
    return { list: out, from, loop, rest: left > 0.1 ? ahead.day(route, loop, last, end, stops) : null };
  }
  // How long a trip is. What is left after the last goal belongs to it if it leads back to the start, or if it is no more than a
  // day's walk. On a long trail, people get off somewhere.
  const LAST = 15; // miles
  function size(trip) {
    const { list, loop, rest } = days(trip), all = list.filter((row) => row.day).map((row) => row.day.miles);
    if (rest && (loop || rest.miles <= LAST)) all.push(rest.miles);
    return { days: all.length, miles: all.reduce((a, b) => a + b, 0) || rest?.miles || 0 };
  }
  // The first goal that is not done, seen from where someone is now.
  function today(trail, mile) {
    const trip = trips.current(trail);
    if (!trip) return { count: 0 };
    const { list } = days(trip), row = list.find(({ goal }) => !goal.done);
    if (!row) return { trip, count: list.length };
    // The trail can run the other way for a moment, while someone looks at another trip.
    const { route, loop, stops } = page.about(trail, trip.back), here = trip.back === page.isBack(trail) ? mile : route.miles - mile;
    let far = ahead.distance(route, loop, here, row.goal.mile);
    // On a loop everything is ahead, but a goal that was just passed is behind.
    if (loop && far > route.miles - 2) far -= route.miles;
    return { ...row, trip, count: list.length, ahead: far, left: far > 0 ? ahead.day(route, loop, here, row.goal.mile, stops) : null };
  }

  // ---------- changes ----------
  function change(id, more, typing) {
    const trip = trips.get(id); // gone, if someone deleted it in another window
    return Boolean(trip) && kept(trips.save({ ...trip, ...more }, typing));
  }
  // Changes the trip that the goals of a trail go to. A trail that has none gets one.
  function plan(trail, more) {
    const trip = trips.current(trail) ?? trips.make(trail, { back: page.isBack(trail) });
    if (!kept(trips.save({ ...trip, ...more(trip) }))) return null;
    if (inView() && open !== trip.id) show(trip.id);
    return trips.get(trip.id);
  }
  function placeOn(trail, at, p) {
    const { route } = page.about(trail), own = p?.near.find(([t, , mile]) => t === trail && mile !== null);
    if (own) return { mile: own[2], metres: own[1] };
    const { mile, metres } = measure.mileAt(route, at);
    return { mile: page.turnMile(trail, mile), metres };
  }
  function addGoal(trail, at, p) {
    const goal = { id: newId(), at, ...placeOn(trail, at, p), name: p ? p.name || p.kind : "" }, trip = plan(trail, ({ goals }) => ({ goals: [...goals, goal] }));
    if (!trip) return;
    const row = days(trip).list.find((r) => r.goal.id === goal.id), where = goal.name || `mile ${mi(row.goal.mile)}`;
    say(`Goal set for day ${row.n}${trip.name ? ` of ${trip.name}` : ""}: ${row.behind ? `${where}. It is behind the start of your trip.` : `${mi(row.day.miles)} miles, to ${where}.`}`);
  }
  const dropGoal = ({ id, goals }, goal) => change(id, { goals: goals.filter((g) => g.id !== goal) });
  const setDone = ({ id, goals }, goal, done = true) => change(id, { goals: goals.map((g) => (g.id === goal ? { ...g, done } : g)) });

  function show(id) {
    const trip = trips.get(id);
    open = id;
    if (!trip.finished) trips.choose(trip);
    if (state.selected !== trip.trail) app.select(trip.trail, true);
    app.showTab("plan");
  }
  // An empty one that is still there is used first.
  function create(trail) {
    const empty = trips.planned().find((t) => t.trail === trail && !t.name && !t.date && !t.note && !t.start && !t.goals.length), trip = empty ?? trips.make(trail, { back: page.isBack(trail) });
    if (empty || kept(trips.save(trip))) show(trip.id);
  }
  // The day and the miles are a guess. The page has them in fields, to be corrected.
  function complete(id) {
    const trip = trips.get(id), { days: n, miles } = size(trip), now = dayOf(new Date()), end = trip.date ? later(trip.date, Math.max(0, n - 1)) : now;
    if (!change(id, { finished: { date: end < now ? end : now, miles: Number(miles.toFixed(1)) } })) return;
    show(id);
    $("plan").scrollTop = 0;
    say("Completed. Correct the day or the miles if they are off, and rate the trail.");
  }
  function again(trip) {
    const next = trips.again(trip);
    if (kept(trips.save(next))) { show(next.id); say("This is a new trip with the same goals."); }
  }

  // The trail runs the way of the trip on the map. Without one, it runs the way someone last chose for it.
  let turning = false;
  const ways = () => new Set(store.read("turned", []));
  function align() {
    const trail = state.selected, trip = shown();
    if (!trail || (trip ? trip.back : ways().has(trail)) === page.isBack(trail)) return;
    turning = true;
    page.turn();
    turning = false;
  }
  // When someone turns the trail around, their trip turns with it.
  function turned(trail) {
    if (turning) return;
    const back = page.isBack(trail), own = ways(), trip = trips.current(trail);
    if (back) own.add(trail); else own.delete(trail);
    store.write("turned", [...own]);
    if (trip && trip.back !== back) change(trip.id, { back });
  }

  // ---------- on a trail's page ----------
  // For the box about a place, and the list of camps.
  function goalButton(p, trail) {
    const same = () => trips.current(trail)?.goals.find((g) => g.at[0] === p.at[0] && g.at[1] === p.at[1]);
    const made = button("", () => {
      const goal = same();
      if (pointPopup.isOpen()) pointPopup.remove();
      if (goal) dropGoal(trips.current(trail), goal.id); else addGoal(trail, p.at, p);
    }, "link goal");
    return live(made, () => { made.textContent = same() ? "Remove goal" : "Set as goal"; });
  }
  function tripButton(trail) {
    const made = button("", () => { const trip = trips.current(trail); if (trip) show(trip.id); else create(trail); }, "trip");
    return live(made, () => { made.textContent = trips.current(trail) ? "My trip" : "Plan a trip"; });
  }
  const rated = ({ review: { stars } }) => `Your rating: ${stars.toFixed(1)}`;
  // The heart beside its name, and when someone walked it.
  function head() {
    const trail = byId.get(state.selected), walks = trail ? trips.completed(trail.id) : [];
    h.put($("trail-heart"), trail && app.heart(trail));
    h.put($("trail-walked"), walks.length > 0 && button(`✓ Walked ${walks.length > 1 ? `${walks.length} times, last on ` : ""}${written(walks[0].finished.date)}`, () => show(walks[0].id), "link walked"), walks[0]?.review && ` ${rated(walks[0])}`);
    const one = trail && reviews.of(trail.id);
    if (trail) $("trail-rating").replaceChildren(...(one?.enough ? ["Rated ", h("b", {}, one.average), ` by hikers, from ${one.from}`] : ["Popularity: ", app.popularity(trail), " (readers on Wikipedia)"]));
  }

  // ---------- on the map ----------
  const popup = new maplibregl.Popup({ className: "point", maxWidth: "270px", offset: 12, closeOnClick: true });
  function draw() {
    const trip = shown(), goals = trip ? days(trip).list : [], taken = new Set(goals.map(({ goal }) => String(goal.at)));
    const hearts = trips.favorites().places.map((one) => ({ id: one.id, at: trips.placeOf(one)?.at ?? one.at })).filter(({ at }) => !taken.has(String(at)));
    app.whenReady(() => map.getSource("mine").setData(collection([
      ...hearts.map(({ id, at }) => shape("Point", at, { favorite: id, icon: "heart #c2255c" })),
      ...markers().map((m) => shape("Point", m.at, { marker: m.id, icon: "pin #b3261e" })),
      ...goals.map(({ goal, n }) => shape("Point", goal.at, { goal: goal.id, trip: trip.id, icon: `goal ${goal.done || trip.finished ? "#6a736d" : "#1d2a24"} Day ${n}` })),
    ])));
  }
  function box(at, ...kids) {
    popup.options.anchor = undefined; // wherever there is room
    popup.setLngLat(at).setDOMContent(h("div", { className: "menu" }, kids)).addTo(map);
    if (!phone.matches) return app.bringIn(popup);
    // Out from under the page, with room above the place for the box.
    app.setPanel(false);
    app.goTo(at, 0, 100);
  }
  const close = () => popup.remove();

  // What someone gets for holding a finger on the map, or for a right-click.
  function menu(at) {
    let trail = state.selected;
    if (!trail) {
      const near = trails.filter((t) => state.shown.has(t.id)).map((t) => ({ id: t.id, metres: measure.nearest(t.lines, at).metres })).sort((a, b) => a.metres - b.metres)[0];
      if (near?.metres < 5000) trail = near.id;
    }
    const spot = trail && placeOn(trail, at), mile = trail && page.mileOn(trail, spot.mile), camp = trail && page.campAt(trail, mile);
    pointPopup.remove();
    box(at, trail && h("p", {}, h("b", {}, `Mile ${mi(mile)}`), ` of the ${byId.get(trail).name}, ${measure.away(spot.metres)}`), trail && h("p", { className: "far" }, `${camp.name}: ${camp.means}`),
      trail && button("Set as goal", () => { close(); addGoal(trail, at); if (!state.selected) app.select(trail); }, "main"),
      trail && button("Start my trip here", () => { close(); if (plan(trail, () => ({ start: { at, mile: spot.mile } }))) say(`Your trip starts at mile ${mi(mile)}.`); }),
      button("Add a marker", () => edit(null, at)));
  }
  function keepMarkers(list) { if (kept(store.write("markers", list))) trips.tell(); }
  function edit(marker, at = marker.at) {
    const name = h("input", { type: "text", maxLength: 60, value: marker?.name ?? "", placeholder: "Spring, blowdown, view", ariaLabel: "Name of this marker" });
    const form = h("form", {}, h("label", {}, "Marker name", name), h("button", { className: "main" }, "Save"), marker && button("Delete marker", () => { close(); keepMarkers(markers().filter((m) => m.id !== marker.id)); }, "link"));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = name.value.trim() || "Marker";
      keepMarkers(marker ? markers().map((m) => (m.id === marker.id ? { ...m, name: text } : m)) : [...markers(), { id: newId(), at, name: text, date: Date.now() }]);
      close();
    });
    box(at, form);
    if (!marker) name.focus({ preventScroll: true });
  }
  // Someone pressed one of their own places.
  function tapped({ marker, favorite, goal, trip: id }) {
    if (marker) return edit(markers().find((m) => m.id === marker));
    if (favorite) return showFavorite(trips.favorites().places.find((one) => one.id === favorite));
    const trip = trips.get(id), row = days(trip).list.find((r) => r.goal.id === goal);
    box(row.goal.at, h("p", {}, h("b", {}, `Day ${row.n}: ${row.goal.name || `mile ${mi(row.goal.mile)}`}`)), h("p", { className: "far" }, `${row.camp.name}: ${row.camp.means}`),
      !inView() && button("Open this trip", () => { close(); show(id); }), !trip.finished && button("Remove goal", () => { close(); dropGoal(trips.get(id), goal); }));
  }
  // `far` is for the list, where the place can be anywhere.
  function showFavorite(one, far) {
    const p = trips.placeOf(one);
    if (far) app.goTo(p?.at ?? one.at, 14, phone.matches ? 90 : 0);
    if (p) { app.turnOn(p); if (far) app.showPoint(p); else app.pick(p); return; }
    box(one.at, h("p", {}, h("b", {}, one.name || one.kind)), h("p", { className: "far" }, "The map no longer has this place."), button("Remove favorite", () => { close(); trips.forget(one.id); }));
  }

  // ---------- the page with all trips ----------
  function listPage() {
    const trail = byId.get(state.selected), past = trips.completed(), next = trips.planned(), some = next.length + past.length > 0;
    const row = (trip) => {
      const { days: n, miles } = size(trip), made = button("", () => show(trip.id), "place"), own = byId.get(trip.trail);
      const told = trip.finished ? `${written(trip.finished.date)}: ${mi(trip.finished.miles)} miles` : `${trip.date ? `${written(trip.date)}: ` : ""}${trip.goals.length ? `${count(n, "day")}, ${mi(miles)} miles` : "no goals yet"}`;
      made.append(h("span", {}, h("b", {}, trip.name || own.name), trip.name && h("small", {}, own.name), h("small", {}, big(told)), trip.finished && trip.review && h("small", {}, rated(trip))));
      return h("li", {}, made);
    };
    const start = trail ? button(`New trip: ${trail.name}`, () => create(trail.id), "main big")
      : h("section", { className: "start" }, h("p", {}, `A trip has a goal for each day, such as a camp. ${some ? "For a new one, choose" : "Choose"} a trail first.`), button("Choose a trail", () => app.showTab("trails"), some ? "" : "main"));
    return [
      h("h2", {}, "My trips"),
      (trail || !some) && start,
      next.length > 0 && [h("h3", {}, "Planned"), h("ul", { className: "trips" }, next.map(row))],
      past.length > 0 && [h("h3", {}, "Completed"), h("p", {}, `${count(past.length, "trip")}, ${mi(past.reduce((sum, trip) => sum + trip.finished.miles, 0))} miles in all`), h("ul", { className: "trips" }, past.map(row))],
      !trail && some && start,
      others(),
    ];
  }

  // ---------- the page of one trip ----------
  const facts = (day) => `${mi(day.miles)} miles, ${Math.round(day.up).toLocaleString("en-US")} ft up, about ${ahead.time(day.hours)}`;
  function dayRows(trip) {
    const { list, rest, loop } = days(trip), { finished } = trip;
    return [
      ...list.map(({ goal, n, day, behind, camp }) => h("section", { className: `day${goal.done && !finished ? " done" : ""}` },
        h("h3", {}, `Day ${n}: ${goal.name ? `${goal.name}, ` : ""}mile ${mi(goal.mile)}`),
        behind ? h("p", { className: "alert" }, "This is behind the start of your trip, the way it goes now.") : h("p", {}, `${trip.date ? `${written(later(trip.date, n - 1), { weekday: "short", month: "short", day: "numeric" })}: ` : ""}${facts(day)}`),
        day && h("p", {}, day.water ? `${day.water} ${day.water === 1 ? "place" : "places"} with water. The longest dry stretch is ${mi(day.dry)} miles.` : "No clean water is mapped on this day."),
        day && h("p", {}, day.last ? `Last reliable water: ${day.last.p.name || day.last.p.kind.toLowerCase()}, ${day.last.before < 0.1 ? "at the goal" : `${mi(day.last.before)} miles before the goal`}.` : "No reliable water on this day."),
        h("p", { className: camp.camp === "no" ? "alert" : "" }, h("i", { className: `camp ${camp.camp}` }), ` ${camp.name}: ${camp.means}.${goal.metres > 150 ? ` The goal is ${measure.away(goal.metres).replace(" away", "")} from the trail.` : ""}`),
        h("p", { className: "acts" }, button("Show", () => app.goTo(goal.at, 14), "link"), !finished && [button(goal.done ? "Not done yet" : "Done", () => setDone(trips.get(trip.id), goal.id, !goal.done), "link"), button("Remove", () => dropGoal(trips.get(trip.id), goal.id), "link")]))),
      list.length > 0 && rest && !finished && h("p", {}, `After that, ${facts(rest)} to the ${loop ? "place where you started" : "end of the trail"}.`),
      !list.length && !finished && h("p", {}, `${big(point())} where you want to stop for the night, or ${press()} a camp and choose “Set as goal”. The first goal is for the first day, the next one for the second.`),
    ].flat().filter(Boolean);
  }
  // What people type is kept with every key, because a phone can close the page at any time.
  function field(label, set, keep, tag = "input") {
    const made = h(tag, set);
    made.addEventListener("input", () => keep(made.value));
    return h("label", { className: "field" }, label, made);
  }
  const dated = (keep) => (day) => { if (!day || day > "1900") keep(day); }; // while someone types a year, it begins with 0002
  // Stars for a trail, after it was walked. With them comes room for a comment.
  function reviewCard({ id, review }) {
    const write = (more, typing) => change(id, { review: { stars: 0, text: "", posted: null, ...trips.get(id)?.review, ...more } }, typing), foot = h("div");
    const post = (posted) => { if (write({ posted })) { say(posted ? "Posted. Other hikers can see it once your device has a connection." : "Other hikers no longer see it."); reviews.refresh(); } };
    // What is typed goes to others only with a button, so that nobody reads half a sentence.
    function fill() {
      const { stars, text, posted } = trips.get(id)?.review ?? {}, now = { stars, text: text?.trim() }, same = posted?.stars === now.stars && posted?.text === now.text;
      if (!stars) return;
      const small = (words) => h("p", { className: "small" }, words), remove = twice("Remove rating", "Really remove it?", () => { if (change(id, { review: null }) && posted) reviews.refresh(); });
      if (!reviews.able) return foot.replaceChildren(small("Other hikers do not see this."), h("p", { className: "acts" }, remove));
      if (!reviews.signedIn()) return foot.replaceChildren(small("This is saved with your trip. Sign in to show it to other hikers."), h("p", { className: "acts" }, button("Sign in", () => window.account.signIn(), "link"), remove));
      foot.replaceChildren(small(same ? "Other hikers can see this, with the month of your walk and without your name." : posted ? "Other hikers still see what you posted before." : "Only you can see this so far. Others see it without your name, with the month of your walk."),
        ...(same ? [] : [button(posted ? "Post changes" : "Post for other hikers", () => post(now), "main")]),
        h("p", { className: "acts" }, ...(posted ? [button("Stop showing it", () => post(null), "link")] : []), remove));
    }
    fill();
    return h("section", { className: "card" }, h("h3", {}, "Rate this trail"),
      h.stars(review ? "Your stars" : "How did you like it?", review?.stars ?? 0, (stars) => { if (!write({ stars })) render(); }),
      review && field("Comments", { rows: 4, maxLength: 2000, value: review.text, placeholder: "What was good, what was hard, what to know before you go" }, (text) => { write({ text }, true); fill(); }, "textarea"),
      foot);
  }
  function tripPage(trip) {
    const { id, finished, start } = trip, trail = byId.get(trip.trail), { list, from } = days(trip), done = list.length > 0 && list.every(({ goal }) => goal.done), rows = h("div"), way = page.wayOf(trip.trail, trip.back);
    const type = (more) => change(id, more, true), fill = () => rows.replaceChildren(...dayRows(trips.get(id) ?? trip));
    const correct = (more) => { const { finished: was } = trips.get(id) ?? {}; if (was) type({ finished: { ...was, ...more } }); };
    fill();
    return [
      button("‹ All my trips", all, "link"),
      h("h2", {}, trail.name),
      finished && h("section", { className: "card" }, h("h3", { className: "walked" }, "✓ Completed"),
        h("div", { className: "fields" }, field("Last day", { type: "date", value: finished.date }, dated((date) => { if (date) correct({ date }); })),
          field("Miles", { type: "number", min: 0, step: 0.1, inputMode: "decimal", value: finished.miles }, (miles) => { if (Number(miles) > 0) correct({ miles: Number(miles) }); })),
        h("p", { className: "acts" }, button("Walk it again", () => again(trips.get(id)), "link"), button("Undo", () => { if (change(id, { finished: null })) show(id); }, "link"))),
      finished && reviewCard(trip),
      !finished && done && h("section", { className: "card" }, h("p", {}, h("b", {}, "You have reached every goal of this trip.")), button("Mark as completed", () => complete(id), "main")),
      h("div", { className: "fields" }, field("Name", { type: "text", maxLength: 60, value: trip.name, placeholder: "With the kids" }, (name) => type({ name: name.trim() })),
        field("First day", { type: "date", value: trip.date }, dated((date) => { type({ date }); fill(); }))),
      h("p", {}, finished ? `You started at mile ${mi(from)} and walked ${way}.` : `You start at mile ${mi(from)} and walk ${way}. To start somewhere else, ${point()}.`),
      h("p", { className: "acts" }, !finished && button("Reverse", () => page.turn(), "link"), !finished && start && button("Start at mile 0", () => change(id, { start: null }), "link"), button("Trail’s page", () => app.showTab("trails"), "link")),
      rows,
      field("Note", { rows: 3, maxLength: 2000, value: trip.note, placeholder: "Where to leave the car, who is coming, what to bring" }, (note) => type({ note }), "textarea"),
      !finished && !done && button("Mark as completed", () => complete(id)),
      h("p", { className: "acts" }, twice("Delete this trip", "Really delete it?", () => { open = null; trips.remove(id); })),
      h("p", { className: "small" }, "Camping rules and water ratings come from public maps. Check them with the office on the trail’s page."),
    ];
  }

  // ---------- both pages ----------
  let seen = null; // which page it was the last time
  function render() {
    const room = $("plan"), trip = trips.get(open), same = seen === (trip?.id ?? ""), inside = room.contains(document.activeElement), { scrollTop } = room;
    if (!trip) open = null;
    seen = trip?.id ?? "";
    if (!same && inside) document.activeElement.blur();
    h.put(room, trip ? tripPage(trip) : listPage());
    room.scrollTop = same ? scrollTop : 0;
    if (!same && inside) room.querySelector("button")?.focus({ preventScroll: true });
  }
  function all() { open = null; align(); draw(); render(); }
  // Someone comes to the pages. The trip of the trail on the map is the one they want, if it has one.
  function enter() {
    if (trips.get(open)?.trail !== state.selected) open = (state.selected && trips.current(state.selected)?.id) || null;
    render();
  }

  function changed(typing) {
    tell(); head();
    if (typing) return;
    align(); draw(); onChange();
  }
  trips.watch(changed);
  reviews.watch(head);
  // The map can be open in two windows.
  addEventListener("storage", (e) => { if (e.key === null || ["mapper-my-trips", "mapper-favorites", "mapper-markers"].includes(e.key)) trips.tell(); });

  return {
    draw, align, turned, head, menu, tapped, today, setDone, complete, goalButton, tripButton, showFavorite, render, enter, all, markers, edit,
    removeMarker: (m) => keepMarkers(markers().filter((o) => o.id !== m)),
    get trail() { return trips.get(open)?.trail; },
  };
};
