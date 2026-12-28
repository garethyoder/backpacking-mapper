"use strict";
const { test, expect } = require("@playwright/test");
const { open } = require("./helpers.js");

test("the list starts with the most popular trail, and says how popular each one is", async ({ page }, info) => {
  const errors = await open(page, { id: null }), rows = page.locator("#list li"), names = () => page.locator("#list .open b span").allTextContents();
  const wanted = await page.evaluate(() => { const { views } = POPULARITY; return [...TRAIL_DATA.trails].sort((a, b) => (views[b.id] ?? -1) - (views[a.id] ?? -1)).map((t) => t.name); });
  if (await page.locator("#tabs").isVisible()) await page.locator("#tabs [data-tab=trails]").click(); // on a phone the list starts closed
  expect(await names()).toEqual(wanted);
  expect(wanted[0]).toBe("Appalachian Trail");
  await expect(rows.first().locator(".rank")).toHaveText(/^Popularity: 1 of \d+$/);
  await expect(rows.last().locator(".rank")).toHaveText("Popularity: not known");
  await expect(page.locator("#sorted-first")).toBeVisible();
  await page.screenshot({ path: info.outputPath("list.png") });
  // Fewer trails keep their order and their number.
  await page.check("#hide-limited");
  const kept = await names();
  expect(kept.length).toBeLessThan(wanted.length);
  expect(kept).toEqual(wanted.filter((name) => kept.includes(name)));
  // A question has an order of its own.
  await page.fill("#search", "longest");
  await expect(page.locator("#sorted-first")).toBeHidden();
  await page.fill("#search", "");
  await expect(page.locator("#sorted-first")).toBeVisible();
  expect(errors).toEqual([]);
});
