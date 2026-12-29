"use strict";
const fs = require("node:fs"), { test, expect } = require("@playwright/test");
const { open, stand, tile, startWalk } = require("./helpers.js");
const goals = (page, ...miles) => page.evaluate((all) => { for (const mile of all) { app.plan.menu(measure.spotAt(app.page.routeOf(app.state.selected), mile)); document.querySelector(".menu .main").click(); } }, miles);
const tab = (page, name) => page.click(`#tabs [data-tab="${name}"]`);

test("goals for two days: set, counted down, reached, and kept", async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { for (const mile of [16, 9]) app.plan.menu(measure.spotAt(app.page.routeOf("old-loggers"), mile)) ?? document.querySelector(".menu .main").click(); });
  await page.click('#tabs [data-tab="plan"]');
  await expect(page.locator(".day h3")).toHaveText(["Day 1: mile 9", "Day 2: mile 16"]);
  await expect(page.locator(".day").nth(1)).toContainText("7 miles,");
  await startWalk(page, 7);
  await expect(tile(page, "Goal")).toHaveText("2.0 mi");
  await stand(page, 9);
  await expect(tile(page, "Goal")).toHaveText("Here");
  await page.locator(".grip").click();
  await page.getByText("Done, on to the next day").click();
  await expect(tile(page, "Goal")).toHaveText("7.0 mi");
  // Turned around, the same places come in the other order.
  await page.evaluate(() => app.page.turn());
  await page.click('#tabs [data-tab="plan"]');
  await expect(page.locator(".day h3")).toHaveText(["Day 1: mile 10.6", "Day 2: mile 17.6"]);
  await page.reload();
  await page.waitForFunction(() => window.app?.walker?.on);
  expect(await page.evaluate(() => app.plan.today("old-loggers", 1).goal.done ?? false)).toBe(false);
  expect(errors).toEqual([]);
});

test("a camp can be made the goal from its own box, and a goal on game lands gets a warning", async ({ page }) => {
  const errors = await open(page, { id: "mid-state" });
  await page.evaluate(() => { const { land, route } = app.page.about("mid-state"), no = land.find((l) => l.camp === "no" && l.to - l.from > 0.3); app.plan.menu(measure.spotAt(route, (no.from + no.to) / 2)); document.querySelector(".menu .main").click(); });
  await page.click('#tabs [data-tab="plan"]');
  await expect(page.locator(".day .alert")).toContainText("no camping");
  await page.getByText("Remove", { exact: true }).click();
  await page.click('#tabs [data-tab="trails"]');
  await page.getByText(/^Shelters and campsites/).click();
  await page.locator("#trail-body .places .place").nth(1).click();
  await page.locator(".maplibregl-popup .goal").click();
  await page.click('#tabs [data-tab="plan"]');
  await expect(page.locator(".day")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("holding a finger on the map marks a place", async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { const at = measure.spotAt(app.page.routeOf("old-loggers"), 3); app.map.jumpTo({ center: at, zoom: 14 }); app.map.fire("touchstart", { lngLat: app.map.getCenter(), point: app.map.project(at), points: [1] }); });
  await page.getByText("Add a marker").click();
  await page.getByLabel("Name of this marker").fill('Cold <spring> & "log"');
  await page.locator(".menu .main").click();
  await page.click('#tabs [data-tab="saved"]');
  await expect(page.locator("#saved")).toContainText('Cold <spring> & "log"');
  expect(errors).toEqual([]);
});

test("a recorded hike has a gap where the phone was locked, and can be shared as GPX", async ({ page, browserName }) => {
  const errors = await open(page);
  await startWalk(page, 5);
  await page.locator(".grip").click();
  await page.getByRole("button", { name: "Record", exact: true }).click();
  for (let mile = 5; mile < 5.5; mile += 0.05) { await stand(page, mile); await page.waitForTimeout(150); }
  // The phone closes the app; it is opened again further along.
  await page.evaluate(() => app.recorder.flush());
  await stand(page, 7);
  await page.reload();
  await page.waitForFunction(() => window.app?.walker?.on && app.recorder.on);
  // The simulated iPhone goes quiet after one reading. The app has to notice that and ask again.
  if (browserName === "webkit") await page.waitForTimeout(9000);
  for (let mile = 7; mile < 7.3; mile += 0.05) { await stand(page, mile); await page.waitForTimeout(150); }
  await expect.poll(() => page.evaluate(() => hikes.runs(app.recorder.points).length)).toBe(2);
  const sum = await page.evaluate(() => app.recorder.sum());
  expect(sum.miles).toBeGreaterThan(0.5); expect(sum.miles).toBeLessThan(0.85); // and not the 1.5 miles in between
  await page.locator(".grip").click();
  await page.getByRole("button", { name: "Finish" }).click();
  await page.click('#tabs [data-tab="saved"]');
  await page.evaluate(() => { navigator.canShare = () => false; });
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByText("Share GPX").click()]);
  const text = fs.readFileSync(await file.path(), "utf8");
  expect(text.match(/<trkseg>/g)).toHaveLength(2);
  expect(text.match(/<trkpt/g).length).toBeGreaterThan(12);
  expect(errors).toEqual([]);
});

