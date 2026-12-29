"use strict";
// What other hikers think of a trail: a number from 1.0 to 5.0, and their comments. They come from the accounts, so a map without
// those has none. Someone's own stars and comments are in their trip (plan.js), and the server takes from there what they posted.
window.reviews = (() => {
  const ENOUGH = 5; // people. With fewer, one opinion decides too much, and the map shows how popular the trail is instead
  const { CLOUD, store, el: h } = window, { button, twice } = h, { tell, live } = h.news(), watchers = new Set();
  const able = Boolean(CLOUD) && location.protocol.startsWith("http"), known = new Set(window.TRAIL_DATA.trails.map((t) => t.id));
  const say = (text) => window.app.say(text), signedIn = () => Boolean(window.account?.who());

  // Reading is for everyone. Someone who is signed in says so, because then the server can tell which comment is their own.
  async function ask(method, path, body) {
    if (signedIn()) try { return await window.account.api(method, path, body); } catch (error) { if (method !== "GET") throw error; }
    const reply = await fetch(CLOUD.api + path);
    if (!reply.ok) throw new Error(`answer ${reply.status}`);
    return reply.json();
  }

  // ---------- the number of each trail ----------
  // The last ones are kept, for when there is no service: { trail: [how many, sum of their stars] }.
  const read = (trails) => Object.fromEntries(Object.entries(trails ?? {}).filter(([id, two]) => known.has(id) && Array.isArray(two) && two.every(Number.isInteger) && two[0] > 0 && two[1] >= two[0] && two[1] <= 5 * two[0]));
  let ratings = able ? read(store.read("ratings", {})) : {};
  function of(id) {
    if (!Object.hasOwn(ratings, id)) return null; // nobody has rated it yet
    const [n, sum] = ratings[id];
    return { n, enough: n >= ENOUGH, average: (Math.round((sum / n) * 10) / 10).toFixed(1), from: `${n} ${n === 1 ? "rating" : "ratings"}` };
  }
  async function load() {
    if (!able) return;
    try { ratings = read((await ask("GET", "/v1/ratings")).trails); } catch { return; } // no service: the last ones stay
    store.write("ratings", ratings);
    tell();
    for (const watcher of watchers) watcher();
  }
  // After someone has posted something, or taken it back.
  async function refresh() { await window.sync.run(); await load(); }

  // ---------- on a trail's page ----------
  const month = (date) => (/^\d{4}-\d\d$/.test(date) ? new Date(`${date}-15T12:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" }) : "");
  function box(trail) {
    const title = h("summary"), room = h("div", { className: "comments" }), made = h("details", { className: "group", hidden: true }, title, room);
    async function change(path, body, done) {
      if (!signedIn()) return say("Sign in to report a comment. It is in the settings.");
      try { await ask("POST", path, { trail, ...body }); say(done); } catch { return say("That did not work. Try again when you have a connection."); }
      fill();
    }
    const row = ({ id, stars, text, date, mine, hidden }, owner) => h("section", {},
      h("p", {}, h("b", {}, Number(stars).toFixed(1)), ` ${month(date) && `Walked in ${month(date)}`}${mine ? " (yours)" : ""}`),
      hidden && h("p", { className: "small" }, hidden === "owner" ? "Removed. Only you see it." : "Hidden after reports. Only you see it."),
      h("p", { className: "said" }, String(text)),
      h("p", { className: "acts" }, owner ? (hidden ? button("Show it again", () => change("/v1/hide", { id, hide: false }, "Everyone can see it again."), "link") : twice("Remove", "Really remove it?", () => change("/v1/hide", { id, hide: true }, "Removed.")))
        : !mine && twice("Report", "Really report it?", () => change("/v1/report", { id }, "Thank you. A comment that several people report is hidden."))));
    let asked = 0;
    async function fill() {
      const mine = ++asked;
      if (!room.childNodes.length) room.replaceChildren(h("p", {}, "Loading"));
      const got = await ask("GET", `/v1/reviews/${trail}`).catch(() => null);
      if (mine !== asked) return;
      if (!Array.isArray(got?.reviews)) return room.replaceChildren(h("p", {}, "The comments need a connection."));
      h.put(room, got.reviews.length ? got.reviews.map((one) => row(one, got.owner)) : h("p", {}, "Nobody has written a comment yet."),
        h("p", { className: "small" }, "Comments are from other hikers, and nobody has checked them. Conditions change."));
    }
    made.addEventListener("toggle", () => { if (made.open) fill(); });
    return live(made, () => {
      const one = of(trail);
      made.hidden = !one;
      if (one) title.textContent = `Ratings and comments (${one.enough ? `${one.average} from ` : ""}${one.from})`;
      if (one && made.open) fill();
    });
  }
  if (able) addEventListener("online", load);
  return { able, signedIn, of, box, load, refresh, watch: (what) => watchers.add(what) };
})();
