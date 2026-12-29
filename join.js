"use strict";
// Adds the trails of the states around Pennsylvania, from data/near-*.js, to the Pennsylvania data. Those files keep their own
// lists of roads and of land, so the numbers that point into them move up here. Nothing about a Pennsylvania trail changes, except
// that it learns which of the new trails it meets, and which paths branch off its side trails.
{
  const { NEAR = {}, POPULARITY, TRAIL_DATA: map, PROFILE_DATA: profiles, POINT_DATA: places, SIDE_DATA: branches, GUIDE: guide } = window;
  // Pennsylvania's trails have no `states`, because the map began with them.
  window.STATES = { PA: "Pennsylvania", NY: "New York", NJ: "New Jersey", DE: "Delaware", MD: "Maryland", WV: "West Virginia", OH: "Ohio" };
  const UNCHECKED = "Nobody has checked the camping rules of this trail for this map yet. Ask the agency that looks after the land before you go.";
  for (const { trails = [], roads = [], names = [], profiles: measured = {}, points = [], sides = [], guide: said = {}, links = {}, views = {} } of Object.values(NEAR)) {
    const road = map.roads.length, land = profiles.names.length;
    map.roads.push(...roads);
    profiles.names.push(...names);
    for (const t of trails) map.trails.push({ ...t, roads: t.roads.map(([from, to, n]) => [from, to, n + road]) });
    for (const [id, one] of Object.entries(measured)) profiles.trails[id] = { ...one, land: one.land.map(([from, to, camp, n]) => [from, to, camp, n + land]) };
    for (const [id, one] of Object.entries(said)) guide.trails[id] = { camp: UNCHECKED, blazes: "No source for this map tells the color.", ...one };
    Object.assign(POPULARITY.views, views);
    places.points.push(...points);
    branches.sides.push(...sides);
    for (const [id, some] of Object.entries(links)) profiles.trails[id]?.meets.push(...some.filter(([other]) => profiles.trails[other]));
  }
  for (const one of Object.values(profiles.trails)) one.meets.sort((a, b) => a[1] - b[1]);
}
