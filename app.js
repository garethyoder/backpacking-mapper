"use strict";
{
  const { trails, outline } = window.TRAIL_DATA;
  const $ = (id) => document.getElementById(id);
  const PA = [[-80.6, 39.65], [-74.6, 42.35]];
  const USGS = "https://basemap.nationalmap.gov/arcgis/rest/services/";
  const COLORS = ["#c2185b", "#d84315", "#6a1b9a", "#1565c0", "#a3480b", "#00695c", "#ad1f1f", "#4527a0"];
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const state = { shown: new Set(trails.map((t) => t.id)), selected: null, is3d: false, orbiting: false };

  trails.forEach((t, i) => {
    t.color = COLORS[i % COLORS.length];
    const points = t.lines.flat();
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    t.bounds = [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]];
  });
  const byId = new Map(trails.map((t) => [t.id, t]));

  // ---------- map ----------
  const raster = (service) => ({
    type: "raster", tiles: [`${USGS}${service}/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 16,
    attribution: 'Maps: <a href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS The National Map</a>',
  });
  const dem = () => ({
    type: "raster-dem", tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
    encoding: "terrarium", tileSize: 256, maxzoom: 14,
    attribution: '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles</a>',
  });

  let map;
  try {
    map = new maplibregl.Map({
      container: "map", bounds: PA, fitBoundsOptions: { padding: innerWidth > 760 ? { top: 24, bottom: 24, left: 215, right: 70 } : 24 }, maxPitch: 80, maxZoom: 17, minZoom: 5,
      attributionControl: { compact: true },
      style: {
        version: 8,
        sources: {
          satellite: raster("USGSImageryOnly"), topo: raster("USGSTopo"), dem: dem(), shade: dem(),
          state: { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: outline } } },
          trails: {
            type: "geojson", attribution: "Routes: USGS, © OpenStreetMap contributors",
            data: {
              type: "FeatureCollection",
              features: trails.map((t) => ({
                type: "Feature", properties: { id: t.id, name: t.name, color: t.color },
                geometry: { type: "MultiLineString", coordinates: t.lines },
              })),
            },
          },
        },
        layers: [
          { id: "ground", type: "background", paint: { "background-color": "#e4e8dc" } },
          { id: "satellite", type: "raster", source: "satellite", layout: { visibility: "none" } },
          { id: "topo", type: "raster", source: "topo", layout: { visibility: "none" } },
          { id: "shade", type: "hillshade", source: "shade", paint: { "hillshade-exaggeration": 0.45, "hillshade-shadow-color": "#46584c" } },
          { id: "state", type: "line", source: "state", paint: { "line-color": "#33453b", "line-width": 2, "line-dasharray": [3, 2] } },
          { id: "casing", type: "line", source: "trails", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#fff", "line-width": 5 } },
          { id: "line", type: "line", source: "trails", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": ["get", "color"], "line-width": 3 } },
          { id: "hit", type: "line", source: "trails", paint: { "line-color": "#000", "line-opacity": 0, "line-width": 18 } },
        ],
        sky: { "sky-color": "#8fbbe0", "horizon-color": "#e8eef0", "fog-color": "#e8eef0", "fog-ground-blend": 0.7 },
      },
    });
  } catch (error) {
    $("map").textContent = "This map needs WebGL, which is turned off or missing in this browser.";
    throw error;
  }
  window.trailMap = map;
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }));
  map.addControl(new maplibregl.ScaleControl({ unit: "imperial" }), "bottom-right");

  // Names are HTML labels, so the map needs no outside font server.
  const labels = trails.map((t) => {
    const longest = t.lines.reduce((a, b) => (b.length > a.length ? b : a));
    const el = document.createElement("div");
    el.textContent = t.name;
    el.style.cssText = `font:600 12.5px system-ui,sans-serif;color:${t.color};pointer-events:none;white-space:nowrap;text-shadow:0 0 3px #fff,0 0 3px #fff,0 0 4px #fff,0 0 4px #fff`;
    return { trail: t, el, marker: new maplibregl.Marker({ element: el, anchor: "bottom", offset: [0, -6] }).setLngLat(longest[Math.floor(longest.length / 2)]).addTo(map) };
  });

  function placeLabels() {
    const taken = [];
    const order = [...labels].sort((a, b) => (b.trail.id === state.selected) - (a.trail.id === state.selected) || b.trail.mapped - a.trail.mapped);
    for (const { trail, el, marker } of order) {
      let ok = $("names").checked && state.shown.has(trail.id);
      if (ok) {
        const p = map.project(marker.getLngLat()), w = trail.name.length * 3.8, box = [p.x - w, p.y - 26, p.x + w, p.y];
        ok = !taken.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1]);
        if (ok) taken.push(box);
      }
      el.style.visibility = ok ? "visible" : "hidden";
    }
  }
  map.on("moveend", placeLabels);

  // ---------- drawing state ----------
  function redraw() {
    const filter = ["in", ["get", "id"], ["literal", [...state.shown]]];
    for (const id of ["casing", "line", "hit"]) map.setFilter(id, filter);
    const chosen = ["==", ["get", "id"], state.selected ?? ""];
    map.setPaintProperty("line", "line-width", ["case", chosen, 5, 3]);
    map.setPaintProperty("casing", "line-width", ["case", chosen, 9, 5]);
    map.setPaintProperty("line", "line-opacity", state.selected ? ["case", chosen, 1, 0.55] : 1);
    placeLabels();
  }

  function moveTo(bounds) {
    stopOrbit();
    const wide = innerWidth > 760;
    const padding = wide ? { top: 60, bottom: 60, left: 220, right: 60 } : { top: 40, bottom: 260, left: 30, right: 30 };
    const camera = map.cameraForBounds(bounds, { padding, maxZoom: 14 });
    map.easeTo({ ...camera, pitch: state.is3d ? 62 : 0, bearing: state.is3d ? map.getBearing() || -20 : 0, duration: calm ? 0 : 1400 });
  }

  function set3d(on) {
    state.is3d = on;
    $("mode").setAttribute("aria-pressed", on);
    $("mode").textContent = on ? "Back to flat map" : "3D view";
    $("controls-3d").hidden = !on;
    map.setTerrain(on ? { source: "dem", exaggeration: Number($("height").value) } : null);
    moveTo(state.selected ? byId.get(state.selected).bounds : PA);
    if (state.selected) showCard();
  }

  function stopOrbit() {
    state.orbiting = false;
    $("orbit").setAttribute("aria-pressed", "false");
    $("orbit").textContent = "Circle around";
  }
  function orbit(last) {
    requestAnimationFrame((now) => {
      if (!state.orbiting) return;
      map.setBearing(map.getBearing() + Math.min(now - last, 100) * 0.008);
      orbit(now);
    });
  }

  // ---------- trail list and card ----------
  function drawList() {
    const query = $("search").value.trim().toLowerCase();
    const rows = trails.filter((t) => `${t.name} ${t.where}`.toLowerCase().includes(query) && !($("hide-limited").checked && t.limited));
    $("list").replaceChildren(...rows.map((t) => {
      const li = document.createElement("li");
      li.className = t.id === state.selected ? "active" : "";
      li.innerHTML = '<label class="tick"><input type="checkbox"></label><button><b><i></i><span></span></b><small class="mi"></small><small class="where"></small></button>';
      const box = li.querySelector("input");
      box.checked = state.shown.has(t.id);
      box.setAttribute("aria-label", `Show ${t.name}`);
      box.addEventListener("change", () => {
        if (box.checked) state.shown.add(t.id); else state.shown.delete(t.id);
        if (!box.checked && state.selected === t.id) select(null); else redraw();
      });
      li.querySelector("i").style.background = t.color;
      li.querySelector("b span").textContent = t.name;
      li.querySelector(".mi").textContent = `${t.miles.match(/^[\d.]+\+?( to \d+)?/)[0]} mi`;
      li.querySelector(".where").textContent = t.where;
      li.querySelector("button").addEventListener("click", () => select(t.id, true));
      return li;
    }));
    if (!rows.length) $("list").innerHTML = '<li class="empty">No trail matches that search.</li>';
  }

  function showCard() {
    const t = byId.get(state.selected);
    $("card").hidden = !t;
    if (!t) return;
    $("card").innerHTML = '<button class="close" aria-label="Close">×</button><h2></h2><dl></dl><p class="partial"></p><p class="note"></p><p><a target="_blank" rel="noopener">Trail information</a></p><button class="go"></button>';
    const q = (s) => $("card").querySelector(s);
    q("h2").textContent = t.name;
    for (const [k, v] of [["Length", `${t.miles} miles`], ["Type", t.kind], ["Where", t.where], ["Mapped", `${t.mapped} miles, from ${t.sources.join(" and ")}`]]) {
      const dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = k; dd.textContent = v;
      q("dl").append(dt, dd);
    }
    q(".partial").hidden = !t.partial;
    q(".partial").textContent = "This route is incomplete. " + (t.gapMiles >= 1
      ? `There are ${t.gaps} breaks in the line, about ${Math.round(t.gapMiles)} miles in a straight line.`
      : "Some of the listed miles are not in the public route data.");
    q(".note").hidden = !t.note;
    q(".note").textContent = t.note;
    q("a").href = t.link;
    q(".go").textContent = state.is3d ? "Back to flat map" : "See it in 3D";
    q(".go").addEventListener("click", () => set3d(!state.is3d));
    q(".close").addEventListener("click", () => select(null));
  }

  function select(id, zoom = false) {
    state.selected = id;
    if (id) state.shown.add(id);
    drawList(); showCard(); redraw();
    if (id && zoom) {
      if (innerWidth <= 760) setPanel(false);
      moveTo(byId.get(id).bounds);
    }
  }

  function setPanel(open) {
    document.body.classList.toggle("no-panel", !open);
    $("toggle-panel").setAttribute("aria-expanded", open);
    $("toggle-panel").textContent = open ? "Hide list" : "Trail list";
    map.resize();
  }

  // ---------- controls ----------
  for (const id of ["satellite", "topo", "shade"]) {
    $(id).addEventListener("change", () => map.setLayoutProperty(id, "visibility", $(id).checked ? "visible" : "none"));
    $(`${id}-opacity`)?.addEventListener("input", (e) => map.setPaintProperty(id, "raster-opacity", e.target.value / 100));
  }
  $("names").addEventListener("change", placeLabels);
  $("mode").addEventListener("click", () => set3d(!state.is3d));
  $("height").addEventListener("input", (e) => {
    $("height-out").textContent = `${e.target.value}×`;
    map.setTerrain({ source: "dem", exaggeration: Number(e.target.value) });
  });
  $("orbit").addEventListener("click", () => {
    if (state.orbiting) return stopOrbit();
    state.orbiting = true;
    $("orbit").setAttribute("aria-pressed", "true");
    $("orbit").textContent = "Stop";
    orbit(performance.now());
  });
  for (const event of ["mousedown", "touchstart", "wheel"]) map.on(event, stopOrbit);
  $("search").addEventListener("input", drawList);
  $("hide-limited").addEventListener("change", (e) => {
    for (const t of trails) if (t.limited) { if (e.target.checked) state.shown.delete(t.id); else state.shown.add(t.id); }
    if (state.selected && !state.shown.has(state.selected)) select(null);
    drawList(); redraw();
  });
  const listed = () => trails.filter((t) => !($("hide-limited").checked && t.limited));
  $("all").addEventListener("click", () => { state.shown = new Set(listed().map((t) => t.id)); drawList(); redraw(); });
  $("none").addEventListener("click", () => { state.shown.clear(); select(null); });
  $("toggle-panel").addEventListener("click", () => setPanel(document.body.classList.contains("no-panel")));

  const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false });
  map.on("mousemove", "hit", (e) => {
    map.getCanvas().style.cursor = "pointer";
    popup.setLngLat(e.lngLat).setText(e.features[0].properties.name).addTo(map);
  });
  map.on("mouseleave", "hit", () => { map.getCanvas().style.cursor = ""; popup.remove(); });
  map.on("click", "hit", (e) => { popup.remove(); select(e.features[0].properties.id); });

  // A layer whose server cannot be reached says so instead of silently staying blank.
  const NAMES = { satellite: "Satellite", topo: "Topo map", dem: "3D terrain", shade: "Hill shading" };
  const failed = new Set();
  function showStatus() {
    $("status").hidden = !failed.size;
    $("status").textContent = `${[...failed].map((id) => NAMES[id]).join(" and ")} tiles are not loading. Check your connection.`;
  }
  map.on("error", (e) => {
    if (NAMES[e.sourceId]) { failed.add(e.sourceId); showStatus(); } else console.error(e.error);
  });
  map.on("data", (e) => { if (e.tile?.state === "loaded" && failed.delete(e.sourceId)) showStatus(); });

  setPanel(innerWidth > 760);
  drawList();
  map.on("load", redraw);
}
