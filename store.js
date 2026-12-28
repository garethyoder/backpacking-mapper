"use strict";
// What the device keeps. Small things (trips, favorites, markers, settings) are in localStorage, which can be written at once,
// before a phone closes the page. Map tiles and hikes are in a database.
window.store = (() => {
  const NAME = "backpacking-mapper", TABLES = ["tiles", "hikes", "track"];
  let opening = null;
  const open = () => (opening ??= new Promise((done, fail) => {
    const ask = indexedDB.open(NAME, 1);
    ask.onupgradeneeded = () => { for (const table of TABLES) ask.result.createObjectStore(table); };
    ask.onsuccess = () => {
      // Phones can close the database behind the page's back. The next request then opens it again.
      ask.result.onclose = () => { opening = null; };
      ask.result.onversionchange = () => { ask.result.close(); opening = null; };
      done(ask.result);
    };
    ask.onerror = () => { opening = null; fail(ask.error); };
  }));
  async function run(table, mode, work) {
    const attempt = async () => {
      const db = await open();
      return new Promise((done, fail) => {
        const all = db.transaction(table, mode), ask = work(all.objectStore(table));
        all.oncomplete = () => done(ask?.result);
        all.onerror = all.onabort = () => fail(all.error ?? new Error("The phone did not save this."));
      });
    };
    try { return await attempt(); } catch (error) {
      if (error?.name !== "InvalidStateError") throw error;
      opening = null;
      return attempt();
    }
  }
  // The names say whose they are, because at the map's old address other sites share this storage.
  const read = (key, usual) => { try { return JSON.parse(localStorage.getItem(`mapper-${key}`)) ?? usual; } catch { return usual; } };
  const write = (key, value) => { try { localStorage.setItem(`mapper-${key}`, JSON.stringify(value)); return true; } catch { return false; } };
  return {
    read, write,
    get: (table, key) => run(table, "readonly", (t) => t.get(key)),
    keys: (table, range) => run(table, "readonly", (t) => t.getAllKeys(range)),
    all: (table, range) => run(table, "readonly", (t) => t.getAll(range)),
    put: (table, key, value) => run(table, "readwrite", (t) => t.put(value, key)),
    putAll: (table, rows) => run(table, "readwrite", (t) => { let last; for (const [key, value] of rows) last = t.put(value, key); return last; }),
    remove: (table, keys) => run(table, "readwrite", (t) => { let last; for (const key of keys) last = t.delete(key); return last; }),
    under: (start) => IDBKeyRange.bound(start, `${start}\uffff`),
  };
})();
