"use strict";
const { test, expect } = require("@playwright/test");
const { open, startWalk } = require("./helpers.js");
const closed = (page) => page.evaluate(() => document.body.classList.contains("no-panel"));
const lists = async (page) => { await page.locator("#tabs [data-tab=trails]").click(); await expect(page.locator("#list")).toBeVisible(); };
// Touches made in the page, because the simulated iPhone has no real ones to send. True if the page kept the phone from scrolling.
const drag = (page, on, moves, wait = 30) => page.evaluate(async ([sel, steps, ms]) => {
  const el = document.querySelector(sel), r = el.getBoundingClientRect(), x = r.left + 60, y = r.top + 8;
  const send = (type, [dx, dy]) => { const e = new Event(type, { bubbles: true, cancelable: true }); e.touches = type === "touchend" ? [] : [{ clientX: x + dx, clientY: y + dy }]; el.dispatchEvent(e); return e.defaultPrevented; };
  send("touchstart", [0, 0]);
  let kept = false;
  for (const step of steps) { await new Promise((ok) => setTimeout(ok, ms)); kept = send("touchmove", step) || kept; }
  await new Promise((ok) => setTimeout(ok, ms));
  send("touchend", [0, 0]);
  return kept;
}, [on, moves, wait]);

test("a swipe down closes the list of trails, and Trails opens it again", async ({ page }) => {
  const errors = await open(page, { id: null });
  await lists(page);
  for (const on of ["#browse h1", "#list li button"]) {
    expect(await drag(page, on, [[0, 10], [1, 60], [2, 140]])).toBe(true);
    await expect.poll(() => closed(page)).toBe(true);
    await lists(page);
    expect(await page.evaluate(() => Math.round(document.getElementById("panel").getBoundingClientRect().bottom - document.getElementById("tabs").getBoundingClientRect().top))).toBe(0);
  }
  // A short, slow pull springs back, and so does nothing at all: up, or sideways.
  for (const moves of [[[0, 10], [0, 30], [0, 40]], [[0, -10], [0, 150]], [[20, 2], [80, 150]]]) {
    await drag(page, "#browse h1", moves, 120);
    await page.waitForTimeout(300);
    expect(await closed(page)).toBe(false);
    expect(await page.evaluate(() => document.getElementById("panel").style.transform)).toBe("");
  }
  // Further down, the finger scrolls the list.
  await page.locator("#list").evaluate((el) => { el.scrollTop = 300; });
  expect(await drag(page, "#list li:nth-child(8)", [[0, 10], [0, 60], [0, 140]])).toBe(false);
  await page.waitForTimeout(300);
  expect(await closed(page)).toBe(false);
  expect(errors).toEqual([]);
});

test("the swipe works with a real finger too, and scrolling and tapping go on as before", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium can be sent real touches");
  const errors = await open(page, { id: null });
  await lists(page);
  const cdp = await page.context().newCDPSession(page), box = await page.locator("#list").boundingBox();
  const swipe = async (from, to) => {
    const x = box.x + 150, at = (y) => [{ x, y }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(from) });
    for (let i = 1; i <= 10; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(from + ((to - from) * i) / 10) }); await page.waitForTimeout(16); }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(500);
  };
  const top = () => page.locator("#list").evaluate((el) => el.scrollTop), low = box.y + box.height - 20;
  await swipe(low, low - 200);
  expect(await top()).toBeGreaterThan(80);
  await swipe(box.y + 20, box.y + 60); // scrolls back a little, and the list stays
  expect(await closed(page)).toBe(false);
  await page.locator("#list").evaluate((el) => { el.scrollTop = 0; });
  await swipe(box.y + 20, box.y + 200);
  expect(await closed(page)).toBe(true);
  await lists(page);
  await page.locator("#list li button").first().tap();
  await expect(page.locator("#trail")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the same swipe closes Walk, Trips and Offline", async ({ page }) => {
  const errors = await open(page);
  for (const [tab, id] of [["walk", "#walk"], ["plan", "#plan"], ["saved", "#saved"]]) {
    await page.locator(`#tabs [data-tab=${tab}]`).click();
    await expect(page.locator(`${id} h2`).first()).toBeVisible();
    // Sideways and short pulls change nothing.
    await drag(page, `${id} h2`, [[20, 2], [80, 150]]);
    await drag(page, `${id} h2`, [[0, 10], [0, 30], [0, 40]], 120);
    await page.waitForTimeout(300);
    expect(await closed(page), tab).toBe(false);
    expect(await drag(page, `${id} h2`, [[0, 10], [1, 60], [2, 140]]), tab).toBe(true);
    await expect.poll(() => closed(page), tab).toBe(true);
    await expect(page.locator("#panel")).toBeHidden();
  }
  await expect(page.locator("#tabs button")).toHaveText(["Trails", "Walk", "Trips", "Offline"]);
  // Scrolled down, the finger scrolls.
  await page.locator("#tabs [data-tab=saved]").click();
  await page.locator("#saved").evaluate((el) => { el.append(Object.assign(document.createElement("p"), { style: "height: 2000px" })); el.scrollTop = 100; });
  expect(await drag(page, "#saved h2", [[0, 10], [0, 60], [0, 140]])).toBe(false);
  expect(await closed(page)).toBe(false);
  // The page is drawn again while a finger pulls it, as when a map is being saved.
  await page.locator("#saved").evaluate((el) => { el.scrollTop = 0; });
  await page.evaluate(async () => {
    const el = document.querySelector("#saved h2"), at = (y) => { const e = new Event(y === null ? "touchend" : y ? "touchmove" : "touchstart", { bubbles: true, cancelable: true }); e.touches = y === null ? [] : [{ clientX: 100, clientY: 400 + y }]; el.dispatchEvent(e); };
    at(0); at(10); at(60);
    el.remove();
    at(140); at(null);
  });
  await expect.poll(() => closed(page)).toBe(true);
  expect(await page.evaluate(() => document.getElementById("panel").style.transform)).toBe("");
  expect(errors).toEqual([]);
});

test("during a walk the swipe leaves the three numbers in view", async ({ page }) => {
  const errors = await open(page);
  await startWalk(page, 5);
  const top = () => page.evaluate(() => Math.round(document.getElementById("panel").getBoundingClientRect().top));
  if (await closed(page)) await page.locator(".grip").click();
  await expect(page.locator(".more")).toBeVisible();
  const before = await top();
  // A long pull goes no further down than the numbers.
  await drag(page, ".glance", [[0, 10], [0, 100], [0, 700]]);
  await expect.poll(() => closed(page)).toBe(true);
  await expect(page.locator(".tile")).toHaveCount(3);
  await expect(page.locator(".tile").first()).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".more")).toBeHidden();
  expect(await top()).toBeGreaterThan(before + 50);
  // It is closed already, so another swipe changes nothing, and a tap opens it.
  await drag(page, ".glance", [[0, 10], [0, 100]]);
  await expect(page.locator(".tile").first()).toBeInViewport({ ratio: 1 });
  await page.locator(".grip").click();
  await expect(page.locator(".more")).toBeVisible();
  expect(errors).toEqual([]);
});