test("a trail can have two trips, and walking mode follows the one that was opened last", async ({ page }) => {
  const errors = await open(page), plan = page.locator("#plan");
  await page.getByRole("button", { name: "Plan a trip" }).click();
  await expect(plan).toContainText("Hold your finger on the map where you want to stop for the night");
  await plan.getByLabel("Name").fill("With the kids");
  await plan.getByLabel("First day").fill("2027-06-12");
  await goals(page, 5, 11);
  await tab(page, "plan");
  await expect(page.locator(".day h3")).toHaveText(["Day 1: mile 5", "Day 2: mile 11"]);
  await expect(page.locator(".day").nth(1)).toContainText("Sun, Jun 13: 6 miles");
  await page.getByRole("button", { name: "All my trips" }).click();
  await expect(plan.locator(".trips li")).toHaveText([/With the kids.*Jun 12, 2027: 3 days, 26\.6 miles/]);
  await page.getByRole("button", { name: "New trip: Old Loggers Path" }).click();
  await expect(page.locator(".day")).toHaveCount(0);
  // The second one goes the other way, and the first one stays as it was.
  await page.getByRole("button", { name: "Reverse" }).click();
  await goals(page, 9);
  await tab(page, "plan");
  await expect(plan).toContainText("walk counterclockwise");
  await expect(page.locator(".day h3")).toHaveText(["Day 1: mile 9"]);
  await startWalk(page, 7);
  await expect(tile(page, "Goal")).toHaveText("2.0 mi");
  await tab(page, "plan");
  await page.getByRole("button", { name: "All my trips" }).click();
  await page.getByRole("button", { name: /^With the kids/ }).click();
  await expect(plan).toContainText("walk clockwise");
  await expect(page.locator(".day h3")).toHaveText(["Day 1: mile 5", "Day 2: mile 11"]);
  await tab(page, "walk");
  // The same spot is at mile 19.6 of this one, and mile 5 comes after the end of the loop.
  await expect(tile(page, "Goal")).toHaveText("12.0 mi");
  await page.evaluate(() => app.walker.stop());
  await page.reload();
  await page.waitForFunction(() => window.app?.walker);
  await tab(page, "plan");
  await expect(plan.locator(".trips li")).toHaveCount(2);
  expect(errors).toEqual([]);
});

