"use strict";
const { test, expect } = require("@playwright/test"), { execFileSync } = require("node:child_process"), path = require("node:path"), url = require("node:url");
const { open } = require("./helpers.js");

test("on a computer nothing of the phone's pages shows, and the trail page works", async ({ page }) => {
  const errors = await open(page, { id: null });
  await expect(page.locator("#tabs")).toBeHidden();
  await expect(page.locator("#toggle-panel")).toBeVisible();
  await expect(page.locator("#install")).toBeHidden();
  await page.getByRole("button", { name: /Old Loggers Path/ }).click();
  await expect(page.locator("#trail-name")).toHaveText("Old Loggers Path");
  await expect(page.locator("main #profile")).toBeVisible();
  await expect(page.locator(".save, .goal")).toHaveCount(0);
  await page.click("#turn");
  await expect(page.locator("#way")).toContainText("Direction");
  await page.click("#back");
  await expect(page.locator("#list")).toBeVisible();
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
  await page.getByRole("button", { name: "Send to phone" }).click();
  await expect(page.locator("#qr")).toBeVisible();
  await expect(page.locator("#send-link")).toHaveAttribute("href", "https://garethyoder.github.io/backpacking-mapper/");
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
  await page.locator("#trail-body li button", { hasText: "Canyon Vista Trail" }).click();
  await expect(page.locator(".maplibregl-popup.point")).toContainText("Blue blazes");
  const seen = () => page.evaluate(() => app.map.getLayoutProperty("sides", "visibility"));
  expect(await seen()).toBe("visible");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.locator("#sides").uncheck();
  expect(await seen()).toBe("none");
  expect(errors).toEqual([]);
});

test("the flyover still starts and ends", async ({ page }) => {
  const errors = await open(page);
  await page.click("#fly");
  await expect(page.locator("#flight")).toBeVisible();
  await expect.poll(() => page.locator("#flight-text").textContent(), { timeout: 20000 }).toMatch(/Mile/);
  await page.click("#flight-end");
  await expect(page.locator("#flight")).toBeHidden();
  expect(errors).toEqual([]);
});

test("the single file opens by itself", async ({ page }, info) => {
  const file = info.outputPath("map.html");
  execFileSync("python", ["scripts/bundle.py", file], { cwd: path.join(__dirname, "..") });
  const errors = await open(page, { path: url.pathToFileURL(file).href });
  await expect(page.locator("#trail-name")).toHaveText("Old Loggers Path");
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
