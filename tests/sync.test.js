"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), make = require("../server/api/things.js"), { table } = require("./table.js"), { load } = require("./load.js");
// Two devices and the real server code, with a table in memory. A device is what it keeps; opening the map loads the scripts again.
let kept, online = true, during = null;
window.store = { read: (key, usual) => (kept.has(key) ? JSON.parse(kept.get(key)) ?? usual : usual), write: (key, value) => { kept.set(key, JSON.stringify(value)); return true; } };
function world() {
  online = true; during = null;
  const db = table(), handler = make({ db, whoIs: async (token) => ({ person: token, name: token }), forgetPerson: async () => {} });
  const device = () => {
    const own = new Map();
    const open = () => {
      kept = own; load("trips.js", "backup.js", "sync.js");
      sync.start({ who: () => store.read("account", null), api: async (method, rawPath, body) => {
        if (!online) throw new Error("no answer");
        const { statusCode, body: said } = await handler({ requestContext: { http: { method } }, rawPath, headers: { authorization: `Bearer ${store.read("account").id}` }, body: JSON.stringify(body) });
        during?.(); during = null;
        if (statusCode !== 200) throw new Error(`answer ${statusCode}`);
        return JSON.parse(said);
      } });
    };
    return { open, signIn: async (id) => { open(); store.write("account", { id }); await sync.run(); }, sync: async () => { open(); await sync.run(); } };
  };
  return { db, a: device(), b: device() };
}
const wait = () => new Promise((done) => setTimeout(done, 3)), names = () => trips.all().map(({ name }) => name).sort();
const add = (name) => { const trip = trips.make("old-loggers", { name }); trips.save(trip); return trip.id; };
test.afterEach(() => sync.end());

test("what is on the device goes into the account, and from there onto the next device", async () => {
  const { a, b } = world();
  a.open(); add("before"); trips.likeTrail("loyalsock", true); trips.likePlace(POINT_DATA.points[0], true); store.write("markers", [{ id: "m", at: [-77, 41], name: "Spring", date: 1 }]);
  await a.signIn("ann");
  assert.equal(sync.left, 0);
  b.open(); add("also here");
  await b.signIn("ann");
  assert.deepEqual([names(), trips.likesTrail("loyalsock"), trips.likesPlace(POINT_DATA.points[0]), store.read("markers")[0].name], [["also here", "before"], true, true, "Spring"]);
  await a.sync();
  assert.deepEqual([names(), sync.left], [["also here", "before"], 0]);
});
test("changes made on both without service: the newest one counts, and what was deleted stays away", async () => {
  const { a, b } = world();
  a.open(); const [one, two] = [add("one"), add("two")]; trips.likeTrail("loyalsock", true);
  await a.signIn("ann"); await b.signIn("ann");
  online = false;
  await a.sync(); await wait(); trips.save({ ...trips.get(one), name: "one, first" }); trips.remove(two); trips.likeTrail("loyalsock", false); await sync.run();
  assert.equal(sync.left, 3);
  await b.sync(); await wait(); trips.save({ ...trips.get(one), name: "one, later" });
  online = true;
  await b.sync(); await a.sync(); await b.sync();
  for (const device of [a, b]) { device.open(); assert.deepEqual([names(), trips.likesTrail("loyalsock"), sync.left], [["one, later"], false, 0]); }
});
test("a change made while the answer is on its way is kept and sent next", async () => {
  const { a, b } = world();
  a.open(); const id = add("first"); await a.signIn("ann");
  during = () => { trips.save({ ...trips.get(id), name: "typed meanwhile" }); add("new"); };
  await sync.run();
  assert.deepEqual([names(), sync.left], [["new", "typed meanwhile"], 2]);
  await sync.run(); await b.signIn("ann");
  assert.deepEqual(names(), ["new", "typed meanwhile"]);
});
test("a trip on a trail that this copy of the map does not know stays in the account", async () => {
  const { db, a } = world();
  await a.signIn("ann");
  await db.put("ann", { type: "trip", id: "x", changed: 5, value: JSON.stringify({ id: "x", trail: "a-new-trail" }) });
  await a.sync(); await a.sync();
  assert.deepEqual([names(), sync.left, db.of("ann").get("trip#x").value !== null], [[], 0, true]);
});
test("the next person does not get what is in the account of the one before", async () => {
  const { db, a } = world();
  a.open(); add("Ann's"); await a.signIn("ann");
  store.write("account", null); add("not in an account yet"); // Ann's sign-in ran out
  await a.signIn("bo");
  assert.deepEqual([names(), db.of("bo").size, db.of("ann").size], [["not in an account yet"], 1, 1]);
  sync.end(); store.write("account", null);
  assert.deepEqual([names(), store.read("markers")], [[], []]);
});
test("something too big does not hold up the rest", async () => {
  const { a } = world();
  a.open(); add("x".repeat(20000)); add("small"); await a.signIn("ann");
  assert.deepEqual([names().length, sync.left, sync.state], [2, 1, "full"]);
});
