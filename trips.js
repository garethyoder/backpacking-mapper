"use strict";
// Someone's trips and favorites, as this device keeps them. A trip is on one trail, and a trail can have many of them.
// Nothing here touches the page or the map, so that all of it can be tested on its own.
window.trips = (() => {
  const { store } = window, { metresBetween } = window.measure;
  // Told after every change, and whether someone is still typing: a page must not draw itself again under their hands.
  const watchers = new Set(), tell = (typing = false) => { for (const watcher of watchers) watcher(typing); };
  // Everything that saves says whether the device has kept it.
  const keep = (key, value, typing) => { const kept = store.write(key, value); if (kept) tell(typing); return kept; };
  // It begins with the time, so that sorting by it puts the newest last.
  const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

  // ---------- trips ----------
  // The miles are those of the data files, which run the trail's preferred way. `back` is for a trip that goes the other way.
  const make = (trail, more) => ({ id: newId(), trail, name: "", date: "", note: "", back: false, start: null, goals: [], finished: null, review: null, ...more });
  // `review` is what someone thinks of the trail once they have walked it: { stars: 1 to 5, text, posted }.
  // `posted` is what other hikers see of that, or null.
  // Before version 0.10.0 a trail had one trip, without a name.
  const fromOld = (old, turned) => Object.entries(old).filter(([, trip]) => trip.start || trip.goals.length)
    .map(([trail, { start, goals }]) => ({ ...make(trail, { start, goals, back: turned.includes(trail) }), changed: Date.now() }));
  // They become trips like all others, once. The old copy stays where it was.
  if (!store.read("my-trips", null)) store.write("my-trips", fromOld(store.read("trips", {}), store.read("turned", [])));

  const all = () => store.read("my-trips", []);
  const get = (id) => all().find((trip) => trip.id === id) ?? null;
  function save(trip, typing) {
    const list = all(), at = list.findIndex(({ id }) => id === trip.id), next = { ...trip, changed: Date.now() };
    if (at < 0) list.push(next); else list[at] = next;
    return keep("my-trips", list, typing);
  }
  const remove = (id) => keep("my-trips", all().filter((trip) => trip.id !== id));
  // Trips from somewhere else, such as a file. If a trip is here already, the copy that was changed last counts.
  function take(theirs) {
    const list = all(), n = { added: 0, updated: 0 };
    for (const trip of theirs) {
      const at = list.findIndex(({ id }) => id === trip.id);
      if (at < 0) { list.push(trip); n.added++; } else if (trip.changed > list[at].changed) { list[at] = trip; n.updated++; }
    }
    return (n.added + n.updated === 0 || keep("my-trips", list)) && n;
  }

  // All of them at once, as an account has them. Whoever calls this tells the page.
  const replace = (list, { trails, places }) => { found.clear(); return store.write("my-trips", list) && store.write("favorites", { trails, places }); };

  const newest = (a, b) => (a.id < b.id ? 1 : -1);
  // The next one first, and after those with a date the others, from the newest back.
  const planned = () => all().filter((trip) => !trip.finished).sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || newest(a, b));
  const completed = (trail) => all().filter((trip) => trip.finished && (!trail || trip.trail === trail)).sort((a, b) => b.finished.date.localeCompare(a.finished.date) || newest(a, b));
  // The trip that goals go to and that walking mode follows: the one someone opened last, or else the newest. It is never a completed one.
  function current(trail) {
    const some = all().filter((trip) => trip.trail === trail && !trip.finished).sort(newest), chosen = store.read("chosen", {})[trail];
    return some.find(({ id }) => id === chosen) ?? some[0] ?? null;
  }
  const choose = ({ id, trail }) => store.write("chosen", { ...store.read("chosen", {}), [trail]: id });
  // The same walk once more, as a trip of its own.
  const again = ({ trail, back, start, goals }) => make(trail, { back, start, goals: goals.map((goal) => ({ ...goal, id: newId(), done: false })) });

  // ---------- favorites ----------
  const favorites = () => ({ trails: [], places: [], ...store.read("favorites", {}) });
  const likesTrail = (id) => favorites().trails.includes(id);
  function likeTrail(id, yes) {
    const { trails, places } = favorites();
    return keep("favorites", { trails: [...trails.filter((other) => other !== id), ...(yes ? [id] : [])], places });
  }
  // Places have no number that stays the same when the data is built again. So a favorite goes by its kind and position, and by
  // its name, because two streams can meet at the trail.
  const NEAR = 100; // metres that a place may have moved since
  const keyOf = ({ layer, kind, name, at }) => `${layer} ${at.map((v) => v.toFixed(5)).join(" ")} ${name || kind}`;
  let byKey = null;
  const found = new Map();
  // The place on the map that a favorite stands for, or null if the map has it no more.
  function placeOf({ id, layer, at }) {
    if (!found.has(id)) {
      const { points } = window.POINT_DATA;
      byKey ??= new Map(points.map((p) => [keyOf(p), p]));
      const near = byKey.has(id) ? [] : points.filter((p) => p.layer === layer).map((p) => ({ p, metres: metresBetween(p.at, at) })).filter(({ metres }) => metres < NEAR).sort((a, b) => a.metres - b.metres);
      found.set(id, byKey.get(id) ?? near[0]?.p ?? null);
    }
    return found.get(id);
  }
  const likesPlace = (p) => favorites().places.some((one) => placeOf(one) === p);
  function likePlace(p, yes) {
    const { trails, places } = favorites(), { layer, kind, name = "", at } = p;
    return keep("favorites", { trails, places: [...places.filter((one) => placeOf(one) !== p), ...(yes ? [{ id: keyOf(p), layer, kind, name, at, date: Date.now() }] : [])] });
  }
  // For a favorite that the map has no more.
  const forget = (id) => { const { trails, places } = favorites(); return keep("favorites", { trails, places: places.filter((one) => one.id !== id) }); };
  function takeFavorites(theirs) {
    const { trails, places } = favorites(), more = { trails: theirs.trails.filter((id) => !trails.includes(id)), places: theirs.places.filter(({ id }) => !places.some((one) => one.id === id)) }, n = { added: more.trails.length + more.places.length };
    return (!n.added || keep("favorites", { trails: [...trails, ...more.trails], places: [...places, ...more.places] })) && n;
  }

  return { make, fromOld, all, get, save, remove, take, replace, planned, completed, current, choose, again, favorites, likesTrail, likeTrail, likesPlace, likePlace, placeOf, forget, takeFavorites, tell, watch: (what) => watchers.add(what) };
})();
