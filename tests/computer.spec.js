"use strict";
const { test, expect } = require("@playwright/test"), { execFileSync } = require("node:child_process"), path = require("node:path"), url = require("node:url");
const { open } = require("./helpers.js");

// Where on the screen a mile of the chosen trail is, once the map stands still.
async function spotOf(page, mile) {
  await page.waitForFunction(() => app.map.loaded() && !app.map.isMoving());
  return page.evaluate((m) => { const { x, y } = app.map.project(measure.spotAt(app.page.routeOf(app.state.selected), m)), { left, top } = app.map.getContainer().getBoundingClientRect(); return [x + left, y + top]; }, mile);
}
const tab = (page, name) => page.locator("#views").getByRole("button", { name }).click();

test("on a computer nothing of the phone's pages shows, and the trail page works", async ({ page }) => {
  const errors = await open(page, { id: null });
  await expect(page.locator("#tabs")).toBeHidden();
  await expect(page.locator("#toggle-panel")).toBeVisible();
  await expect(page.locator("#install")).toBeHidden();
  await page.getByRole("button", { name: /^Old Loggers Path/ }).click();
  await expect(page.locator("#trail-name")).toHaveText("Old Loggers Path");
  await expect(page.locator("main #profile")).toBeVisible();
  await expect(page.locator(".save")).toHaveCount(0);
  await page.click("#turn");
  await expect(page.locator("#way")).toContainText("Direction");
  await page.click("#back");
  await expect(page.locator("#list")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the button for the list is in the corner of the panel, then in the corner of the map", async ({ page }) => {
  const errors = await open(page, { id: null }), button = page.locator("#toggle-panel"), box = (at) => page.locator(at).boundingBox();
  const inPanel = async () => { const [b, p] = [await button.boundingBox(), await box("#panel")]; expect(p.x + p.width - b.x - b.width).toBeLessThan(20); expect(b.y).toBeLessThan(20); };
  await inPanel();
  await button.click();
  await expect(page.locator("#panel")).toBeHidden();
  await expect(page.locator("body")).not.toHaveClass(/sliding/);
  const [b, l] = [await button.boundingBox(), await box("#layers")];
  expect(Math.max(b.x, b.y)).toBeLessThan(20);
  expect(l.x).toBeGreaterThan(b.x + b.width);
  await button.click();
  await page.getByRole("button", { name: /^Old Loggers Path/ }).click();
  await inPanel();
  expect(errors).toEqual([]);
});

test("the buttons on the map have the same space around their words", async ({ page }) => {
  const errors = await open(page, { id: null });
  await page.click("#toggle-panel");
  for (const id of [null, "loyalsock"]) {
    if (id) await page.evaluate((id) => app.select(id), id);
    await expect(page.locator("#toggle-panel")).toHaveText(id ? "» Trail details" : "» Trail list");
    await page.waitForTimeout(300); // the button grows to its new words
    const seen = await page.evaluate(() => ["toggle-panel", "mode", "settings-open"].map((id) => {
      const button = document.getElementById(id), words = document.createRange(), b = button.getBoundingClientRect();
      words.selectNodeContents(button);
      const w = words.getBoundingClientRect();
      return { left: w.left - b.left, right: b.right - w.right, top: b.top, height: b.height, from: b.left, to: b.right };
    }));
    for (const { left, right, top, height } of seen) {
      expect(Math.abs(left - 14)).toBeLessThan(1.1);
      expect(Math.abs(right - 14)).toBeLessThan(1.1);
      expect([top, height]).toEqual([10, 40]);
    }
    expect(Math.abs(seen[1].from - seen[0].to - 10)).toBeLessThan(1.1);
  }
  expect(errors).toEqual([]);
});

test("the list slides out to the side and back in, and the map stays still", async ({ page }) => {
  const errors = await open(page, { id: null });
  // Goes through the animation step by step, because a busy computer can miss all of it. Then lets it run to its end.
  const slide = () => page.evaluate(async () => {
    const spot = () => app.map.project([-77.5, 41]).x + app.map.getContainer().getBoundingClientRect().left, before = spot(), panel = document.getElementById("panel");
    document.getElementById("toggle-panel").click();
    const [run] = panel.getAnimations(), { duration } = run.effect.getTiming(), seen = [];
    for (let part = 0; part <= 1; part += 0.1) { run.currentTime = part * duration; seen.push(panel.getBoundingClientRect().left); }
    run.currentTime = 0;
    while (document.body.classList.contains("sliding")) await new Promise(requestAnimationFrame);
    return { seen, duration, moved: Math.abs(spot() - before) };
  });
  for (const way of [-1, 1]) {
    const { seen, duration, moved } = await slide();
    expect(duration).toBeLessThanOrEqual(300);
    expect(seen.filter((left) => left < -20 && left > -330).length).toBeGreaterThan(3);
    expect(seen.every((left, i) => !i || (left - seen[i - 1]) * way >= 0)).toBe(true);
    expect(moved).toBeLessThan(2);
  }
  expect(errors).toEqual([]);
});

test("the chart can be closed, and comes back from the trail's page or with another trail", async ({ page }) => {
  const errors = await open(page), chart = page.locator("main > #profile"), show = page.getByRole("button", { name: "Show elevation chart" });
  const high = () => page.evaluate(() => app.map.getContainer().offsetHeight), before = await high();
  await expect(show).toBeHidden();
  await page.getByRole("button", { name: "Close the elevation chart" }).click();
  await expect(chart).toBeHidden();
  expect(await high()).toBeGreaterThan(before + 100);
  await show.click();
  await expect(chart).toBeVisible();
  await expect(page.locator("#chart svg")).toBeVisible();
  await page.click("#chart-close");
  await page.evaluate(() => app.select("loyalsock"));
  await expect(chart).toBeVisible();
  expect(errors).toEqual([]);
});

test("the terms and the privacy policy open from under the list", async ({ page }) => {
  const errors = await open(page, { id: null });
  const [policy, version] = [await page.locator("#browse footer").getByRole("button", { name: "Privacy policy" }).boundingBox(), page.locator("#browse footer .version")];
  await expect(version).toHaveText(/^Version \d+\.\d+\.\d+$/);
  expect((await version.boundingBox()).x).toBeGreaterThan(policy.x + policy.width);
  expect(Math.abs((await version.boundingBox()).y - policy.y)).toBeLessThan(policy.height);
  for (const [name, id] of [["Terms and conditions", "terms"], ["Privacy policy", "privacy"]]) {
    await page.locator("#browse footer").getByRole("button", { name }).click();
    await expect(page.locator(`#${id}`)).toBeVisible();
    await page.locator(`#${id} .shut`).click();
    await expect(page.locator(`#${id}`)).toBeHidden();
  }
  expect(errors).toEqual([]);
});

test("the settings are in one menu, which sends the map to a phone", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator("#settings")).toBeHidden();
  await page.getByRole("button", { name: "Settings" }).click();
  for (const name of ["Dark mode", "Satellite", "Topo map", "Parking"]) await expect(page.locator("#settings").getByLabel(name, { exact: true })).toBeVisible();
  await page.locator("#settings").getByLabel("Dark mode").check();
  expect(await page.evaluate(() => document.documentElement.dataset.look)).toBe("dark");
  await page.locator("#settings").getByLabel("Topo map").check();
  expect(await page.evaluate(() => app.map.getLayoutProperty("topo", "visibility"))).toBe("visible");
  await expect(page.locator("#share-map")).toBeHidden();
  await page.getByRole("button", { name: "Send to phone" }).click();
  await expect(page.locator("#qr")).toBeVisible();
  await expect(page.locator("#send-link")).toHaveAttribute("href", /^https:\/\/[a-z0-9.-]+\/([\w-]+\/)?$/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#send")).toBeHidden();
  await expect(page.locator("#settings")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#settings")).toBeHidden();
  expect(errors).toEqual([]);
});

test("side trails wear their blazes, and the settings can hide them", async ({ page }) => {
  const errors = await open(page, { id: "loyalsock" });
  await page.locator("summary", { hasText: "Side trails and connectors" }).click();
  await page.locator("#trail-body li button", { hasText: /^Canyon Vista Trail/ }).click();
  await expect(page.locator(".maplibregl-popup.point")).toContainText("Blue blazes");
  const seen = () => page.evaluate(() => app.map.getLayoutProperty("sides", "visibility"));
  expect(await seen()).toBe("visible");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.locator("#sides").uncheck();
  expect(await seen()).toBe("none");
  expect(errors).toEqual([]);
});

test("the flyover still starts and ends", async ({ page }) => {
  test.setTimeout(90000); // two flights, drawn without a graphics chip
  page.setDefaultTimeout(30000);
  const errors = await open(page);
  await page.click("#fly");
  await expect(page.locator("#flight")).toBeVisible();
  await expect.poll(() => page.locator("#flight-text").textContent(), { timeout: 20000 }).toMatch(/Mile/);
  await expect(page.locator("#height-out")).toHaveText("2.5×");
  await expect(page.locator("main > #profile #chart svg")).toBeVisible();
  await expect(page.locator("#settings-open")).toBeVisible();
  await page.evaluate(() => app.flight.seek(7));
  await expect(page.locator("#callouts")).toContainText("Sprout Point Vista");
  // A height that someone picks for the flight is kept for the next one, and 3D view keeps its own.
  await page.locator("#height").fill("3");
  await page.click("#flight-end");
  await expect(page.locator("#height-out")).toHaveText("2.5×");
  await page.click("#fly");
  await expect(page.locator("#height-out")).toHaveText("3×");
  await page.click("#flight-end");
  await expect(page.locator("#flight")).toBeHidden();
  expect(errors).toEqual([]);
});

test("a trip is planned on a computer, with a right-click and from the list of camps", async ({ page }) => {
  const errors = await open(page, { id: null }), days = page.locator("#plan .day h3"), box = page.locator(".maplibregl-popup.point");
  await tab(page, "My trips");
  await expect(page.locator("#browse")).toBeHidden();
  await page.getByRole("button", { name: "Choose a trail" }).click();
  await page.locator("#list").getByRole("button", { name: /^Old Loggers Path/ }).click();
  await page.getByRole("button", { name: "Plan a trip" }).click();
  await expect(page.locator("#plan")).toContainText("Right-click the map where you want to stop for the night, or click a camp");
  await page.mouse.click(...await spotOf(page, 16), { button: "right" });
  await box.getByRole("button", { name: "Set as goal" }).click();
  await expect(page.locator("#toast")).toContainText("Goal set for day 1: 16 miles, to mile 16.");
  await expect(days).toHaveText(["Day 1: mile 16"]);
  // Dragging with the right button turns the map, and is no click.
  const [x, y] = await spotOf(page, 5);
  await page.mouse.move(x, y); await page.mouse.down({ button: "right" }); await page.mouse.move(x + 60, y, { steps: 5 }); await page.mouse.up({ button: "right" });
  await expect(box).toHaveCount(0);
  expect(await page.evaluate(() => Math.abs(app.map.getBearing()))).toBeGreaterThan(5);
  await page.evaluate(() => app.map.jumpTo({ bearing: 0 }));
  // The trail's page is behind the other tab, just as it was left.
  await tab(page, "Trails");
  await page.locator("summary", { hasText: "Shelters and campsites" }).click();
  const camp = page.locator("#trail-body .places .goal").first();
  await camp.click();
  await expect(camp).toHaveText("Remove goal");
  await tab(page, "My trips");
  await expect(days).toHaveText([/^Day 1: Campsite, mile 1\.6$/, "Day 2: mile 16"]);
  expect(errors).toEqual([]);
});

test("a goal on the map opens its trip and can be removed there, and a second click on a tab leads to its first page", async ({ page }) => {
  const errors = await open(page, { id: null }), days = page.locator("#plan .day h3"), box = page.locator(".maplibregl-popup.point");
  await page.locator("#list").getByRole("button", { name: /^Old Loggers Path/ }).click();
  await spotOf(page, 16); // a goal that is set while the map still moves there would stop it
  await page.evaluate(() => { for (const mile of [9, 16]) { app.plan.menu(measure.spotAt(app.page.routeOf("old-loggers"), mile)); document.querySelector(".menu .main").click(); } });
  const [x, y] = await spotOf(page, 16);
  await page.mouse.click(x, y - 24);
  await expect(box).toContainText("Day 2: mile 16");
  await box.getByRole("button", { name: "Open this trip" }).click();
  await expect(days).toHaveText(["Day 1: mile 9", "Day 2: mile 16"]);
  await page.mouse.click(x, y - 24);
  await box.getByRole("button", { name: "Remove goal" }).click();
  await expect(days).toHaveText(["Day 1: mile 9"]);
  await tab(page, "My trips");
  await expect(page.locator("#plan h2")).toHaveText("My trips");
  await expect(page.locator("#plan .trips li")).toHaveText([/Old Loggers Path.*2 days, 26\.6 miles/]);
  await tab(page, "Trails");
  await expect(page.locator("#trail-name")).toBeVisible();
  await tab(page, "Trails");
  await expect(page.locator("#list")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the button for the list says what it opens, and a trail on the map leads back to the trails", async ({ page }) => {
  const errors = await open(page, { id: null });
  await tab(page, "My trips");
  await page.click("#toggle-panel");
  await expect(page.locator("#toggle-panel")).toHaveText("» My trips");
  await page.click("#toggle-panel");
  await expect(page.locator("#plan")).toBeVisible();
  await page.evaluate(() => app.select("loyalsock"));
  await expect(page.locator("#trail-name")).toHaveText("Loyalsock Trail");
  await expect(page.locator("#views [aria-current]")).toHaveText("Trails");
  expect(errors).toEqual([]);
});

test("favorites work with the keyboard, and show in a second window", async ({ page, context }) => {
  const errors = await open(page, { id: null }), heart = (on) => on.getByRole("button", { name: "Favorite: Mid State Trail" });
  await heart(page).focus();
  await page.keyboard.press("Enter");
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  await expect(heart(page)).toBeFocused();
  const other = await context.newPage(), wrong = await open(other, { id: null });
  await expect(heart(other)).toHaveAttribute("aria-pressed", "true");
  await heart(other).click();
  await expect(heart(page)).toHaveAttribute("aria-pressed", "false");
  await page.getByText("Filters").click();
  await page.getByLabel("Favorites only").check();
  await expect(page.locator("#list")).toHaveText("You have no favorites yet. The heart beside a trail makes it one.");
  expect([errors, wrong]).toEqual([[], []]);
});

test("what someone types in a trip stays, and the page does not jump while they do", async ({ page }) => {
  const errors = await open(page), plan = page.locator("#plan");
  await page.getByRole("button", { name: "Plan a trip" }).click();
  await plan.getByLabel("Name").pressSequentially("With Sam ");
  await expect(plan.getByLabel("Name")).toBeFocused();
  await expect(plan.getByLabel("Name")).toHaveValue("With Sam ");
  await plan.getByLabel("Note").fill("Car at Masten.\nBring <rope>");
  await plan.getByLabel("First day").fill("2027-05-01");
  await page.reload();
  await page.waitForFunction(() => window.app?.walker);
  await tab(page, "My trips");
  await plan.getByRole("button", { name: /^With Sam/ }).click();
  await expect(plan.getByLabel("Note")).toHaveValue("Car at Masten.\nBring <rope>");
  await expect(plan.getByLabel("First day")).toHaveValue("2027-05-01");
  expect(errors).toEqual([]);
});

test("when the browser cannot save, it says so and goes on", async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); }; });
  await page.evaluate(() => { app.plan.menu(measure.spotAt(app.page.routeOf("old-loggers"), 9)); document.querySelector(".menu .main").click(); });
  await expect(page.locator("#toast")).toContainText("This was not saved.");
  await page.locator("#trail-heart .heart").click();
  await expect(page.locator("#trail-heart .heart")).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Plan a trip" }).click();
  await expect(page.locator("#trail-name")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the single file opens by itself", async ({ page }, info) => {
  const file = info.outputPath("map.html");
  execFileSync("python", ["scripts/bundle.py", file], { cwd: path.join(__dirname, "..") });
  const errors = await open(page, { path: url.pathToFileURL(file).href });
  await expect(page.locator("#trail-name")).toHaveText("Old Loggers Path");
  await page.getByRole("button", { name: "Plan a trip" }).click();
  await expect(page.locator("#plan h2")).toHaveText("Old Loggers Path");
  expect(errors).toEqual([]);
});

