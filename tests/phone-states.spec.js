"use strict";
const { test, expect } = require("@playwright/test");
const { open } = require("./helpers.js");

test("a state can be chosen, and the page of a trail there says what is known and what is not", async ({ page }, info) => {
  const errors = await open(page, { id: null }), rows = page.locator("#list li .open"), shown = () => page.evaluate(() => app.state.shown.size);
  await page.evaluate(() => app.setPanel(true));
  await expect(rows).toHaveCount(await page.evaluate(() => TRAIL_DATA.trails.length));
  const labels = await page.locator("#state option").allTextContents();
  expect(labels).toEqual(["All states", "Pennsylvania", "New York", "New Jersey", "Delaware", "Maryland", "West Virginia", "Ohio"]);
  await page.getByText("Filters").click();
  await page.locator("#state").selectOption("MD");
  await expect(page.locator("#filters summary")).toHaveText("Filters (1 on)");
  const names = await page.locator("#list .open b span").allTextContents();
  expect(names).toContain("Catoctin Trail");
  expect(names).not.toContain("Loyalsock Trail");
  await expect.poll(shown).toBe(names.length);
  // The map goes to the state.
  const spots = () => page.evaluate(() => [app.map.isMoving(), ...["big-savage", "mason-dixon-south"].map((id) => { const { x, y } = app.map.project(app.byId.get(id).lines[0][0]); return x > 0 && x < innerWidth && y > 0 && y < innerHeight / 2 + (matchMedia("(max-width: 900px)").matches ? 0 : innerHeight / 2); })]);
  await expect.poll(spots).toEqual([false, true, true]);
  expect(await page.evaluate(() => app.map.getZoom())).toBeGreaterThan(5.5);
  await page.screenshot({ path: info.outputPath("states.png") });
  await rows.filter({ hasText: "Catoctin Trail" }).click();
  const body = page.locator("#trail-body");
  await expect(page.locator("#trail-name")).toHaveText("Catoctin Trail");
  await expect(body).toContainText("Nobody has checked the camping rules of this trail");
  await expect(body).toContainText("no list of polluted streams");
  await expect(body).not.toContainText("PennDOT");
  await expect(body).toContainText(/Side trails and connectors \(\d+\)/);
  await page.screenshot({ path: info.outputPath("catoctin.png") });
  // A path off a side trail says so, and can be shown.
  const via = await page.evaluate(() => SIDE_DATA.sides.find((s) => s.via && s.name && s.meets[0][0] === "catoctin")?.name);
  expect(via).toBeTruthy();
  await page.evaluate(() => { for (const d of document.querySelectorAll("#trail-body details")) d.open = true; });
  await body.locator(".place", { hasText: via }).filter({ hasText: "Off the " }).first().click();
  // On a phone the map goes there. On a computer a box says what it is.
  if (!(await page.locator("#tabs").isVisible())) await expect(page.locator(".maplibregl-popup.point")).toContainText("Branches off the ");
  await page.screenshot({ path: info.outputPath("branch.png") });
  expect(errors).toEqual([]);
});