test("a trip is completed, corrected, taken back and walked again", async ({ page }) => {
  const errors = await open(page), plan = page.locator("#plan"), today = await page.evaluate(() => new Date().toLocaleDateString("en-CA"));
  await goals(page, 8, 18);
  await startWalk(page, 8);
  await page.evaluate(() => { const [trip] = trips.all(); for (const { id } of trip.goals) app.plan.setDone(trips.get(trip.id), id); });
  await expect(tile(page, "Goal")).toHaveText("–");
  await page.locator(".grip").click();
  await page.locator("#walk").getByRole("button", { name: "Mark as completed" }).click();
  // Two goals, and the rest of the loop belongs to it.
  await expect(plan.getByLabel("Miles")).toHaveValue("26.6");
  await expect(plan.getByLabel("Last day")).toHaveValue(today);
  await plan.getByLabel("Miles").fill("27.4");
  await plan.getByLabel("Last day").fill("2026-10-04");
  await page.evaluate(() => app.walker.stop());
  await tab(page, "trails");
  await expect(page.locator("#trail-walked")).toHaveText("✓ Walked Oct 4, 2026");
  await expect(page.getByRole("button", { name: "Plan a trip" })).toBeVisible();
  await page.click("#back");
  await expect(page.locator("#list li", { hasText: "Old Loggers Path" })).toContainText("✓ Walked");
  await tab(page, "plan");
  await expect(plan).toContainText("1 trip, 27.4 miles in all");
  await page.getByRole("button", { name: /^Old Loggers Path/ }).click();
  await page.getByRole("button", { name: "Walk it again" }).click();
  await expect(page.locator(".day h3")).toHaveText(["Day 1: mile 8", "Day 2: mile 18"]);
  await expect(page.locator(".day.done")).toHaveCount(0);
  await page.getByRole("button", { name: "All my trips" }).click();
  await expect(plan.locator(".trips li")).toHaveCount(2);
  await plan.locator(".trips").last().getByRole("button").click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(plan).toContainText("You have reached every goal of this trip.");
  await page.getByRole("button", { name: "Delete this trip" }).click();
  await page.getByRole("button", { name: "Really delete it?" }).click();
  await expect(plan.locator(".trips li")).toHaveCount(1);
  await expect(page.locator("#list li .walked")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a completed trip gets stars, and then comments", async ({ page }) => {
  const errors = await open(page), plan = page.locator("#plan"), stars = (n) => plan.getByRole("radio", { name: n === 1 ? "1 star" : `${n} stars` });
  await goals(page, 8, 18);
  await tab(page, "plan");
  await expect(plan).not.toContainText("Rate this trail");
  await plan.getByRole("button", { name: "Mark as completed" }).click();
  await expect(plan).toContainText("Rate this trail");
  await expect(plan.getByLabel("Comments")).toHaveCount(0);
  await stars(3).click();
  await expect(stars(3)).toBeChecked();
  await stars(3).press("ArrowRight");
  await expect(stars(4)).toBeChecked();
  await expect(stars(4)).toBeFocused();
  await plan.getByLabel("Comments").fill("Good water.\nMud <b>");
  await stars(5).click();
  await stars(4).click();
  await expect(plan.getByLabel("Comments")).toHaveValue("Good water.\nMud <b>");
  await page.waitForFunction(() => app.map.loaded());
  await page.reload();
  await page.waitForFunction(() => window.app?.walker);
  await page.evaluate(() => app.select("old-loggers"));
  await expect(page.locator("#trail-walked")).toContainText("Your rating: 4.0");
  await expect(page.locator("#trail-rating")).toHaveText(/^Popularity/); // no accounts here, so no ratings of others
  await tab(page, "plan");
  await plan.locator(".trips").last().getByRole("button", { name: /Your rating: 4\.0/ }).click();
  await expect(plan.getByLabel("Comments")).toHaveValue("Good water.\nMud <b>");
  await expect(plan).toContainText("Other hikers do not see this.");
  // Taking the trip back does not lose what was written.
  await plan.getByRole("button", { name: "Undo" }).click();
  await expect(plan).not.toContainText("Rate this trail");
  await plan.getByRole("button", { name: "Mark as completed" }).click();
  await expect(stars(4)).toBeChecked();
  await plan.getByRole("button", { name: "Remove rating" }).click();
  await plan.getByRole("button", { name: "Really remove it?" }).click();
  await expect(plan.getByLabel("Comments")).toHaveCount(0);
  await expect(plan.locator(".rating :checked")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("goals from before version 0.10.0 are a trip after the update", async ({ page }) => {
  const errors = await open(page, { id: null });
  await page.evaluate(() => {
    const at = (mile) => ({ id: String(mile), at: measure.spotAt(app.page.routeOf("old-loggers"), mile), mile, metres: 0, name: "" });
    localStorage.clear();
    store.write("trips", { "old-loggers": { start: null, goals: [{ ...at(9), done: true }, at(16)] } });
  });
  await page.waitForFunction(() => app.map.loaded());
  await page.reload();
  await page.waitForFunction(() => window.app?.walker);
  await page.evaluate(() => app.select("old-loggers"));
  await tab(page, "plan");
  await expect(page.locator(".day h3")).toHaveText(["Day 1: mile 9", "Day 2: mile 16"]);
  await expect(page.locator(".day.done")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("a heart makes a trail or a place a favorite", async ({ page }) => {
  const errors = await open(page, { id: null }), rows = page.locator("#list li .open");
  await tab(page, "trails");
  await page.getByRole("button", { name: "Favorite: Loyalsock Trail" }).click();
  await expect(page.getByLabel("Favorites only")).toBeHidden();
  await page.getByText("Filters").click();
  await page.getByLabel("Favorites only").check();
  await expect(page.locator("#filters summary")).toHaveText("Filters (1 on)");
  await expect(rows).toHaveText([/Loyalsock Trail/]);
  expect(await page.evaluate(() => [...app.state.shown])).toEqual(["loyalsock"]);
  await page.getByLabel("Favorites only").uncheck();
  await expect(rows).toHaveCount(await page.evaluate(() => TRAIL_DATA.trails.length));
  expect(await page.evaluate(() => app.state.shown.size)).toBe(await page.evaluate(() => TRAIL_DATA.trails.length));
  await rows.filter({ hasText: "Loyalsock Trail" }).click();
  await expect(page.locator("#trail-heart .heart")).toHaveAttribute("aria-pressed", "true");
  await page.getByText(/^Shelters and campsites/).click();
  const camp = page.locator("#trail-body .places .place").first(), name = await camp.locator("b").textContent();
  await camp.click();
  await page.locator(".maplibregl-popup .heart").click();
  await expect(page.locator(".maplibregl-popup .heart")).toHaveAttribute("aria-pressed", "true");
  await tab(page, "saved");
  const place = page.locator("#saved .thing", { hasText: name });
  await place.getByRole("button", { name: "Show" }).click();
  await expect(page.locator(".maplibregl-popup")).toContainText(name);
  await place.getByRole("button", { name: "Remove" }).click();
  await expect(place).toHaveCount(0);
  await expect(page.locator(".maplibregl-popup .heart")).toHaveAttribute("aria-pressed", "false");
  expect(errors).toEqual([]);
});
