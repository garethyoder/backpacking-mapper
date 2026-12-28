"use strict";
const { test, expect } = require("@playwright/test");
const { open, service, startWalk, tile } = require("./helpers.js");

test("a saved trail works with no service, and deleting it frees the space", async ({ page, context }) => {
  const errors = await open(page);
  await page.waitForFunction(() => navigator.serviceWorker.ready.then(() => navigator.serviceWorker.controller !== null));
  await page.locator("#save-map").click();
  await expect(page.locator(".save .pack")).toContainText("Saved,", { timeout: 30000 });
  const saved = await page.evaluate(async () => (await store.keys("tiles")).length);
  expect(saved).toBe(await page.evaluate(() => offline.tilesOf(offline.packs()[0]).length));

  await service(page, false);
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => window.app?.walker);
  await page.evaluate(() => app.select("old-loggers"));
  await expect(page.locator("#trail-name")).toHaveText("Old Loggers Path");
  await startWalk(page, 5);
  await expect(tile(page, "Water")).toHaveText(/mi|ft/);
  await page.waitForTimeout(1500);
  // The map is drawn from saved tiles, and does not complain about finer ones that nobody can save.
  await expect.poll(() => page.evaluate(() => app.map.queryRenderedFeatures({ layers: ["line"] }).length), { timeout: 15000 }).toBeGreaterThan(0);
  await expect(page.locator("#status")).toBeHidden();
  expect(await page.evaluate(() => document.getElementById("topo").checked)).toBe(true);
  await page.evaluate(() => app.map.jumpTo({ center: [-79.5, 40.2], zoom: 14 }));
  await expect(page.locator("#status")).toContainText("not saved");

  await page.click('#tabs [data-tab="saved"]');
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Delete this map?" }).click();
  expect(errors).toEqual([]);
  await expect.poll(() => page.evaluate(async () => [offline.packs().length, (await store.keys("tiles")).length])).toEqual([0, 0]);
  expect(errors).toEqual([]);
});

test("a map can be paused, goes on where it stopped, and shares tiles with another", async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { offline.save("old-loggers", [5, 12], ["topo", "terrain"]); });
  await page.waitForFunction(async () => (await store.keys("tiles")).length > 30);
  await page.evaluate(() => offline.pause(offline.packs()[0].id));
  await expect.poll(() => page.evaluate(() => offline.packs()[0].state)).toBe("paused");
  const half = await page.evaluate(async () => (await store.keys("tiles")).length);
  await page.waitForTimeout(400);
  expect(await page.evaluate(async () => (await store.keys("tiles")).length)).toBe(half);
  await page.evaluate(() => offline.run(offline.packs()[0].id));
  await page.evaluate(() => offline.save("old-loggers", [10, 14], ["topo", "terrain"]));
  expect(await page.evaluate(() => offline.packs().map((p) => p.state))).toEqual(["saved", "saved"]);
  await page.evaluate(() => offline.forget(offline.packs()[0].id));
  const [left, need] = await page.evaluate(async () => { const have = new Set(await store.keys("tiles")); return [have.size, offline.tilesOf(offline.packs()[0]).filter((k) => have.has(k)).length]; });
  expect(left).toBe(need); expect(left).toBeGreaterThan(50);
  expect(errors).toEqual([]);
});

test("when the connection fails, saving stops, says so and goes on later", async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { const real = setTimeout; window.setTimeout = (f, ms, ...a) => real(f, Math.min(ms, 30), ...a); });
  await service(page, false);
  await page.evaluate(() => offline.save("old-loggers", [5, 7], ["topo", "terrain"]));
  expect(await page.evaluate(() => offline.packs()[0].state)).toBe("broken");
  await service(page, true);
  await page.evaluate(() => dispatchEvent(new Event("online")));
  await expect.poll(() => page.evaluate(() => offline.packs()[0].state), { timeout: 20000 }).toBe("saved");
  expect(errors).toEqual([]);
});
