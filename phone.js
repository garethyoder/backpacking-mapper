"use strict";
// What only a phone has: the bar at the bottom with its pages, and the app that opens without service.
{
  const { app, store, offline, hikes, el: h } = window, { map, page, phone, hooks, byId, state, calm } = app;
  const $ = (id) => document.getElementById(id), body = document.body;
  const button = (text, what, className = "") => { const b = h("button", { type: "button", className }, text); b.addEventListener("click", what); return b; };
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
  const plan = window.planner({ app, say, onChange: () => { if (tab === "plan") plan.render($("plan")); if (walker?.on) walker.draw(); if (tab === "saved") drawSaved(); } });
  app.showTab = showTab;
  walker = window.walker({ app, plan, recorder, say, practiceActs: () => rehearsal?.acts() ?? [] });
  rehearsal = window.practice({ app, walker });

  // ---------- pages ----------
  function showTab(name) {
    tab = name;
    if (name === "walk" && walker.on && state.selected !== walker.id) { app.select(walker.id); tab = name; }
    body.dataset.tab = name;
    for (const id of ["walk", "plan", "saved"]) $(id).hidden = id !== name;
    for (const b of $("tabs").children) if (b.dataset.tab === name) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    app.setPanel(true);
    if (name === "walk") walker.draw();
    if (name === "plan") plan.render($("plan"));
    if (name === "saved") drawSaved();
    app.placeChart();
    page.redraw();
  }
  for (const b of $("tabs").children) b.addEventListener("click", () => { if (b.dataset.tab === tab && !body.classList.contains("no-panel")) app.setPanel(false); else showTab(b.dataset.tab); });
  Object.assign(hooks, {
    letGo: walker.letGo, turning: () => walker.following,
    goal: plan.goalButton, mine: plan.tapped,
    chartHome: () => (tab === "walk" && walker.on && walker.chartHost.isConnected ? walker.chartHost : null),
    onSelect(id) { plan.draw(); if (phone.matches && tab !== "trails" && !(tab === "walk" && walker.id === id)) showTab("trails"); },
    onTurn(id) { store.write("turned", page.turned); plan.draw(); if (walker.id === id) walker.turned(); },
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
  phone.addEventListener("change", () => { if (!phone.matches) { walker.stop(); showTab("trails"); } });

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
    hold = setTimeout(() => { hold = 0; navigator.vibrate?.(20); plan.menu(lngLat.toArray(), point); }, 600);
    start = point;
  });
  let start = null;
  map.on("touchmove", (e) => { if (hold && start && Math.hypot(e.point.x - start.x, e.point.y - start.y) > 8) letGo(); });
  for (const event of ["touchend", "touchcancel", "dragstart", "zoomstart"]) map.on(event, letGo);

  // ---------- saved ----------
  const twice = (text, sure, what) => { const b = button(text, () => { if (b.textContent === text) { b.textContent = sure; setTimeout(() => { b.textContent = text; }, 4000); } else what(); }, "link"); return b; };
  const mi = (v) => v.toFixed(1).replace(".0", "");
  async function drawSaved() {
    const box = $("saved"), maps = h("div"), past = await recorder.list().catch(() => []), marks = plan.markers();
    offline.live(maps, () => maps.replaceChildren(...(offline.packs().length ? offline.packs().map((p) => offline.row(p, page.turnMile)) : [h("p", {}, "None yet. Open a trail and tap “Save for offline” while you have Wi-Fi.")])));
    const hike = (one) => h("div", { className: "pack" },
      h("p", {}, h("b", {}, `${one.name}${one.practice ? " (practice)" : ""}`), h("small", {}, `${new Date(one.start).toLocaleDateString("en-US", { dateStyle: "medium" })}: ${mi(one.miles)} miles, ${Math.round(one.up).toLocaleString("en-US")} ft up, ${window.ahead.time(one.hours)} walking`)),
      h("p", { className: "acts" }, button("Share GPX", () => hikes.share(one.name, hikes.gpx({ ...one, markers: plan.markers() })), "link"), twice("Delete", "Delete this hike?", async () => { await recorder.remove(one.id); drawSaved(); })));
    const mark = (m) => h("div", { className: "pack" }, h("p", {}, h("b", {}, m.name)), h("p", { className: "acts" }, button("Show", () => app.goTo(m.at, 14), "link"), twice("Delete", "Delete this marker?", () => plan.removeMarker(m))));
    // A file that came by mail can have lost its type. A phone would not let anyone pick it, so more types are welcome.
    const pick = h("input", { type: "file", accept: ".json,application/json,text/plain,application/octet-stream", hidden: true });
    pick.addEventListener("change", async () => {
      const [file] = pick.files;
      pick.value = ""; // so that the same file can be picked again
      if (!file) return;
      try {
        const added = Object.entries(await window.backup.open(file)).filter(([, n]) => n).map(([what, n]) => `${n} ${n === 1 ? what.slice(0, -1) : what}`);
        if (!added.length) return say("Everything in this file is already here.");
        // The page starts again with all of it, and then says so.
        store.write("said", `Added ${new Intl.ListFormat("en-GB").format(added)}.`);
        location.reload();
      } catch (error) { say(error.message); }
    });
    const check = h("details", { className: "group" }, h("summary", {}, "Phone check"));
    check.addEventListener("toggle", () => { if (check.open && check.children.length === 1) check.append(rehearsal.check()); });
    const top = box.scrollTop;
    box.replaceChildren(...[
      h("h2", {}, "Saved"), window.install.card(),
      h("h3", {}, "Offline maps"), maps,
      h("h3", {}, "Hikes"), past.length ? past.map(hike) : h("p", {}, "Start walking mode and tap “Record” to keep a hike."),
      h("h3", {}, "Markers"), marks.length ? [marks.map(mark), button("Share all markers", () => hikes.share("Markers", hikes.gpx({ name: "Markers", points: [], markers: marks })), "link")] : h("p", {}, "Hold your finger on the map to add one."),
      h("h3", {}, "Your things in a file"), h("p", {}, "Goals, markers and hikes, to keep somewhere safe or to open on another phone. Offline maps are not in it."),
      h("p", { className: "acts" }, button("Save my things", () => window.backup.save(), "link"), button("Open a saved file", () => pick.click(), "link"), pick),
      h("h3", {}, "Try it at home"), h("p", {}, "A practice walk moves you along a trail, so that you can see how walking mode works."),
      button(`Practice walk: ${byId.get(state.selected ?? "old-loggers").name}`, () => rehearsal.start(), "main"), check,
      h("p", { className: "small" }, "Your position, goals, markers and hikes stay on this phone. If you delete the app, only what you saved in a file is left."),
    ].flat(2).filter(Boolean));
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
  body.dataset.tab = tab;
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
