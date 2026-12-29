"use strict";
// Trips, favorites, markers and hikes in one file: to keep somewhere safe, or to take along to another phone or computer.
window.backup = (() => {
  const { store, trips } = window, KIND = "backpacking-mapper", WAY = 2; // WAY goes up when the file is written in a new way
  const known = new Set(window.TRAIL_DATA.trails.map((t) => t.id));

  async function save() {
    const now = new Date(), hikes = await store.all("hikes").catch(() => []);
    const text = JSON.stringify({ kind: KIND, way: WAY, date: now.toISOString(), trips: trips.all(), favorites: trips.favorites(), markers: store.read("markers", []), turned: store.read("turned", []), hikes });
    return window.hikes.send(new File([text], `PA-Trails-${now.toLocaleDateString("en-CA")}.json`, { type: "application/json" }), "My things from PA Trails");
  }

  // ---------- opening one ----------
  // A file can be damaged, or made by someone else. So only what looks right comes in, piece by piece.
  const number = (v) => typeof v === "number" && Number.isFinite(v), words = (v, most) => (typeof v === "string" ? v.slice(0, most) : ""), list = (v) => (Array.isArray(v) ? v : []);
  const day = (v) => { const text = words(v, 10); return /^\d{4}-\d\d-\d\d$/.test(text) && number(Date.parse(text)) ? text : ""; };
  const place = (at) => Array.isArray(at) && number(at[0]) && number(at[1]) && Math.abs(at[0]) <= 180 && Math.abs(at[1]) <= 90;
  // Each thing once, without those that are here already.
  const fresh = (some, here = []) => { const seen = new Set(here); return some.filter((one) => one?.id && !seen.has(one.id) && seen.add(one.id)); };
  const readStart = (s) => (place(s?.at) && number(s.mile) ? { at: s.at.slice(0, 2), mile: s.mile } : null);
  const readGoal = (g) => place(g?.at) && number(g.mile) && { id: words(g.id, 40), at: g.at.slice(0, 2), mile: g.mile, metres: number(g.metres) ? g.metres : 0, name: words(g.name, 100), done: g.done === true };
  const readGoals = (goals) => fresh(list(goals).map(readGoal));
  const STARS = [1, 2, 3, 4, 5], readReview = (r) => (STARS.includes(r?.stars) ? { stars: r.stars, text: words(r.text, 2000), posted: STARS.includes(r.posted?.stars) ? { stars: r.posted.stars, text: words(r.posted.text, 2000) } : null } : null);
  function readTrip(t) {
    if (!known.has(t?.trail)) return null;
    const end = day(t.finished?.date), miles = t.finished?.miles;
    return { id: words(t.id, 40), trail: t.trail, name: words(t.name, 60), date: day(t.date), note: words(t.note, 2000), back: t.back === true, start: readStart(t.start), goals: readGoals(t.goals),
      finished: end && number(miles) && miles >= 0 ? { date: end, miles } : null, review: readReview(t.review), changed: number(t.changed) ? Math.min(t.changed, Date.now()) : 0 };
  }
  // Before version 0.10.0 a trail had one trip. It may be one of the trips here by now, and then the two have goals in common.
  function readOld({ trips: theirs, turned }) {
    const one = trips.fromOld(Object.fromEntries(Object.entries(theirs ?? {}).filter(([trail]) => known.has(trail)).map(([trail, trip]) => [trail, { start: readStart(trip?.start), goals: readGoals(trip?.goals) }])), list(turned));
    return one.flatMap((trip) => {
      const ids = trip.goals.map((goal) => goal.id), mine = trips.all().find((own) => own.trail === trip.trail && (ids.length ? own.goals.some(({ id }) => ids.includes(id)) : String(own.start?.at) === String(trip.start.at)));
      if (!mine) return [trip];
      const more = fresh(trip.goals, mine.goals.map((goal) => goal.id));
      return more.length ? [{ ...mine, goals: [...mine.goals, ...more], changed: mine.changed + 1 }] : [];
    });
  }
  const readPlace = (p) => place(p?.at) && { id: words(p.id, 200), layer: words(p.layer, 20), kind: words(p.kind, 100) || "Place", name: words(p.name, 100), at: p.at.slice(0, 2), date: number(p.date) ? p.date : Date.now() };
  const readMarker = (m) => place(m?.at) && { id: words(m.id, 40), at: m.at.slice(0, 2), name: words(m.name, 60) || "Marker", date: number(m.date) ? m.date : Date.now() };
  function readHike(one) {
    const points = list(one?.points).filter((p) => place(p) && (p[2] === null || number(p[2])) && number(p[3])).map((p) => [...p.slice(0, 4), ...(p[4] ? [1] : [])]);
    if (points.length < 2) return null;
    const { id, trail, name, practice, start, end } = one;
    return { id: words(id, 40), trail: known.has(trail) ? trail : null, name: words(name, 100) || "Hike", practice: practice === true, start: number(start) ? start : points[0][3], end: number(end) ? end : points[points.length - 1][3], ...window.hikes.sum(points), points };
  }
  // Adds what is not here yet. A trip that is here changes only if the one in the file was changed later. So opening the same
  // file twice does no harm.
  async function open(file) {
    const all = await file.text().then(JSON.parse).catch(() => null);
    if (all?.kind !== KIND) throw new Error("This is not a file from this map.");
    if (all.way > WAY) throw new Error("This file is from a newer version of the map. Update the map first.");
    const some = (ids) => [...new Set(list(ids).filter((id) => known.has(id)))], markers = store.read("markers", []);
    const hikes = fresh(list(all.hikes).map(readHike), await store.keys("hikes")), marks = fresh(list(all.markers).map(readMarker), markers.map((m) => m.id));
    await store.putAll("hikes", hikes.map((one) => [one.id, one]));
    const kept = [trips.take(all.way >= 2 ? fresh(list(all.trips).map(readTrip)) : readOld(all)),
      trips.takeFavorites({ trails: some(all.favorites?.trails), places: fresh(list(all.favorites?.places).map(readPlace)) }),
      store.write("markers", [...markers, ...marks]), store.write("turned", [...new Set([...store.read("turned", []), ...some(all.turned)])])];
    if (!kept.every(Boolean)) throw new Error("This was not saved. Your device may be out of space.");
    return { trips: kept[0].added, favorites: kept[1].added, markers: marks.length, hikes: hikes.length, updated: kept[0].updated };
  }
  return { save, open, pieces: { known, readTrip, readPlace, readMarker } };
})();
