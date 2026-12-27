"use strict";
// Hikes that the phone recorded. A point is [longitude, latitude, feet or null, time, 1 if there is a gap before it].
window.hikes = (() => {
  const { metresBetween, climb } = window.measure;
  // Runs of points with no gap in them.
  function runs(points) {
    const out = [];
    for (const p of points) if (!out.length || p[4]) out.push([p]); else out[out.length - 1].push(p);
    return out;
  }
  // Distance, climb and time on foot. What happened in a gap is not known, so it does not count.
  function sum(points) {
    const all = { miles: 0, up: 0, down: 0, hours: 0 };
    for (const run of runs(points)) {
      for (let n = 1; n < run.length; n++) {
        const metres = metresBetween(run[n - 1], run[n]), seconds = (run[n][3] - run[n - 1][3]) / 1000;
        all.miles += metres / 1609.344;
        if (metres / Math.max(seconds, 1) > 0.3) all.hours += seconds / 3600;
      }
      const heights = run.map((p) => p[2]).filter((v) => v !== null);
      if (heights.length > 1) { const { up, down } = climb(heights, 50); all.up += up; all.down += down; }
    }
    return all;
  }
  const safe = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  function gpx({ name, points, markers = [] }) {
    const place = (tag, [lon, lat], inside) => `<${tag} lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}">${inside}</${tag}>`;
    return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Backpacking Mapper" xmlns="http://www.topografix.com/GPX/1/1">
${markers.map((m) => place("wpt", m.at, `<name>${safe(m.name)}</name>`)).join("\n")}
${points.length ? `<trk><name>${safe(name)}</name>${runs(points).map((run) => `<trkseg>\n${run.map((p) => place("trkpt", p, `${p[2] === null ? "" : `<ele>${(p[2] * 0.3048).toFixed(1)}</ele>`}<time>${new Date(p[3]).toISOString()}</time>`)).join("\n")}\n</trkseg>`).join("")}</trk>` : ""}
</gpx>
`;
  }
  // Hand a file to another app, or save it where the phone does not allow that.
  async function send(file, title) {
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title }); return; } catch (error) { if (error.name === "AbortError") return; }
    }
    const url = URL.createObjectURL(file), link = window.el("a", { href: url, download: file.name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  const share = (name, text) => send(new File([text], `${name.replace(/[^\w -]+/g, "").trim().replace(/\s+/g, "-") || "hike"}.gpx`, { type: "application/gpx+xml" }), name);
  return { runs, sum, gpx, send, share };
})();

window.recorder = function ({ onChange }) {
  const { store, hikes } = window, { metresBetween } = window.measure;
  const GAP = 60000; // this long without a reading is a gap, for example while the phone was locked
  let now = store.read("recording", null), points = [], waiting = [], gap = true, seen = 0;

  // After the phone closed the app in the middle of a hike, go on with the same one.
  const ready = now ? store.all("track", store.under(`${now.id}/`)).then((parts) => { points = [...parts.flat(), ...points]; onChange(); }, () => {}) : Promise.resolve();

  function flush() {
    if (!now || !waiting.length) return Promise.resolve();
    const part = waiting;
    waiting = [];
    now.parts++;
    store.write("recording", now);
    return store.put("track", `${now.id}/${String(now.parts).padStart(6, "0")}`, part).catch(() => { waiting = [...part, ...waiting]; });
  }
  function start(trail, name, practice = false) {
    now = { id: `${Date.now()}`, trail, name, practice, start: Date.now(), parts: 0 };
    points = []; waiting = []; gap = true;
    store.write("recording", now);
    onChange();
  }
  function feed({ spot, accuracy, time }, feet) {
    if (!now || accuracy > 50) return;
    if (time - seen > GAP) gap = true;
    seen = time;
    const last = points[points.length - 1];
    // Standing still, a phone's position wanders. Those steps would add up to miles.
    if (last && !gap && metresBetween(last, spot) < Math.max(6, Math.min(accuracy / 2, 15))) return;
    const point = [...spot, feet === null || feet === undefined ? null : Math.round(feet), time, ...(gap ? [1] : [])];
    gap = false;
    points.push(point); waiting.push(point);
    if (waiting.length >= 10) flush();
    onChange();
  }
  async function stop() {
    await ready;
    await flush();
    const { id, trail, name, practice, start: begun } = now, end = points[points.length - 1]?.[3] ?? Date.now();
    const kept = points.length > 1;
    if (kept) await store.put("hikes", id, { id, trail, name, practice, start: begun, end, ...hikes.sum(points), points });
    // Only now is it safe to let go of the parts it was made from.
    await store.remove("track", await store.keys("track", store.under(`${id}/`)));
    now = null; points = [];
    store.write("recording", null);
    onChange();
    return kept;
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  return {
    start, stop, feed, flush,
    get on() { return Boolean(now); },
    get points() { return points; },
    get since() { return now?.start; },
    sum: () => hikes.sum(points),
    list: async () => (await store.all("hikes")).sort((a, b) => b.start - a.start),
    remove: (id) => store.remove("hikes", [id]),
  };
};
