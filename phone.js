"use strict";
// The pages beside the map: the bar at the bottom of a phone, and the two tabs of a computer. Also what else only a phone has,
// and the app that opens without service.
{
  const { app, store, offline, hikes, el: h } = window, { map, page, phone, hooks, byId, state, calm } = app;
  const { button, twice } = h, $ = (id) => document.getElementById(id), body = document.body;
  let tab = "trails", quiet = 0;

  // A short message that goes away by itself, unless it asks something.
  function say(text, ask, what) {
    clearTimeout(quiet);
    $("toast").replaceChildren(h("span", {}, text), ...(ask ? [button(ask, what, "main"), button("Later", () => { $("toast").hidden = true; })] : []));
    $("toast").hidden = false;
    if (!ask) quiet = setTimeout(() => { $("toast").hidden = true; }, 5000);
  }

  let walker = null, rehearsal = null;
  const recorder = window.recorder({ onChange: () => { walker?.drawTrack(); } });
  const plan = window.planner({ app, say, others: () => (phone.matches ? null : drawThings()), onChange: () => { if (tab === "plan") plan.render(); if (walker?.on) walker.draw(); if (tab === "saved") drawThings(); } });
  app.showTab = showTab;
  walker = window.walker({ app, plan, recorder, say, practiceActs: () => rehearsal?.acts() ?? [] });
  rehearsal = window.practice({ app, walker });

  // ---------- pages ----------
  function showTab(name) {
    tab = name;
    if (name === "walk" && walker.on && state.selected !== walker.id) { app.select(walker.id); tab = name; }
    body.dataset.tab = name;
    for (const id of ["walk", "plan", "saved"]) $(id).hidden = id !== name;
    for (const b of [...$("tabs").children, ...$("views").children]) if (b.dataset.tab === name) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    app.setPanel(true);
    if (name === "walk") walker.draw();
    if (name === "plan") plan.enter();
    if (name === "saved") drawSaved();
    plan.align(); plan.draw(); // another trip can be the one on the map now
    app.placeChart();
    page.redraw();
  }
  for (const b of $("tabs").children) b.addEventListener("click", () => { if (b.dataset.tab === tab && !body.classList.contains("no-panel")) app.setPanel(false); else showTab(b.dataset.tab); });
  // On a computer the list has a button of its own to close it. There, a second click leads back to the first page of a tab.
  for (const b of $("views").children) b.addEventListener("click", () => { if (b.dataset.tab !== tab) showTab(b.dataset.tab); else if (tab === "plan") plan.all(); else app.select(null); });
  Object.assign(hooks, {
    letGo: walker.letGo, turning: () => walker.following,
    goal: plan.goalButton, trip: plan.tripButton, mine: plan.tapped,
    chartHome: () => (tab === "walk" && walker.on && walker.chartHost.isConnected ? walker.chartHost : null),
    onSelect(id) {
      plan.head();
      if (tab === "trails" || (tab === "walk" && walker.id === id) || (tab === "plan" && plan.trail === id)) { plan.align(); plan.draw(); } else showTab("trails");
    },
    onTurn(id) { plan.turned(id); plan.draw(); if (walker.id === id) walker.turned(); },
    cover() {
      const bar = $("tabs").offsetHeight, p = $("panel").getBoundingClientRect();
      if (!p.height) return { bottom: bar, left: 0 };
      return innerWidth > innerHeight ? { bottom: bar, left: p.right } : { bottom: innerHeight - p.top, left: 0 };
    },
  });
  new ResizeObserver(() => {
    const { bottom, left } = hooks.cover();
    body.style.setProperty("--cover", `${left ? $("tabs").offsetHeight : bottom}px`);
    walker.refit();
  }).observe($("panel"));
  phone.addEventListener("change", () => {
    if (!phone.matches) walker.stop();
    if (tab === "plan") plan.render(); else if (!phone.matches) showTab("trails");
  });

  // Swiping down closes the list of trails. If the list is scrolled down, the finger scrolls it up first.
  {
    const panel = $("panel"), list = $("list");
    let from = null, pulled = 0, last = null;
    const back = () => { panel.style.transition = app.calm ? "" : "transform 0.18s ease-out"; panel.style.transform = ""; };
    $("browse").addEventListener("touchstart", (e) => {
      if (from && pulled) back();
      const { clientX: x, clientY: y } = e.touches[0];
      from = phone.matches && e.touches.length === 1 && !(list.contains(e.target) && list.scrollTop > 0) ? { x, y } : null;
      pulled = 0;
    }, { passive: true });
    $("browse").addEventListener("touchmove", (e) => {
      if (!from) return;
      const { clientX: x, clientY: y } = e.touches[0], down = y - from.y;
      // The first few pixels tell whether this is a pull down or something else.
      if (!pulled) {
        if (e.touches.length > 1 || down < 0 || Math.abs(x - from.x) > Math.max(down, 6)) { from = null; return; }
        if (e.cancelable) e.preventDefault(); // or the phone starts to scroll, and takes the finger away from us
        if (down < 6) return;
        panel.style.transition = "none";
      } else if (e.cancelable) e.preventDefault();
      last = { ...(last?.now ?? { y, at: e.timeStamp }), now: { y, at: e.timeStamp } };
      pulled = Math.max(down, 1);
      panel.style.transform = `translateY(${pulled}px)`;
    }, { passive: false });
    const done = (e) => {
      if (!from || !pulled) { from = last = null; return; }
      const speed = last && last.now.at > last.at ? (last.now.y - last.y) / (last.now.at - last.at) : 0; // pixels in a millisecond
      const close = e.type === "touchend" && (pulled > 90 || (pulled > 24 && speed > 0.5));
      from = last = null; pulled = 0;
      if (!close) { back(); return; }
      const shut = () => { panel.style.transition = panel.style.transform = ""; app.setPanel(false); };
      if (app.calm) { shut(); return; }
      const slide = panel.animate([{ transform: panel.style.transform }, { transform: "translateY(100%)" }], { duration: 160, easing: "ease-out", fill: "forwards" });
      slide.finished.then(() => { shut(); slide.cancel(); }, shut);
    };
    for (const event of ["touchend", "touchcancel"]) $("browse").addEventListener(event, done);
  }

  // Holding a finger on the map. Not every phone tells the page about it, so this counts the time itself.
  let hold = 0;
  const letGo = () => { clearTimeout(hold); hold = 0; };
  map.on("touchstart", (e) => {
    letGo();
    if ((e.points?.length ?? 1) > 1 || app.flight.playing) return;
    const { lngLat, point } = e;
    hold = setTimeout(() => { hold = 0; navigator.vibrate?.(20); plan.menu(lngLat.toArray()); }, 600);
    start = point;
  });
  let start = null;
  map.on("touchmove", (e) => { if (hold && start && Math.hypot(e.point.x - start.x, e.point.y - start.y) > 8) letGo(); });
  for (const event of ["touchend", "touchcancel", "dragstart", "zoomstart"]) map.on(event, letGo);
  // The same on a computer, with the right button of the mouse.
  map.on("contextmenu", (e) => { if (!phone.matches && !app.flight.playing) plan.menu(e.lngLat.toArray()); });

  // ---------- hikes, favorites, markers, and all of it in a file ----------
  // On a phone they are under Saved, and on a computer under the list of trips. It is one box that stays, so that a page which
  // draws itself again does not jump while the hikes are being read.
  const things = h("div"), mi = (v) => v.toFixed(1).replace(".0", "");
  function drawThings() { recorder.list().catch(() => []).then(fillThings); return things; }
  function fillThings(past) {
    const marks = plan.markers(), { places } = window.trips.favorites(), small = phone.matches;
    const row = (kind, name, about, ...acts) => h("div", { className: `pack ${kind}` }, h("p", {}, h("b", {}, name), about && h("small", {}, about)), h("p", { className: "acts" }, acts));
    const hike = (one) => row("", `${one.name}${one.practice ? " (practice)" : ""}`, `${new Date(one.start).toLocaleDateString("en-US", { dateStyle: "medium" })}: ${mi(one.miles)} miles, ${Math.round(one.up).toLocaleString("en-US")} ft up, ${window.ahead.time(one.hours)} walking`,
      button("Share GPX", () => hikes.share(one.name, hikes.gpx({ ...one, markers: plan.markers() })), "link"), twice("Delete", "Delete this hike?", async () => { await recorder.remove(one.id); drawThings(); }));
    const favorite = (one) => row("thing", one.name || one.kind, one.name && one.name !== one.kind && one.kind, button("Show", () => plan.showFavorite(one, true), "link"), button("Remove", () => window.trips.forget(one.id), "link"));
    const mark = (m) => row("thing", m.name, null, button("Show", () => app.goTo(m.at, 14), "link"), twice("Delete", "Delete this marker?", () => plan.removeMarker(m.id)));
    // A file that came by mail can have lost its type. A phone would not let anyone pick it, so more types are welcome.
    const pick = h("input", { type: "file", accept: ".json,application/json,text/plain,application/octet-stream", hidden: true });
    pick.addEventListener("change", async () => {
      const [file] = pick.files;
      pick.value = ""; // so that the same file can be picked again
      if (!file) return;
      try {
        const { updated, ...counts } = await window.backup.open(file), some = (n, what) => `${n} ${n === 1 ? what.slice(0, -1) : what}`, added = Object.entries(counts).filter(([, n]) => n).map(([what, n]) => some(n, what));
        if (!added.length && !updated) return say("Everything in this file is already here.");
        // The page starts again with all of it, and then says so.
        store.write("said", [added.length && `Added ${new Intl.ListFormat("en-GB").format(added)}.`, updated && `Updated ${some(updated, "trips")}.`].filter(Boolean).join(" "));
        location.reload();
      } catch (error) { say(error.message); }
    });
    h.put(things,
      (small || past.length > 0) && [h("h3", {}, "Hikes"), past.length ? past.map(hike) : h("p", {}, "Start walking mode and tap “Record” to keep a hike.")],
      h("h3", {}, "Favorite places"), places.length ? places.map(favorite) : h("p", {}, `${small ? "Tap" : "Click"} a place on the map, such as a camp or a vista, and then its star.`),
      h("h3", {}, "Markers"), marks.length ? [marks.map(mark), button("Share all markers", () => hikes.share("Markers", hikes.gpx({ name: "Markers", points: [], markers: marks })), "link")] : h("p", {}, `${small ? "Hold your finger on" : "Right-click"} the map to add one.`),
      h("h3", {}, "Your things in a file"), h("p", {}, "Trips, favorites, markers and hikes, to keep somewhere safe or to open on another device. Offline maps are not in it."),
      h("p", { className: "acts" }, button("Save my things", () => window.backup.save(), "link"), button("Open a saved file", () => pick.click(), "link"), pick),
      !small && h("p", { className: "small" }, "All of this stays in this browser. If you clear its data, only what you saved in a file is left."));
  }

  // ---------- saved, on a phone ----------
  function drawSaved() {
    const box = $("saved"), maps = h("div"), top = box.scrollTop;
    offline.live(maps, () => maps.replaceChildren(...(offline.packs().length ? offline.packs().map((p) => offline.row(p, page.turnMile)) : [h("p", {}, "None yet. Open a trail and tap “Save for offline” while you have Wi-Fi.")])));
    const check = h("details", { className: "group" }, h("summary", {}, "Phone check"));
    check.addEventListener("toggle", () => { if (check.open && check.children.length === 1) check.append(rehearsal.check()); });
    h.put(box, h("h2", {}, "Saved"), window.install.card(), h("h3", {}, "Offline maps"), maps, drawThings(),
      h("h3", {}, "Try it at home"), h("p", {}, "A practice walk moves you along a trail, so that you can see how walking mode works."),
      button(`Practice walk: ${byId.get(state.selected ?? "old-loggers").name}`, () => rehearsal.start(), "main"), check,
      h("p", { className: "small" }, "Your position, trips, favorites, markers and hikes stay on this phone. If you delete the app, only what you saved in a file is left."));
    box.scrollTop = top;
  }

  // ---------- the app itself ----------
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    let wanted = false, asked = 0;
    // Someone in the middle of a walk is not asked.
    const offer = (worker) => { if (!worker || !navigator.serviceWorker.controller || walker.on) return; say("A new version of this map is ready.", "Update", () => { wanted = true; worker.postMessage("update"); }); };
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (wanted) location.reload(); });
    navigator.serviceWorker.register("sw.js").then((reg) => {
      offer(reg.waiting);
      reg.addEventListener("updatefound", () => { const worker = reg.installing; worker?.addEventListener("statechange", () => { if (worker.state === "installed") offer(reg.waiting); }); });
      walker.ended.add(() => offer(reg.waiting));
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && Date.now() - asked > 3600000) { asked = Date.now(); reg.update().catch(() => {}); } });
    }).catch(() => { /* a single file sent to someone has no such worker */ });
  }

  // The credits open by themselves and take a third of a small map. A tap on the button brings them back.
  if (phone.matches) setTimeout(() => { const credits = document.querySelector(".maplibregl-ctrl-attrib"); credits?.classList.remove("maplibregl-compact-show"); credits?.removeAttribute("open"); }, 6000);

  // Where someone left off.
  $("tabs").firstElementChild.setAttribute("aria-current", "page");
  plan.draw();
  const left = phone.matches && store.read("walk", null);
  // A recording belongs to a walk. Without one, it is over.
  if (recorder.on && !left) recorder.stop();
  if (left && byId.has(left.trail)) app.whenReady(() => walker.start(left.trail));
  const said = store.read("said", null);
  if (said) { store.write("said", null); say(said); }
  Object.assign(app, { walker, plan, recorder, rehearsal, say });
}
