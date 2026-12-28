"use strict";
// What someone's account keeps: trips, favorites and markers, here called things. Nothing in this file knows about AWS, so that
// npm test can check it. `db` is the table, `whoIs` reads a sign-in, and `forgetPerson` ends an account.
const MOST = { changes: 100, value: 20000, id: 200, all: 400000, rows: 1500 };
const YEAR = 365 * 86400; // how long a deleted thing is remembered, so that a phone from a drawer does not bring it back
const TYPES = ["trip", "trail", "place", "marker"];
const keyOf = ({ type, id }) => `${type}#${id}`;
const reply = (status, body) => ({ statusCode: status, headers: { "content-type": "application/json", "cache-control": "no-store" }, body: JSON.stringify(body) });

// One change as a device sends it, or null if it is not one. The map checks the inside of a thing before it uses it.
function read(one, now) {
  if (!one || !TYPES.includes(one.type) || typeof one.id !== "string" || !one.id || one.id.length > MOST.id || !Number.isFinite(one.changed)) return null;
  const value = one.value === null ? null : JSON.stringify(one.value);
  if (value !== null && (typeof one.value !== "object" || value.length > MOST.value)) return null;
  // A clock that runs ahead would win over everybody else's changes.
  return { type: one.type, id: one.id, changed: Math.min(one.changed, now), value, ...(value === null && { expires: Math.floor(now / 1000) + YEAR }) };
}

module.exports = ({ db, whoIs, forgetPerson, clock = Date.now }) => {
  // Takes the changes of a device, and answers with everything that the account has. Of each thing the newest change counts.
  async function sync(person, sent) {
    if (!Array.isArray(sent) || sent.length > MOST.changes) return reply(400, { error: "not understood" });
    const now = clock(), changes = sent.map((one) => read(one, now)), refused = [];
    if (changes.includes(null)) return reply(400, { error: "not understood" });
    if (await db.isGone(person)) return reply(410, { error: "gone" });
    let rows = new Map((await db.all(person)).map((row) => [keyOf(row), row])), size = 0, raced = false;
    for (const { value } of rows.values()) size += value?.length ?? 0;
    for (const change of changes) {
      const key = keyOf(change), have = rows.get(key), grows = (change.value?.length ?? 0) - (have?.value?.length ?? 0);
      if (have && have.changed >= change.changed) continue;
      if ((grows > 0 && size + grows > MOST.all) || (!have && rows.size >= MOST.rows)) { refused.push({ type: change.type, id: change.id }); continue; }
      // Another device may have been faster by a moment.
      if (await db.put(person, change)) { rows.set(key, change); size += grows; } else raced = true;
    }
    if (raced) rows = new Map((await db.all(person)).map((row) => [keyOf(row), row]));
    return reply(200, { refused, things: [...rows.values()].filter(({ value }) => value !== null).map(({ type, id, changed, value }) => ({ type, id, changed, value: JSON.parse(value) })) });
  }
  async function forget({ person, name }) {
    await db.markGone(person, Math.floor(clock() / 1000) + 2 * 3600); // a sign-in that is still good for an hour cannot bring it back
    await db.clear(person);
    await forgetPerson(name);
    return reply(200, {});
  }
  return async (event) => {
    const { method } = event.requestContext.http, path = event.rawPath, who = await whoIs((event.headers?.authorization ?? "").replace(/^Bearer /i, "")).catch(() => null);
    if (!who) return reply(401, { error: "sign in" });
    try {
      if (method === "POST" && path === "/v1/sync") {
        let sent;
        try { sent = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, "base64").toString() : event.body).changes; } catch { return reply(400, { error: "not understood" }); }
        return await sync(who.person, sent);
      }
      if (method === "DELETE" && path === "/v1/me") return await forget(who);
      return reply(404, { error: "not here" });
    } catch (error) {
      console.error(error.name); // no details: they could have someone's things in them
      return reply(500, { error: "try again" });
    }
  };
};
