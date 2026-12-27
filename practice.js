"use strict";
// Two ways to try walking mode without a trail: a walk that is made up, and a look at what the phone measures.
window.practice = function ({ app, walker }) {
  const { page, byId, state } = app, { measure, ahead, el: h } = window;
  const SPEEDS = [2, 20, 100];
  let timer = 0, mile = 0, speed = 0, aside = false, last = 0;

  function step() {
    const { route, loop } = page.about(walker.id), time = Date.now();
    mile += (SPEEDS[speed] * Math.min(time - last, 2000)) / 3600000;
    last = time;
    if (mile > route.miles) mile = loop ? mile - route.miles : route.miles;
    const at = measure.spotAt(route, mile), to = measure.spotAt(route, loop ? (mile + 0.02) % route.miles : Math.min(route.miles, mile + 0.02)), way = measure.bearing(at, to);
    // Phones are never quite sure where they are, so this one is not either.
    const off = aside ? 220 : 0, right = ((way + 90) * Math.PI) / 180, shake = () => (Math.random() - 0.5) * 6;
    walker.face(way);
    walker.feed({ spot: [at[0] + (off * Math.sin(right) + shake()) / 84000, at[1] + (off * Math.cos(right) + shake()) / 111100], accuracy: 6, altitude: null, course: way, speed: SPEEDS[speed] * 0.447, time });
  }
  function start(from = 0) {
    end();
    mile = from; speed = 1; aside = false; last = Date.now();
    walker.start(state.selected ?? "old-loggers", { rehearse: true });
    timer = setInterval(step, 1000);
    step();
  }
  function end() { clearInterval(timer); timer = 0; }
  walker.ended.add(end);
  const acts = () => [[`${SPEEDS[speed]} mph`, () => { speed = (speed + 1) % SPEEDS.length; walker.drawTop(); }], [aside ? "Back to the trail" : "Step off the trail", () => { aside = !aside; walker.drawTop(); }]];

  // ---------- phone check ----------
  async function facts() {
    const s = walker.state, { raw } = s, space = await navigator.storage?.estimate?.().catch(() => null), kept = await navigator.storage?.persisted?.().catch(() => null);
    const version = (await window.caches?.keys().catch(() => []))?.filter((n) => n.startsWith("backpacking-mapper-")).pop()?.slice(19);
    const deg = (v) => `${Math.round(v)}°`, yes = (v) => (v ? "yes" : "no");
    return [
      ["App version", version ?? "not saved on this phone"],
      ["Opened as an app", yes(window.offline.installed())],
      ["Opens with no service", yes(navigator.serviceWorker?.controller)],
      ["Service now", yes(navigator.onLine)],
      ["GPS", s.problem ?? (s.fix ? `within ${Math.round(s.fix.accuracy * 3.281)} ft${walker.practice ? " (practice)" : ""}` : walker.on ? "looking" : "off; start walking mode first")],
      ["Compass", raw ? `${deg(raw.heading)} magnetic, ${raw.kind} kind${raw.accuracy === null ? "" : `, within ${Math.round(raw.accuracy)}°`}` : s.needsTap ? "waiting for your permission" : "nothing yet"],
      ["Facing, true north", s.heading === null ? "not known" : deg(s.heading)],
      ["Screen", `${innerWidth} by ${innerHeight}, turned ${window.orientation ?? screen.orientation?.angle ?? 0}°`],
      ["Kept awake", s.lock ? "yes" : s.keepOn ? "asked for, but not now" : "no"],
      ["Saved maps", window.offline.packs().length ? window.offline.packs().map((p) => `${byId.get(p.trail).name}: ${p.state}, ${p.done} of ${p.total} tiles, ${window.offline.mb(p.bytes)}`).join("; ") : "none"],
      ["Space", space ? `${window.offline.mb(space.usage)} used of ${window.offline.mb(space.quota)}${kept ? ", protected" : ", not protected"}` : "not known"],
      ["Browser", navigator.userAgent],
    ];
  }
  function check() {
    const list = h("dl"), said = h("p", { className: "small", role: "status" }), copy = h("button", { type: "button", className: "main" }, "Copy report"), allow = h("button", { type: "button" }, "Test the compass");
    const box = h("div", { className: "check-phone" }, list, h("p", { className: "acts" }, copy, allow), said, h("p", { className: "small" }, "The report does not say where you are."));
    const draw = async () => { const rows = await facts(); list.replaceChildren(...rows.flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)])); };
    draw();
    const again = setInterval(() => { if (box.isConnected) draw(); else clearInterval(again); }, 1000);
    allow.addEventListener("click", () => walker.askCompass());
    copy.addEventListener("click", async () => {
      const text = (await facts()).map(([k, v]) => `${k}: ${v}`).join("\n");
      try { await navigator.clipboard.writeText(text); said.textContent = "Copied. Paste it into a message."; } catch { said.textContent = "This browser did not allow copying."; }
    });
    return box;
  }
  return { start, end, acts, check, set mile(v) { mile = v; }, get mile() { return mile; }, step };
};
