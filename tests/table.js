"use strict";
// The table, in memory. Like the real one, it takes only what is newer.
function table() {
  const all = new Map(), gone = new Set(), of = (person) => all.get(person) ?? all.set(person, new Map()).get(person);
  const out = () => [...all].flatMap(([person, rows]) => [...rows.values()].filter((row) => row.trail).map((row) => ({ ...row, person }))), at = (person, trail) => of(person).get(`review#${trail}`);
  return { gone, of,
    ratings: async () => out(), reviews: async (trail) => out().filter((row) => row.trail === trail).sort((a, b) => b.posted - a.posted),
    putReview: async (person, row) => { of(person).set(`review#${row.id}`, row); }, dropReview: async (person, trail) => { of(person).delete(`review#${trail}`); },
    report: async (person, trail, by) => (at(person, trail).reports ??= new Set()).add(by).size,
    hide: async (person, trail, why) => { const row = at(person, trail); if (why) { row.hidden = why; delete row.checked; } else { row.checked = true; delete row.hidden; } },
    all: async (person) => [...of(person).values()], isGone: async (person) => gone.has(person), markGone: async (person) => { gone.add(person); }, clear: async (person) => { all.delete(person); },
    put: async (person, thing) => { const key = `${thing.type}#${thing.id}`, have = of(person).get(key); if (have && have.changed >= thing.changed) return false; of(person).set(key, thing); return true; } };
}
module.exports = { table };
