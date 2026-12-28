"use strict";
// Keeps trips, favorites and markers the same on this device and in someone's account. Everything is saved here first, and sent
// when there is service. Of each thing the newest change counts. Nothing here touches the page, so that npm test can check it.
//
// `sent` is what the account and this device had in common last, and whose account it was. What differs from it is a change, and
// `waiting` says when it was made.
window.sync = (() => {
  const { store, trips, backup } = window, AT_ONCE = 50, PAUSE = 2500, MOST = 19000; // letters in one thing. The server takes a little more
  const { readTrip, readPlace, readMarker, known } = backup.pieces;
  const watchers = new Set(), tell = () => { for (const watcher of watchers) watcher(); };
  const READ = { trip: readTrip, place: readPlace, marker: readMarker, trail: (one) => (known.has(one?.id) ? { id: one.id } : null) };
  let account = null, timer = 0, running = null, again = false, state = "";

  // What is on this device: "trip#abc" -> the trip, and so on.
  function here() {
    const { trails, places } = trips.favorites(), all = new Map();
    for (const [type, list] of [["trip", trips.all()], ["trail", trails.map((id) => ({ id }))], ["place", places], ["marker", store.read("markers", [])]]) for (const one of list) all.set(`${type}#${one.id}`, one);
    return all;
  }
  const base = () => ({ owner: null, things: {}, ...store.read("sent", {}) });
  const waiting = () => store.read("waiting", {});
  // Notes what someone has changed since the last time, and when.
  function note() {
    if (!account?.who()) return {};
    const { things } = base(), before = waiting(), now = here(), next = {};
    for (const [key, one] of now) {
      const text = JSON.stringify(one);
      if (things[key] !== text) next[key] = before[key]?.text === text ? before[key] : { text, changed: one.changed ?? Date.now() };
    }
    for (const key of Object.keys(things)) if (!now.has(key)) next[key] = before[key]?.text === null ? before[key] : { text: null, changed: Date.now() };
    if (JSON.stringify(next) !== JSON.stringify(before)) store.write("waiting", next);
    return next;
  }
  const split = (key) => { const at = key.indexOf("#"); return { type: key.slice(0, at), id: key.slice(at + 1) }; };

  // Puts together what the account has and what someone changed here while the question was on its way.
  function merge(theirs, asked, refused) {
    const now = note(), next = new Map(), things = {}, left = {};
    for (const { type, id, value } of theirs) {
      const one = READ[type]?.(value); // null if this copy of the map is too old to know it. It stays in the account
      if (one?.id === id) { next.set(`${type}#${id}`, one); things[`${type}#${id}`] = JSON.stringify(one); }
    }
    for (const [key, change] of Object.entries(now)) {
      if (asked[key]?.changed === change.changed && asked[key].text === change.text && !refused.has(key)) continue; // the account knows it
      left[key] = change;
      if (change.text === null) next.delete(key); else next.set(key, JSON.parse(change.text));
    }
    const of = (type) => [...next].filter(([key]) => split(key).type === type).map(([, one]) => one);
    const kept = trips.replace(of("trip"), { trails: of("trail").map(({ id }) => id), places: of("place") }) && store.write("markers", of("marker"))
      && store.write("sent", { owner: account.who().id, things }) && store.write("waiting", left);
    if (!kept) throw new Error("not saved");
    trips.tell(window.document?.activeElement?.matches?.("input, textarea") ?? false);
  }
  async function round() {
    const person = account.who();
    if (!person) return;
    // Someone else was signed in on this device. What their account has already is theirs, and goes.
    const { owner, things } = base();
    if (owner && owner !== person.id) { drop((key, one) => things[key] === JSON.stringify(one)); store.write("waiting", {}); store.write("sent", { owner: person.id, things: {} }); trips.tell(); }
    const asked = note(), big = (key) => (asked[key].text?.length ?? 0) > MOST, keys = Object.keys(asked).filter((key) => !big(key)), refused = new Set(Object.keys(asked).filter(big));
    let said;
    for (let i = 0; i === 0 || i < keys.length; i += AT_ONCE) {
      said = await account.api("POST", "/v1/sync", { changes: keys.slice(i, i + AT_ONCE).map((key) => ({ ...split(key), changed: asked[key].changed, value: JSON.parse(asked[key].text) })) });
      for (const one of said.refused) refused.add(`${one.type}#${one.id}`);
    }
    if (account.who()?.id !== person.id) return; // signed out meanwhile
    merge(said.things, asked, refused);
    state = refused.size ? "full" : "";
  }
  // One at a time, also if the map is open in two windows.
  function run() {
    clearTimeout(timer);
    if (!account?.who()) return Promise.resolve();
    if (running) { again = true; return running; }
    const alone = window.navigator?.locks ? (what) => window.navigator.locks.request("mapper-sync", what) : (what) => what();
    running = alone(round).catch((error) => { state = error.message; }).finally(() => { running = null; tell(); if (again) { again = false; soon(); } });
    return running;
  }
  function soon() {
    if (!account?.who()) return;
    note(); tell();
    clearTimeout(timer);
    timer = setTimeout(run, PAUSE);
  }
  function drop(which = () => true) {
    const all = [...here()].filter(([key, one]) => !which(key, one)), of = (type) => all.filter(([key]) => split(key).type === type).map(([, one]) => one);
    return trips.replace(of("trip"), { trails: of("trail").map(({ id }) => id), places: of("place") }) && store.write("markers", of("marker"));
  }
  return {
    run, soon, watch: (what) => watchers.add(what),
    get left() { return Object.keys(note()).length; }, get state() { return state; },
    // After signing out. `keep` leaves the things on the device, for someone who deletes the account.
    end(keep) { clearTimeout(timer); state = ""; if (!keep) drop(); store.write("sent", {}); store.write("waiting", {}); trips.tell(); },
    start(who) { account = who; trips.watch(() => { if (!running && account.who() && Object.keys(note()).length) soon(); }); },
  };
})();