test("a new version waits for a yes", async ({ page, request }) => {
  await request.get("__version/one");
  await open(page);
  await page.waitForFunction(() => navigator.serviceWorker.ready.then(() => navigator.serviceWorker.controller !== null));
  await request.get("__version/two");
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
  await expect(page.locator("#toast")).toContainText("new version");
  expect(await page.evaluate(() => caches.keys())).toContain("backpacking-mapper-one");
  await Promise.all([page.waitForEvent("load"), page.locator("#toast").getByText("Update").click()]);
  await expect.poll(() => page.evaluate(() => caches.keys())).toEqual(["backpacking-mapper-two"]);
  await request.get("__version/");
});

test("the other states have outlines, in light and dark, and Pennsylvania keeps its own", async ({ page }) => {
  const errors = await open(page, { id: null });
  const seen = (lng, lat, zoom) => page.evaluate(async ([center, z]) => {
    app.map.jumpTo({ center, zoom: z });
    await new Promise((ok) => app.map.once("idle", ok));
    return app.map.queryRenderedFeatures({ layers: ["states"] }).length;
  }, [[lng, lat], zoom]);
  expect(await seen(-74.3, 41.2, 9)).toBeGreaterThan(0); // New York and New Jersey
  expect(await seen(-109.05, 37, 7)).toBeGreaterThan(0); // Four Corners
  expect(await seen(-155.6, 19.6, 7)).toBeGreaterThan(0); // Hawaii
  expect(await seen(-77.7, 41, 9)).toBe(0); // the middle of Pennsylvania
  const color = () => page.evaluate(() => ["state", "states"].map((id) => app.map.getPaintProperty(id, "line-color")));
  const [light, same] = await color();
  expect(same).toBe(light);
  await page.getByRole("button", { name: "Settings" }).click();
  await page.locator("#settings").getByLabel("Dark mode").check();
  const [dark, too] = await color();
  expect(too).toBe(dark);
  expect(dark).not.toBe(light);
  expect(errors).toEqual([]);
});
