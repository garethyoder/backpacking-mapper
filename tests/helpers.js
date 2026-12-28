"use strict";
const zlib = require("node:zlib"), { expect } = require("@playwright/test");
// A plain tile, so that the tests do not ask the public map servers for anything.
function png(r, g, b) {
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(zlib.crc32(body) >>> 0, body.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(256); head.writeUInt32BE(256, 4); head[8] = 8; head[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: 256 }, () => [r, g, b]).flat())]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(Buffer.concat(Array(256).fill(row)))), chunk("IEND", Buffer.alloc(0))]);
}
const GROUND = png(129, 200, 0), PAPER = png(214, 226, 200);

async function open(page, { id = "old-loggers", path = "./" } = {}) {
  const errors = [];
  // WebKit also reports a request as an error that ended because the page was left. The app has dealt with it by then.
  page.on("pageerror", (e) => { if (!/^Fetch API cannot load \S+ due to access control checks/.test(e.stack)) errors.push(e.stack); });
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|access control|due to|ERR_/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(([ground, paper]) => {
    const real = window.fetch, bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
    window.noService = localStorage.getItem("no-service") === "1";
    window.fetch = async (to, set) => {
      const url = String(to?.url ?? to);
      if (!/nationalmap\.gov|amazonaws\.com/.test(url) || /cognito/.test(url)) return real(to, set);
      await new Promise((done) => setTimeout(done, 5));
      set?.signal?.throwIfAborted();
      if (window.noService) throw new TypeError("Failed to fetch");
      return new Response(bytes(/amazonaws/.test(url) ? ground : paper));
    };
  }, [GROUND, PAPER].map((b) => b.toString("base64")));
  // The simulated iPhone has no compass permission to ask for, and a real one does.
  await page.addInitScript(() => { if (/iPhone/.test(navigator.userAgent) && window.DeviceOrientationEvent) { window.asked = 0; DeviceOrientationEvent.requestPermission = async () => { window.asked++; return "granted"; }; } });
  await page.goto(path);
  await page.waitForFunction(() => window.app?.walker);
  if (id) await page.evaluate((trail) => app.select(trail), id);
  return errors;
}
// Where someone is, some metres to the side of a mile.
const service = (page, on) => page.evaluate((yes) => { window.noService = !yes; localStorage.setItem("no-service", yes ? "0" : "1"); }, on);
const spot = (page, mile, aside = 0) => page.evaluate(([m, off]) => { const [lon, lat] = measure.spotAt(app.page.routeOf(app.walker.id ?? app.state.selected), m); return { longitude: lon + off / 84000, latitude: lat }; }, [mile, aside]);
async function stand(page, mile, aside = 0, accuracy = 8) { await page.context().setGeolocation({ ...(await spot(page, mile, aside)), accuracy }); }
// Turn the phone, in the way its own kind reports it.
const face = (page, magnetic, times = 40) => page.evaluate(async ([deg, n]) => {
  const apple = /iPhone/.test(navigator.userAgent);
  for (let i = 0; i < n; i++) {
    const e = new Event(apple || !("ondeviceorientationabsolute" in window) ? "deviceorientation" : "deviceorientationabsolute");
    Object.assign(e, apple ? { webkitCompassHeading: deg, webkitCompassAccuracy: 8, alpha: 12, beta: 30, gamma: 0 } : {});
    if (!apple) for (const [k, v] of Object.entries({ absolute: true, alpha: (360 - deg) % 360, beta: 40, gamma: 0 })) Object.defineProperty(e, k, { value: v });
    dispatchEvent(e);
    await new Promise((done) => setTimeout(done, 10));
  }
}, [magnetic, times]);
const tile = (page, name) => page.locator(".tile", { hasText: name }).locator("b");
async function startWalk(page, mile) {
  await stand(page, mile);
  await page.click('#tabs [data-tab="walk"]');
  await page.getByText(/^Start: /).click();
  await expect(page.locator(".tile")).toHaveCount(3);
}
module.exports = { open, service, spot, stand, face, tile, startWalk };
