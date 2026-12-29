"use strict";
const { test, expect, devices, chromium, webkit } = require("@playwright/test");
const { open } = require("./helpers.js");
const SIZES = [["iPhone SE", webkit], ["iPhone 15 Pro Max", webkit], ["iPhone 15 Pro Max landscape", webkit], ["Galaxy S9+", chromium], ["Pixel 7", chromium], ["Pixel 7 landscape", chromium], ["iPad Mini", webkit], ["iPad Mini landscape", webkit]];
for (const [name, engine] of SIZES) {
  test(`${name}: every page fits, and buttons are big enough for a finger`, async ({ baseURL }) => {
    const browser = await engine.launch(), context = await browser.newContext({ ...devices[name], deviceScaleFactor: 1, baseURL }), page = await context.newPage();
    try {
      const errors = await open(page);
      // The offer for the home screen, on the map, and the steps for an iPhone.
      await page.evaluate(() => { app.select(null); app.setPanel(false); });
      const offer = await page.locator("#install .main").boundingBox();
      expect(offer.height).toBeGreaterThan(43); expect(offer.x + offer.width).toBeLessThanOrEqual(page.viewportSize().width);
      if (engine === webkit) {
        await page.locator("#install .main").click();
        const guide = await page.locator("#guide").boundingBox();
        expect(guide.y).toBeGreaterThanOrEqual(0); expect(guide.y + guide.height).toBeLessThanOrEqual(page.viewportSize().height);
        expect(await page.locator("#guide").evaluate((g) => g.scrollTop), "the guide starts at step 1").toBe(0);
        await page.locator("#guide-close").click();
      }
      // A message, such as the one that there is no service. Nothing may cover it, not even the open page of a trail.
      const covered = () => page.evaluate(() => {
        const box = document.getElementById("status"), was = [box.textContent, box.hidden];
        [box.textContent, box.hidden] = ["Hill shading tiles are not loading. Check your connection.", false];
        const { left, top, right, bottom } = box.getBoundingClientRect(), found = [];
        for (const open of [true, false]) {
          document.querySelector(".maplibregl-ctrl-attrib").classList.toggle("maplibregl-compact-show", open);
          for (const [x, y] of [[left + 6, top + 6], [right - 6, top + 6], [left + 6, bottom - 6], [right - 6, bottom - 6], [(left + right) / 2, (top + bottom) / 2]]) if (document.elementFromPoint(x, y) !== box) found.push(document.elementFromPoint(x, y)?.outerHTML.slice(0, 80) ?? "off the screen");
        }
        [box.textContent, box.hidden] = was;
        return found;
      });
      expect(await covered(), "a message on the map").toEqual([]);
      await page.evaluate(() => app.select("old-loggers"));
      expect(await covered(), "a message over an open trail").toEqual([]);
      await page.evaluate(() => { app.plan.menu(measure.spotAt(app.page.routeOf("old-loggers"), 9)); document.querySelector(".menu .main").click(); });
      // A favorite and a marker with a long name, and a trip that is over.
      await page.evaluate(() => {
        trips.likePlace(POINT_DATA.points.reduce((a, b) => ((b.name ?? "").length > (a.name ?? "").length ? b : a)), true);
        store.write("markers", [{ id: "1", at: [-76.9, 41.5], name: "A blowdown that takes some time to get around on the left", date: 1 }]);
        trips.save(trips.make("mid-state", { id: "0", name: "From the Maryland line to New York with everybody", date: "2026-05-01", finished: { date: "2026-06-04", miles: 319.4 }, review: { stars: 4, text: "Long" } }));
      });
      for (const tab of ["trails", "plan", "all trips", "completed", "saved", "walk"]) {
        await page.evaluate((t) => {
          if (t === "all trips") return app.plan.all();
          if (t === "completed") return document.querySelector("#plan .trips:last-of-type button").click();
          app.showTab(t);
          if (t === "walk") { app.rehearsal.start(); app.setPanel(true); }
        }, tab);
        await page.waitForTimeout(250);
        const bad = await page.evaluate(() => {
          const found = [], seen = (el) => el.getClientRects().length > 0;
          if (document.documentElement.scrollWidth > innerWidth) found.push("the page is wider than the screen");
          for (const b of document.querySelectorAll("#tabs button, .tab button:not(.grip), .field input, #walk-tools button, #walk-top button, .save button, .starts button, .heart, .rating label")) {
            const r = b.getBoundingClientRect();
            if (!seen(b)) continue;
            if (r.height < 39.5) found.push(`${b.textContent} is only ${r.height} high`);
            if (r.left < -1 || r.right > innerWidth + 1) found.push(`${b.textContent} is off the screen`);
            // A long name scrolls inside its field, but a button has to show all of its text.
            if (b.tagName === "BUTTON" && b.scrollWidth > b.clientWidth + 1) found.push(`${b.textContent} does not fit`);
          }
          const panel = document.getElementById("panel").getBoundingClientRect(), bar = document.getElementById("tabs").getBoundingClientRect();
          if (panel.height && panel.bottom > bar.top + 1) found.push("the page goes under the bar");
          return found;
        });
        expect(bad, tab).toEqual([]);
      }
      // The settings fit above the bar, over the walking sheet, and have Share in the place of the code.
      await page.getByRole("button", { name: "Settings" }).click();
      const fits = (id) => page.evaluate((name) => { const r = document.getElementById(name).getBoundingClientRect(), bar = name === "settings" ? document.getElementById("tabs").getBoundingClientRect().top : innerHeight; return r.width > 100 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= bar + 1; }, id);
      expect(await fits("settings")).toBe(true);
      await expect(page.locator("#send-open")).toBeHidden();
      expect((await page.locator("#share-map").boundingBox()).height).toBeGreaterThanOrEqual(43.5);
      expect(errors).toEqual([]);
    } finally { await browser.close(); }
  });
}
