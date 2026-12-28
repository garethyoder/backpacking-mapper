"use strict";
// The table, in memory. Like the real one, it takes only what is newer.
function table() {
  const all = new Map(), gone = new Set(), of = (person) => all.get(person) ?? all.set(person, new Map()).get(person);
  return { gone, of,
    all: async (person) => [...of(person).values()], isGone: async (person) => gone.has(person), markGone: async (person) => { gone.add(person); }, clear: async (person) => { all.delete(person); },
    put: async (person, thing) => { const key = `${thing.type}#${thing.id}`, have = of(person).get(key); if (have && have.changed >= thing.changed) return false; of(person).set(key, thing); return true; } };
}
module.exports = { table };
