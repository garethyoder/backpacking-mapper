"use strict";
// Goals, markers and hikes in one file: to keep somewhere safe, or to take along to another phone or to the map's new
// address.
window.backup = (() => {
  const { store } = window, KIND = "backpacking-mapper", WAY = 1; // WAY goes up when the file is written in a new way
  const known = new Set(window.TRAIL_DATA.trails.map((t) => t.id));
  const things = async () => ({ trips: store.read("trips", {}), markers: store.read("markers", []), turned: store.read("turned", []), hikes: await store.all("hikes").catch(() => []) });

  // Is there anything here that someone would miss?
  async function any() {
    const { trips, markers, hikes } = await things();
    return Boolean(markers.length || hikes.length || store.read("maps", []).length || store.read("recording", null) || Object.values(trips).some((trip) => trip.start || trip.goals.length));
  }
  async function save() {
    const now = new Date(), text = JSON.stringify({ kind: KIND, way: WAY, date: now.toISOString(), ...(await things()) });
    return window.hikes.send(new File([text], `PA-Trails-${now.toLocaleDateString("en-CA")}.json`, { type: "application/json" }), "My things from PA Trails");
  }

  // ---------- opening one ----------
  // A file can be damaged, or made by someone else. So only what looks right comes in, piece by piece.
  const number = (v) => typeof v === "number" && Number.isFinite(v), words = (v, most) => (typeof v === "string" ? v.slice(0, most) : ""), list = (v) => (Array.isArray(v) ? v : []);
  const place = (at) => Array.isArray(at) && number(at[0]) && number(at[1]) && Math.abs(at[0]) <= 180 && Math.abs(at[1]) <= 90;
  const readStart = (s) => (place(s?.at) && number(s.mile) ? { at: s.at.slice(0, 2), mile: s.mile } : null);
  const readGoal = (g) => place(g?.at) && number(g.mile) && { id: words(g.id, 40), at: g.at.slice(0, 2), mile: g.mile, metres: number(g.metres) ? g.metres : 0, name: words(g.name, 100), done: g.done === true };
  const readMarker = (m) => place(m?.at) && { id: words(m.id, 40), at: m.at.slice(0, 2), name: words(m.name, 60) || "Marker", date: number(m.date) ? m.date : Date.now() };
  function readHike(one) {
    const points = list(one?.points).filter((p) => place(p) && (p[2] === null || number(p[2])) && number(p[3])).map((p) => [...p.slice(0, 4), ...(p[4] ? [1] : [])]);
    if (points.length < 2) return null;
    const { id, trail, name, practice, start, end } = one;
    return { id: words(id, 40), trail: known.has(trail) ? trail : null, name: words(name, 100) || "Hike", practice: practice === true, start: number(start) ? start : points[0][3], end: number(end) ? end : points[points.length - 1][3], ...window.hikes.sum(points), points };
  }
  // Adds what is not here yet. Nothing that is here changes, so opening the same file twice does no harm.
  async function open(file) {
    const all = await file.text().then(JSON.parse).catch(() => null);
    if (all?.kind !== KIND) throw new Error("This is not a file from this map.");
    if (all.way > WAY) throw new Error("This file is from a newer version of the map. Update the map first.");
    const added = { goals: 0, markers: 0, hikes: 0 };
    const fresh = (ids, theirs, what) => { const seen = new Set(ids), out = theirs.filter((one) => one && one.id && !seen.has(one.id) && seen.add(one.id)); added[what] += out.length; return out; };

    await store.putAll("hikes", fresh(await store.keys("hikes"), list(all.hikes).map(readHike), "hikes").map((one) => [one.id, one]));
    const trips = store.read("trips", {}), markers = store.read("markers", []);
    for (const [trail, theirs] of Object.entries(all.trips ?? {})) if (known.has(trail)) {
      const mine = trips[trail] ?? { start: null, goals: [] };
      trips[trail] = { ...mine, start: mine.start ?? readStart(theirs?.start), goals: [...mine.goals, ...fresh(mine.goals.map((g) => g.id), list(theirs?.goals).map(readGoal), "goals")] };
    }
    const marks = [...markers, ...fresh(markers.map((m) => m.id), list(all.markers).map(readMarker), "markers")], turned = [...new Set([...store.read("turned", []), ...list(all.turned).filter((id) => known.has(id))])];
    if (![["trips", trips], ["markers", marks], ["turned", turned]].every(([key, value]) => store.write(key, value))) throw new Error("The phone did not save this. It may be out of space.");
    return added;
  }
  return { any, save, open };
})();
