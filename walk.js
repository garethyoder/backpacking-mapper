"use strict";
// Walking mode: where someone is, which way they face, and what lies ahead.
window.walker = function ({ app, plan, recorder, say, practiceActs }) {
  const { map, page, trails, byId, calm, shape, collection, levels, levelOf } = app;
  const { ahead, measure, store, el: h } = window, $ = (id) => document.getElementById(id);
  const FAR = 4800; // metres: beyond this, someone is not on their way back to the trail but somewhere else
  const mi = (v) => v.toFixed(1).replace(".0", ""), feetOf = (v) => `${Math.round(v).toLocaleString("en-US")} ft`;
  const button = (text, what, className = "") => { const b = h("button", { type: "button", className }, text); b.addEventListener("click", what); return b; };

  let on = false, id = null, practice = false, watch = null, asked = 0;
  let fix = null, mile = null, off = false, wasOn = false, away = null, problem = null, backward = false;
  let strays = ahead.strays(), wayCheck = ahead.wayCheck();
  let heading = null, felt = 0, raw = null, needsTap = false, listening = false; // the compass
  let following = false, northUp = false, touching = false, shown = null, settled = false, frame = 0, last = 0, labelled = 0;
  let keepOn = store.read("keep-on", false), lock = null, lockSaid = "";

  // ---------- where ----------
  const PROBLEMS = {
    1: "This phone does not let the map see where you are. Allow location for it in the phone’s settings, then start again.",
    2: "The phone cannot find its position yet. It works best under open sky.",
    3: "Still looking for a GPS signal.",
  };
  function startWatch() {
    stopWatch();
    if (practice || !navigator.geolocation) return;
    asked = Date.now();
    // The time comes from the clock: what phones put on a position is not always in the same unit.
    watch = navigator.geolocation.watchPosition(({ coords: c }) => feed({ spot: [c.longitude, c.latitude], accuracy: c.accuracy, altitude: c.altitude, course: c.heading, speed: c.speed, time: Date.now() }),
      (e) => { problem = PROBLEMS[e.code]; drawTop(); }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 });
  }
  // Some phones stop telling where they are, for example just after the app was opened again. Then ask once more.
  // The first search for satellites can take a while, so that one is left alone for longer.
  setInterval(() => {
    if (watch === null || document.visibilityState !== "visible") return;
    const heard = fix && fix.time >= asked;
    if (Date.now() - (heard ? fix.time : asked) > (heard ? 6000 : 45000)) startWatch();
  }, 2000);
  function stopWatch() { if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; }

  function feed(next) {
    if (!on) return;
    problem = null;
    fix = next;
    const { route, loop, trail } = page.about(id), main = measure.mileAt(route, fix.spot, mile, loop), any = measure.nearest(trail.lines, fix.spot);
    const was = off;
    away = { ...any, main: main.metres, bearing: measure.bearing(fix.spot, any.spot) };
    off = strays(any.metres, fix.accuracy);
    // Off the trail, the mile stays the one closest to where someone is.
    mile = main.mile;
    if (!off && main.metres < Math.max(ahead.OFF, fix.accuracy)) { wasOn = true; backward = wayCheck(route, loop, mile); } else wayCheck.pause();
    if (off && !was && wasOn && any.metres < FAR) navigator.vibrate?.([400, 200, 400]);
    // Without a compass, the way someone moves is the way they face.
    if (Date.now() - felt > 3000 && Number.isFinite(fix.course) && fix.speed > 0.7) heading = fix.course;
    recorder.feed(fix, !off && main.metres < ahead.OFF ? measure.heightAt(route, mile) : Number.isFinite(fix.altitude) ? fix.altitude * 3.281 : null);
    if (app.state.selected === id) page.follow(mile);
    drawMe();
    drawTop();
    if (drawn === null || Math.abs(mile - drawn) >= 0.01 || was !== off) draw();
    move();
  }

  // ---------- which way ----------
  // Two ways to ask how far the screen is turned. They do not always agree, and this is the one that starts from upright.
  const angle = () => window.orientation ?? screen.orientation?.angle ?? 0;
  function feel(event) {
    const found = ahead.compass(event, angle());
    if (found === null || practice) return;
    raw = { heading: found, accuracy: event.webkitCompassAccuracy ?? null, kind: Number.isFinite(event.webkitCompassHeading) ? "iPhone" : "Android" };
    const north = ahead.circle(found + ahead.declination(fix?.spot ?? map.getCenter().toArray()));
    // A compass trembles. Follow it closely when it turns, and calmly when it does not.
    heading = heading === null || !felt ? north : ahead.toward(heading, north, Math.abs(ahead.turnFrom(heading, north)) > 25 ? 0.35 : 0.12);
    felt = Date.now();
    if (needsTap) { needsTap = false; drawTop(); }
    if (on) move();
  }
  const EVENT = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
  function listen() { if (!listening) { addEventListener(EVENT, feel); listening = true; } }
  // An iPhone asks its owner first, and only when they tap something. Some other browsers have the question too, and
  // answer no while the compass works. So listen in any case: the first reading takes the message away.
  async function askCompass() {
    listen();
    const ask = window.DeviceOrientationEvent?.requestPermission;
    if (!ask) return;
    try { needsTap = (await ask.call(window.DeviceOrientationEvent)) !== "granted" && !felt; } catch { needsTap = !felt; }
    drawTop();
  }

  // ---------- the camera ----------
  const facing = () => (northUp ? 0 : heading ?? 0);
  // Low on the screen, in the middle of what is not covered, so that most of the map shows what is ahead.
  function middle() {
    const { width, height } = map.getContainer().getBoundingClientRect(), { left, bottom } = app.hooks.cover(), high = $("walk-top").children.length ? $("walk-top").getBoundingClientRect().bottom : 60, room = Math.max(40, height - bottom - high);
    return [(width + left) / 2 - width / 2, high + room * (northUp ? 0.5 : 0.68) - height / 2];
  }
  // The center that puts a spot at some place on the screen, when the map is turned.
  function centerFor(spot, bearing, zoom) {
    const [right, down] = middle(), b = (bearing * Math.PI) / 180, size = 512 * 2 ** zoom, at = maplibregl.MercatorCoordinate.fromLngLat(spot);
    const x = at.x - (right * Math.cos(b) - down * Math.sin(b)) / size, y = at.y - (right * Math.sin(b) + down * Math.cos(b)) / size;
    return new maplibregl.MercatorCoordinate(x, y).toLngLat();
  }
  function move() { if (!frame && on) { last = performance.now(); frame = requestAnimationFrame(step); } }
  function step(time) {
    frame = 0;
    if (!on || !fix) return;
    if (!shown) settled = false;
    const passed = Math.min(time - last, 200) / 1000, zoom = map.getZoom();
    last = time;
    drawArrow();
    if (!following || touching) return;
    const goal = { spot: fix.spot, bearing: facing() };
    shown ??= { spot: map.getCenter().toArray(), bearing: map.getBearing() };
    const soft = (rate) => (calm ? 1 : 1 - Math.exp(-passed * rate)), turn = ahead.turnFrom(shown.bearing, goal.bearing), metres = measure.metresBetween(shown.spot, goal.spot);
    // Too small to see: let the phone rest until something changes.
    const still = Math.abs(turn) < 0.7 && metres < 0.4 * (59000 / 2 ** zoom) * 1.3;
    if (still && settled) return;
    settled = still;
    shown = still || metres > 5000 ? { ...goal, bearing: still ? shown.bearing : goal.bearing } : { bearing: ahead.toward(shown.bearing, goal.bearing, soft(7)), spot: [0, 1].map((d) => shown.spot[d] + (goal.spot[d] - shown.spot[d]) * soft(4)) };
    map.jumpTo({ center: centerFor(shown.spot, shown.bearing, zoom), bearing: shown.bearing });
    if (time - labelled > 1500) { labelled = time; app.placeLabels(); }
    if (!still) frame = requestAnimationFrame(step);
  }
  function follow(yes) {
    if (following === yes) { drawTools(); return; }
    following = yes;
    shown = null;
    if (yes && map.getZoom() < 14) map.jumpTo({ zoom: 15.2 });
    drawTools();
    if (yes) move(); else app.placeLabels();
  }
  // Two fingers zoom without letting go of the walker. One finger that drags looks around.
  map.on("touchstart", () => { touching = true; });
  for (const event of ["touchend", "touchcancel"]) map.on(event, (e) => { if (!e.originalEvent?.touches?.length) { touching = false; shown = null; move(); } });
  map.on("dragstart", (e) => { if (on && e.originalEvent && (e.originalEvent.touches?.length ?? 1) < 2) follow(false); });
  map.on("rotate", () => { $("compass").firstElementChild.style.transform = `rotate(${-map.getBearing()}deg)`; if (on) drawArrow(); });

  // ---------- on the map ----------
  const ME = '<svg viewBox="0 0 48 48" width="48" height="48"><path class="cone" d="M24 24 10 1a28 28 0 0 1 28 0z" fill="#1a73e8" opacity=".35"/><circle cx="24" cy="24" r="10" fill="#1a73e8" stroke="#fff" stroke-width="3.5"/><path d="M24 16.5l5 11-5-2.6-5 2.6z" fill="#fff"/></svg>';
  const spot = h("div", { className: "me" });
  spot.innerHTML = ME;
  const me = new maplibregl.Marker({ element: spot, rotationAlignment: "map", pitchAlignment: "map" });
  function drawMe() {
    const { spot: at, accuracy } = fix;
    me.setLngLat(at).addTo(map);
    const ring = Array.from({ length: 33 }, (_, i) => { const a = (i / 16) * Math.PI; return [at[0] + (accuracy * Math.sin(a)) / (111320 * Math.cos((at[1] * Math.PI) / 180)), at[1] + (accuracy * Math.cos(a)) / 111100]; });
    app.whenReady(() => map.getSource("me").setData(collection(on && accuracy > 8 ? [shape("Polygon", [ring])] : [])));
    drawArrow();
  }
  function drawArrow() {
    spot.classList.toggle("blind", heading === null);
    me.setRotation(heading ?? 0);
    const back = $("way-back");
    if (back && away) back.style.transform = `rotate(${away.bearing - map.getBearing()}deg)`;
  }
  function drawTrack() {
    app.whenReady(() => map.getSource("track").setData(collection(window.hikes.runs(recorder.points).filter((run) => run.length > 1).map((run) => shape("LineString", run.map((p) => p.slice(0, 2)))))));
  }

  // ---------- messages over the map ----------
  let said = "";
  function drawTop() {
    const box = $("walk-top"), rows = [];
    if (on) {
      const { trail } = page.about(id);
      if (practice) rows.push(["practice", "Practice, not your real position", ...practiceActs()]);
      if (problem) rows.push(["alert", problem]);
      if (fix && off) rows.push(["alert off", away.metres < 50 ? "You are almost back on the trail." : away.metres < FAR ? `You are ${measure.away(away.metres).replace(" away", "")} from the trail.` : `You are ${mi(away.metres / 1609.344)} miles from the ${trail.name}.`, "arrow"]);
      else if (backward) rows.push(["ask", "Your miles are counting backward.", ["Turn the trail around", () => page.turn()], ["No", () => { wayCheck.reset(); backward = false; drawTop(); }]]);
      if (needsTap) rows.push(["ask", "To turn the map with you, let it use the compass.", ["Turn on the compass", askCompass]]);
    }
    const key = JSON.stringify(rows);
    if (key === said) return;
    said = key;
    box.replaceChildren(...rows.map(([kind, text, ...acts]) => h("div", { className: kind, role: "status" }, acts[0] === "arrow" && arrow(), h("span", {}, text), acts.filter(Array.isArray).map(([name, what]) => button(name, what)))));
    drawArrow();
    refit(); // the messages cover some of the map
  }
  const arrow = () => { const a = h("i", { id: "way-back", ariaHidden: "true" }); a.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M12 2l7 18-7-4-7 4z" fill="currentColor"/></svg>'; return a; };
  function drawTools() {
    $("walk-tools").hidden = !on;
    $("recenter").hidden = following;
    $("compass").setAttribute("aria-pressed", !northUp);
    $("compass").setAttribute("aria-label", northUp ? "Turn the map with me" : "Keep north up");
  }
  $("compass").addEventListener("click", () => { northUp = !northUp; follow(true); drawTools(); refit(); if (needsTap && !northUp) askCompass(); });
  $("recenter").addEventListener("click", () => follow(true));

  // ---------- the sheet ----------
  let drawn = null, held = false;
  const sheet = $("walk"), glance = h("div", { className: "glance" }), more = h("div", { className: "more" });
  const grip = button("", () => app.setPanel(document.body.classList.contains("no-panel")), "grip");
  grip.setAttribute("aria-label", "Show more or less");
  glance.addEventListener("click", () => { if (on) grip.click(); });
  // What changes with every few steps is apart from the buttons, so that those stay put under a finger.
  const lists = h("div"), chartHost = h("div", { id: "walk-chart" }), tail = h("div");
  more.append(lists, chartHost, tail);
  sheet.append(grip, glance, more);
  let tailKey = "";
  function drawTail() {
    const key = JSON.stringify([practice, recorder.on, keepOn, lockSaid]);
    if (key !== tailKey) { tailKey = key; tail.replaceChildren(recordRow(), awakeRow(), stopRow(), h("p", { className: "small" }, "Water ratings are estimates, and springs can be dry. Carry a map on paper too.")); }
    const said = $("recorded");
    if (said) { const g = recorder.sum(); said.textContent = `Recording: ${mi(g.miles)} miles, ${feetOf(g.up)} up`; }
  }
  // Do not swap a button out from under a finger.
  sheet.addEventListener("pointerdown", () => { held = true; });
  for (const event of ["pointerup", "pointercancel"]) addEventListener(event, () => { if (held) { held = false; setTimeout(() => { if (stale) draw(); }, 50); } });
  let stale = false;

  const ratingOf = (p) => { const level = levels.find((l) => l.id === levelOf(p)); return level.id === "tap" ? `${p.kind}, may be off in winter` : level.row; };
  const nameOf = (p) => p.name || p.kind;
  const tile = (label, big, ...small) => h("div", { className: "tile" }, h("small", {}, label), h("b", {}, big), ...small.filter(Boolean).map((text) => h("span", {}, text)));
  const line = (s, more) => { const b = button("", () => { app.turnOn(s.p); app.goTo(s.p.at, 14.5); app.showPoint(s.p); }, "place"); b.append(h("img", { src: app.icon(s.p), alt: "" }), h("span", {}, h("b", {}, nameOf(s.p)), h("small", {}, more)), h("strong", {}, ahead.far(s.ahead), h("small", {}, `${feetOf(s.up)} up`))); return h("li", {}, b); };

  function draw() {
    if (held) { stale = true; return; }
    stale = false;
    if (!on) return drawStart();
    drawn = mile;
    if (!fix) {
      glance.replaceChildren(h("p", { className: "wait" }, "Looking for your position. This can take a minute under trees."));
      lists.replaceChildren();
      drawTail();
      return;
    }
    const { route, loop, stops } = page.about(id), water = ahead.water(route, loop, mile, stops), camps = ahead.camps(route, loop, mile, stops), today = plan.today(id, mile), leaves = ahead.leaves(route, mile);
    const sure = water.find((s) => s.p.rate >= 3), camp = camps[0], goal = today.goal && today;
    glance.replaceChildren(
      water.length ? tile("Water", ahead.far(water[0].ahead), ratingOf(water[0].p), sure && sure !== water[0] && `Reliable ${ahead.far(sure.ahead)}`) : tile("Water", "None", "None is mapped ahead"),
      camp ? tile("Camp", ahead.far(camp.ahead), nameOf(camp.p)) : tile("Camp", "None", "None is mapped ahead"),
      goal ? tile("Goal", goal.ahead < -ahead.HERE ? "Passed" : ahead.far(Math.max(0, goal.ahead)), goal.left && ahead.time(goal.left.hours), `Day ${goal.n}`) : tile("Goal", "–", today.count ? "All done" : "None set"));

    const goalPart = goal ? [
      h("p", {}, h("b", {}, goal.goal.name || `Mile ${mi(goal.goal.mile)}`), goal.left ? `: ${mi(goal.ahead)} miles, ${feetOf(goal.left.up)} up, about ${ahead.time(goal.left.hours)}.` : goal.ahead < -ahead.HERE ? ` is ${mi(-goal.ahead)} miles behind you.` : ": you are here."),
      goal.left && h("p", {}, goal.left.last ? h("b", {}, `Last reliable water before it: ${ahead.far(ahead.distance(route, loop, mile, goal.left.last.mile))}, ${nameOf(goal.left.last.p)}.`) : "There is no reliable water between here and your goal."),
      h("p", { className: goal.camp.camp === "no" ? "alert" : "" }, `${goal.camp.name}: ${goal.camp.means}.`),
      goal.ahead < 0.2 && button("Done, on to the next day", () => { plan.setDone(id, goal.goal.id); draw(); }, "main"),
    ] : [h("p", {}, today.count ? "You have reached every goal of this trip." : "Hold your finger on the map, or tap a camp, to set a goal for today.")];

    lists.replaceChildren(...[
      h("p", { className: "where" }, `${byId.get(id).name}, mile ${mi(mile)} of ${mi(route.miles)}, ${feetOf(measure.heightAt(route, mile))}`, h("small", {}, `GPS is within ${feetOf(fix.accuracy * 3.281)}${off ? ". Distances are from the closest place on the trail." : away.main > Math.max(ahead.OFF, fix.accuracy) ? ". You are on a side trail. Distances are from the main trail." : ""}`)),
      h("h3", {}, "Water ahead"),
      h("ul", {}, water.map((s, i) => line(s, [ratingOf(s.p), s.metres >= 50 && measure.away(s.metres), i > 0 && `${ahead.far(s.since)} after the last one`].filter(Boolean).join(", ")))),
      !water.length && h("p", {}, "No clean water is mapped ahead."),
      h("h3", {}, "Camps ahead"),
      h("ul", {}, camps.map((s) => line(s, [measure.away(s.metres), page.campAt(id, s.mile).means].join(", ")))),
      !camps.length && h("p", {}, "No shelter or campsite is mapped ahead. See the camping rules on the trail’s page."),
      h("h3", {}, "Today’s goal"), goalPart,
      leaves !== null && h("p", { className: "alert" }, `The trail leaves Pennsylvania in ${mi(leaves)} miles. This map has nothing past there.`),
    ].flat().filter(Boolean));
    drawTail();
    app.placeChart();
  }
  function recordRow() {
    return h("div", { className: "switch" }, h("span", {}, recorder.on ? h("b", { id: "recorded" }) : h("b", {}, "Record this hike"), h("small", {}, recorder.on ? "It pauses while the phone is locked or the app is closed." : "Keep the screen on while you record. GPS stops when the phone locks.")),
      recorder.on ? button("Finish", async () => { const kept = await recorder.stop(); say(kept ? "Your hike is under Saved." : "There was nothing to keep yet."); draw(); }, "main") : button("Record", () => { recorder.start(id, byId.get(id).name, practice); if (!keepOn) setKeepOn(true); if (fix) feed(fix); draw(); }, "main"));
  }
  function awakeRow() {
    const box = h("input", { type: "checkbox", checked: keepOn, id: "keep-on" });
    box.addEventListener("change", () => setKeepOn(box.checked));
    return h("label", { className: "check" }, box, h("span", {}, "Keep the screen on", h("small", {}, lockSaid || " uses more battery")));
  }
  const stopRow = () => button(practice ? "End the practice walk" : "Stop walking mode", stop, "end");

  function drawStart() {
    drawn = null;
    app.placeChart(); // back to the trail's page
    const chosen = app.state.selected && byId.get(app.state.selected);
    glance.replaceChildren();
    tail.replaceChildren(); tailKey = "";
    lists.replaceChildren(...[h("h2", {}, "Walk"),
      chosen ? [h("p", {}, "The map turns with you and shows how far it is to water, camps and your goal."), button(`Start: ${chosen.name}`, () => start(chosen.id), "main big"), button("Choose another trail", () => app.showTab("trails"), "link")]
        : [h("p", {}, "Which trail are you on?"), button("Find trails near me", findNear, "main big"), button("Choose from the list", () => app.showTab("trails"), "link")],
      h("div", { id: "near" })].flat());
  }
  function findNear() {
    const box = $("near");
    box.replaceChildren(h("p", {}, "Looking for your position."));
    askCompass();
    navigator.geolocation.getCurrentPosition(({ coords: c }) => {
      const found = trails.map((t) => ({ t, metres: measure.nearest(t.lines, [c.longitude, c.latitude]).metres })).sort((a, b) => a.metres - b.metres).slice(0, 5);
      $("near")?.replaceChildren(h("ul", {}, found.map(({ t, metres }) => h("li", {}, button(`${t.name}, ${measure.away(metres)}`, () => start(t.id), "place")))));
    }, (e) => $("near")?.replaceChildren(h("p", { className: "alert" }, PROBLEMS[e.code])), { enableHighAccuracy: true, timeout: 30000, maximumAge: 60000 });
  }

  // ---------- keeping the screen on ----------
  async function holdLock() {
    if (!on || !keepOn || document.visibilityState !== "visible" || (lock && !lock.released)) return;
    if (!navigator.wakeLock) { lockSaid = " is not possible on this phone. Change its auto-lock setting instead."; return; }
    try { lock = await navigator.wakeLock.request("screen"); lockSaid = ""; } catch { lock = null; lockSaid = " did not work. The battery may be low."; }
  }
  function setKeepOn(yes) {
    keepOn = yes;
    store.write("keep-on", yes);
    if (yes) holdLock().then(() => { if (lockSaid) draw(); }); else { lock?.release(); lock = null; lockSaid = ""; }
  }

  // ---------- starting and stopping ----------
  function start(trail, { rehearse = false } = {}) {
    if (on) stop();
    if (app.flight.on) app.flight.end();
    if (app.state.is3d) app.set3d(false);
    on = true; id = trail; practice = rehearse;
    fix = null; mile = null; off = false; wasOn = false; away = null; problem = null; backward = false; heading = null; felt = 0; drawn = null;
    strays = ahead.strays(); wayCheck = ahead.wayCheck();
    if (app.state.selected !== trail) app.select(trail);
    app.showTab("walk");
    document.body.classList.add("walking");
    app.setPanel(false); // the map first: the three numbers stay in view
    if (!$("topo").checked && !$("satellite").checked) $("topo").click();
    northUp = false; following = false;
    // After the phone closed the app, an iPhone wants a new tap before it gives its compass again.
    // Then askCompass() fails, and a message offers a button.
    if (!practice) askCompass();
    startWatch();
    if (!practice) store.write("walk", { trail });
    holdLock();
    follow(true); drawTop(); draw(); drawTrack();
  }
  function stop() {
    if (!on) return;
    on = false; following = false; practice = false;
    stopWatch();
    removeEventListener(EVENT, feel); listening = false; needsTap = false;
    lock?.release(); lock = null;
    store.write("walk", null);
    me.remove();
    app.whenReady(() => map.getSource("me").setData(collection()));
    document.body.classList.remove("walking");
    if (recorder.on) recorder.stop().then((kept) => { if (kept) say("Your hike is under Saved."); });
    page.hover(null);
    for (const watcher of ended) watcher();
    app.setPanel(true);
    drawTools(); drawTop(); draw();
    map.easeTo({ bearing: 0, duration: calm ? 0 : 500 });
  }
  const ended = new Set();
  document.addEventListener("visibilitychange", () => {
    if (!on || document.visibilityState !== "visible") return;
    startWatch(); // some phones do not go on by themselves
    holdLock();
  });
  function refit() { shown = null; move(); }
  addEventListener("resize", refit);

  return {
    start, stop, feed, draw, drawTop, drawTrack, refit, chartHost, askCompass, listen, follow, ended,
    letGo: () => { if (on) follow(false); },
    face(to) { heading = to; felt = Date.now(); move(); },
    turned() { if (!on) return; mile = null; backward = false; wayCheck.reset(); if (fix) feed(fix); draw(); },
    get on() { return on; }, get id() { return id; }, get practice() { return practice; }, get following() { return on && following; },
    get state() { return { fix, mile, off, away, heading, raw, needsTap, keepOn, lock: Boolean(lock && !lock.released), problem, backward }; },
  };
};
