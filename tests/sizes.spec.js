"use strict";
const { test, expect, devices, chromium, webkit } = require("@playwright/test");
const { open } = require("./helpers.js");
const SIZES = [["iPhone SE", webkit], ["iPhone 15 Pro Max", webkit], ["iPhone 15 Pro Max landscape", webkit], ["Galaxy S9+", chromium], ["Pixel 7", chromium], ["Pixel 7 landscape", chromium], ["iPad Mini", webkit], ["iPad Mini landscape", webkit]];
for (const [name, engine] of SIZES) {
  test(`${name}: every page fits, and buttons are big enough for a finger`, async () => {
    const browser = await engine.launch(), context = await browser.newContext({ ...devices[name], deviceScaleFactor: 1, baseURL: "http://127.0.0.1:8123/" }), page = await context.newPage();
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
      await page.evaluate(() => app.select("old-loggers"));
      await page.evaluate(() => { app.plan.menu(measure.spotAt(app.page.routeOf("old-loggers"), 9)); document.querySelector(".menu .main").click(); });
      for (const tab of ["trails", "plan", "saved", "walk"]) {
        await page.evaluate((t) => { app.showTab(t); if (t === "walk") { app.rehearsal.start(); app.setPanel(true); } }, tab);
        await page.waitForTimeout(250);
        const bad = await page.evaluate(() => {
          const found = [], seen = (el) => el.getClientRects().length > 0;
          if (document.documentElement.scrollWidth > innerWidth) found.push("the page is wider than the screen");
          for (const b of document.querySelectorAll("#tabs button, .tab button:not(.link):not(.grip), #walk-tools button, #walk-top button, .save button:not(.link)")) {
            const r = b.getBoundingClientRect();
            if (!seen(b)) continue;
            if (r.height < 39.5) found.push(`${b.textContent} is only ${r.height} high`);
            if (r.left < -1 || r.right > innerWidth + 1) found.push(`${b.textContent} is off the screen`);
            if (b.scrollWidth > b.clientWidth + 1) found.push(`${b.textContent} does not fit`);
          }
          const panel = document.getElementById("panel").getBoundingClientRect(), bar = document.getElementById("tabs").getBoundingClientRect();
          if (panel.height && panel.bottom > bar.top + 1) found.push("the page goes under the bar");
          return found;
        });
        expect(bad, tab).toEqual([]);
      }
      // The settings fit above the bar, over the walking sheet, and a code fits on the screen.
      await page.getByRole("button", { name: "Settings" }).click();
      const fits = (id) => page.evaluate((name) => { const r = document.getElementById(name).getBoundingClientRect(), bar = name === "settings" ? document.getElementById("tabs").getBoundingClientRect().top : innerHeight; return r.width > 100 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= bar + 1; }, id);
      expect(await fits("settings")).toBe(true);
      await page.getByRole("button", { name: "Send to phone" }).click();
      expect(await fits("send")).toBe(true);
      await page.locator("#send-close").click();
      expect(errors).toEqual([]);
    } finally { await browser.close(); }
  });
}
