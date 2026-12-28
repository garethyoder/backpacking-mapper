"use strict";
// A flight along a trail in 3D, as if a drone followed it. app.js owns the map and says where to fly.
window.flyover = function ({ map, calm, lift, cover, onPlay, onMove, onEnd }) {
  const { spotAt, heightAt, clamp } = window.measure;
  const $ = (id) => document.getElementById(id);
  const SPEED = 0.16; // miles a second, for up to LONG miles
  const LONG = 27; // miles: anything longer is flown faster, and from higher up so that it still looks calm
  const TILT = 66; // degrees up from looking straight down
  const AHEAD = 0.12; // miles: the camera looks a little ahead of the place it follows
  const STEP = 0.02; // miles between the spots that the camera's path is worked out from
  const FOLLOW = 0.08, FACE = 0.7, RISE = 0.3; // miles over which its place, its direction and its height are evened out
  const EASE = 1.5; // how quickly the camera rises, per second
  const EARTH = 40075016.7, FEET = 0.3048;

  let route = null, path = null, faster = 1, higher = 1, mile = 0, playing = false, frame = 0;
  let approach = null; // the way from where the camera was to where it joins the trail
  let tilt = TILT, wanted = TILT, rising = 0; // the tilt is less where a hill would be in the way
  let left = ""; // where the flight itself last left the camera
  let raised = 1; // how much higher than in reality the hills were drawn a moment ago
  let crossing = false; // on the way over a gap in the trail
  let sought = false; // moved to another place while paused, so the tilt still has to fit that place

  // An average that counts what is close by the most, so that the camera does not copy every bend and bump.
  function even(values, width, step) {
    const reach = Math.ceil((3 * width) / step), weights = Array.from({ length: reach + 1 }, (_, i) => Math.exp(-(((i * step) / width) ** 2) / 2));
    return values.map((_, i) => {
      let sum = 0, all = 0;
      for (let j = Math.max(0, i - reach); j <= Math.min(values.length - 1, i + reach); j++) { const w = weights[Math.abs(j - i)]; sum += w * values[j]; all += w; }
      return sum / all;
    });
  }
  const turnFrom = (a, b) => ((((b - a) % 360) + 540) % 360) - 180; // the short way around

  // A trail that leaves Pennsylvania has a part on each side of the gap, and the camera crosses from one to the next.
  function plan(from, to) {
    faster = Math.max(1, Math.sqrt((to - from) / LONG));
    higher = faster ** 0.6;
    const parts = route.legs.filter((leg) => leg.to > from && leg.from < to).map((leg) => planPart(leg, Math.max(from, leg.from), Math.min(to, leg.to)));
    path = { from, to, parts };
  }
  function planPart(leg, from, to) {
    const alone = { legs: [leg] }, last = Math.max(2, Math.ceil((to - from) / (STEP * faster))), step = (to - from) / last, miles = Array.from({ length: last + 1 }, (_, i) => from + i * step);
    const spots = miles.map((m) => spotAt(alone, m)), [lon, lat] = [0, 1].map((d) => even(spots.map((p) => p[d]), FOLLOW * higher, step));
    const squeeze = Math.cos((lat[0] * Math.PI) / 180), faces = [];
    for (let i = 0; i <= last; i++) {
      const a = Math.max(0, i - 1), b = Math.min(last, i + 1), face = (Math.atan2((lon[b] - lon[a]) * squeeze, lat[b] - lat[a]) * 180) / Math.PI;
      faces.push(i ? faces[i - 1] + turnFrom(faces[i - 1], face) : face);
    }
    return { from, to, step, last, lines: [lon, lat, even(miles.map((m) => heightAt(alone, m)), RISE * faster, step), even(faces, FACE * faster, step)] };
  }
  const partAt = (at) => path.parts.find((part) => at <= part.to) ?? path.parts[path.parts.length - 1];

  // Where the camera looks when the flight is at some mile: a little ahead, but not past the end of that part.
  function onPath(at) {
    const { from, step, last, lines } = partAt(at), k = clamp((at + AHEAD * higher - from) / step, 0, last), i = Math.min(Math.floor(k), last - 1);
    return lines.map((line) => line[i] + (line[i + 1] - line[i]) * (k - i));
  }
  const speed = () => SPEED * faster * Number($("flight-speed").value);

  // A hill between the camera and the trail would hide it, so there the camera has to look down more steeply.
  // This also looks at where the flight will be in a moment, so that the camera is up in time.
  function clearTilt() {
    let steepest = 0;
    for (const seconds of [0, 1, 2, 3, 4]) {
      const at = Math.min(partAt(mile).to, mile + seconds * speed()), [lon, lat] = spotAt(route, at), foot = heightAt(route, at) * FEET * lift();
      const back = ((onPath(at)[3] + 180) * Math.PI) / 180;
      for (let metres = 60; metres < distance(); metres *= 1.35) {
        const ground = map.queryTerrainElevation([lon + (metres * Math.sin(back)) / (111320 * Math.cos((lat * Math.PI) / 180)), lat + (metres * Math.cos(back)) / 111100]);
        steepest = Math.max(steepest, (ground - foot + 15 + metres * 0.06) / metres);
      }
    }
    return clamp(90 - (Math.atan(steepest) * 180) / Math.PI, 30, TILT);
  }

  // Where the camera belongs when the flight is at some mile. Its distance is in metres, so that a small window
  // shows less of the land and does not bring the camera down into the hills.
  const distance = () => (1000 + 450 * lift()) * higher;
  function view(at) {
    const [lon, lat, feet, bearing] = onPath(at), metres = distance(), pixels = map.getContainer().clientHeight / 2 / Math.tan((map.getVerticalFieldOfView() * Math.PI) / 360);
    return { center: [lon, lat], elevation: feet * FEET * lift(), zoom: Math.log2((EARTH * Math.cos((lat * Math.PI) / 180) * pixels) / (512 * metres)), bearing, pitch: tilt };
  }
  const camera = () => ({ center: map.getCenter().toArray(), elevation: map.getCenterElevation(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() });
  // Without its height above the sea: the map itself changes that when the hills are drawn higher or lower.
  const where = () => JSON.stringify({ ...camera(), elevation: 0 });
  function put(to) { map.jumpTo({ ...to, padding: { top: 0, right: 0, left: 0, bottom: hidden } }); left = where(); }
  let hidden = 0; // how many pixels at the bottom of the map have something in front of them. The flight stays above that.
  const moved = () => where() !== left; // by someone's hand, or to show a place
  // How far apart two places of the camera are, measured in what it sees from the higher one.
  function apart(a, b) {
    const squeeze = Math.cos((b.center[1] * Math.PI) / 180), metres = 111100 * Math.hypot((a.center[0] - b.center[0]) * squeeze, a.center[1] - b.center[1]);
    return metres / (distance() * 2 ** Math.max(0, b.zoom - a.zoom));
  }
  // Far apart, the camera goes up on the way and looks down more, or everything below would be a blur.
  function between(a, b, part, up) {
    const arch = up * 4 * part * (1 - part), mix = (p, q) => p + (q - p) * part, zoom = mix(a.zoom, b.zoom) - arch;
    // Coming down from high up, most of the way across has to be covered while the camera is still high.
    const left = (1 - part) * 2 ** Math.min(0, a.zoom - zoom);
    return { center: [0, 1].map((d) => b.center[d] + (a.center[d] - b.center[d]) * left), elevation: mix(a.elevation, b.elevation), zoom, bearing: a.bearing + turnFrom(a.bearing, b.bearing) * part, pitch: Math.max(0, mix(a.pitch, b.pitch) - 12 * arch) };
  }

  function play(on) {
    playing = on;
    sought = false;
    wanted = tilt;
    rising = 0;
    $("flight-play").textContent = on ? "Pause" : "Resume";
    onPlay(on);
    if (!on) return;
    if (approach || moved()) join(); else pace = waited = rested = 0;
  }
  // Fly from wherever the camera is now to its place on the path.
  function join(least = 1.6) {
    map.stop(); // it may still be on its way to somewhere else
    const from = camera(), to = view(mile), far = apart(from, to);
    const seconds = Math.max(least, 1.6 + 1.6 * Math.log2(1 + far), Math.abs(turnFrom(from.bearing, to.bearing)) / 45);
    approach = { from, up: Math.log2(Math.max(1, far / 2)), seconds: calm ? 0 : seconds, spent: 0 };
    left = where();
  }

  let last = 0, told = 0, looked = 0, pace = 0, waited = 0, rested = 0;
  function step(time) {
    const passed = Math.min(Math.max(0, time - last), 100) / 1000; // the first frame can carry a time from before the start
    last = time;
    frame = requestAnimationFrame(step);
    hidden += (cover() - hidden) * (calm ? 1 : Math.min(1, passed * 4));
    if (playing && moved()) play(false); // the compass can be turned without a word to anyone else
    if (playing || (sought && !moved())) {
      if (time - looked > 200) { looked = time; wanted = clearTilt(); }
      // Like a spring that does not bounce, so that the camera neither starts nor stops with a jerk.
      rising += ((wanted - tilt) * EASE * EASE - 2 * EASE * rising) * passed;
      tilt += rising * passed;
    }
    if (playing && approach) {
      approach.spent += passed;
      const part = approach.seconds ? Math.min(1, approach.spent / approach.seconds) : 1, soft = part * part * part * (part * (part * 6 - 15) + 10);
      put(between(approach.from, view(mile), soft, approach.up));
      if (part === 1) { approach = null; crossing = false; pace = waited = rested = 0; }
    } else if (playing) {
      // Do not set off over ground that has not loaded yet, but do not wait for a slow server forever either.
      if (pace || map.areTilesLoaded() || (waited += passed) > 6) pace = Math.min(1, pace + passed / 1.5);
      const part = partAt(mile), next = path.parts[path.parts.indexOf(part) + 1];
      mile = Math.min(part.to, mile + passed * speed() * pace);
      put(view(mile));
      if (mile >= part.to && (rested += passed) > (next ? 0.5 : 2)) {
        if (!next) return end();
        mile = next.from + 1e-6; // the same mile belongs to both sides of the gap
        crossing = apart(camera(), view(mile)) > 0.25; // some gaps are so small that nobody would see them
        join();
      }
    } else if (!moved() && (lift() !== raised || (sought && Math.abs(rising) > 0.1))) {
      put(view(mile));
    }
    raised = lift();
    const tell = time - told > 100;
    if (tell) told = time;
    onMove(mile, tell, crossing);
    if (tell) $("flight-place").value = mile;
  }

  function start(over, from, to) {
    route = over;
    plan(from, to);
    mile = from;
    Object.assign($("flight-place"), { min: from, max: to, value: from });
    $("flight").hidden = false;
    // Hold the camera at a height of its own. Otherwise it would hop over every rock on the way.
    map.setCenterClampedToGround(false);
    tilt = TILT;
    raised = lift();
    crossing = false;
    play(true);
    join(3.5);
    cancelAnimationFrame(frame);
    last = performance.now();
    frame = requestAnimationFrame(step);
    $("flight-play").focus({ preventScroll: true });
  }
  function end() {
    if (!frame) return;
    cancelAnimationFrame(frame);
    frame = 0;
    playing = false;
    approach = null;
    onPlay(false);
    $("flight").hidden = true;
    map.setCenterClampedToGround(true);
    hidden = 0;
    map.setPadding({ top: 0, right: 0, bottom: 0, left: 0 });
    onEnd();
  }
  function seek(to) {
    mile = clamp(to, path.from, path.to);
    pace = waited = rested = 0;
    approach = null;
    crossing = false;
    sought = !playing;
    put(view(mile));
  }

  $("flight-play").addEventListener("click", () => play(!playing));
  $("flight-place").addEventListener("input", (e) => seek(Number(e.target.value)));
  $("flight-end").addEventListener("click", end);
  // Anyone who takes hold of the map gets to look around.
  const letGo = () => { if (playing) play(false); };
  for (const event of ["mousedown", "touchstart", "wheel"]) map.on(event, letGo);
  map.on("movestart", (e) => { if (e.originalEvent) letGo(); });

  return {
    start, end, seek, pause: letGo,
    get on() { return Boolean(frame); },
    get playing() { return playing; },
    // Miles a second, as set now, and as it is at 1×.
    get rate() { return speed(); },
    get pace() { return SPEED * faster; },
    // The trail was turned around: go back the way we came.
    turn(over, from, to) { const back = over.miles - mile; route = over; plan(from, to); mile = clamp(back, from, to); crossing = false; Object.assign($("flight-place"), { min: from, max: to, value: mile }); if (playing) join(2.5); else left = ""; },
  };
};
