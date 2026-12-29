"use strict";
// Understands questions about the trails, such as "a loop under 30 miles near Scranton". It is not a language model: it knows a
// few hundred words and what the map knows about each trail. So it is free, works without service, and what someone types stays
// on the device. Nothing here touches the page or the map.
window.ask = (() => {
  const { route: makeRoute, ground, nearest } = window.measure;
  const MILE = 1609.344, NEAR = 60, DAY = [8, 12]; // miles: "near" a town in a straight line, and a day's walk, as on a trail's page
  const HOUR = 45; // miles in a straight line for an hour in the car, since roads bend
  const DRY = 5, FLAT = 125, STEEP = 160; // miles between water, and feet up in a mile
  const FEW = 5; // how many trails answer "the longest"
  const EXAMPLES = ["a loop under 30 miles", "an easy weekend trip", "a loop near Scranton", "waterfalls and vistas", "3 days with shelters", "the most vistas", "shelters, not too steep", "about 40 miles, no road walks", "2 hours from Philadelphia", "a flat trail in eastern PA"];
  const n = (v) => Math.round(v).toLocaleString("en-US"), mi = (v) => String(Math.round(v * 10) / 10), count = (v, one, many = `${one}s`) => `${v} ${v === 1 ? one : many}`;

  // ---------- what the map knows about each trail ----------
  let all = null;
  function facts() {
    if (all) return all;
    const { trails } = window.TRAIL_DATA, { names, trails: profiles } = window.PROFILE_DATA, stops = new Map(trails.map((t) => [t.id, []]));
    for (const p of window.POINT_DATA.points) for (const [id, , mile] of p.near) if (mile !== null) stops.get(id)?.push({ p, mile });
    all = new Map(trails.map((t) => {
      const route = makeRoute(t, profiles[t.id].feet), guide = window.GUIDE.trails[t.id], allow = guide.allow ?? {}, mine = stops.get(t.id);
      const inner = t.kind === "Network" || t.kind === "Loop with spurs"; // the list has the miles of all its paths, and the map a loop
      const { land } = profiles[t.id], water = mine.filter(({ p }) => p.layer === "water" && !p.bad && p.rate !== 1).map(({ mile }) => mile);
      let dry = 0, free = 0;
      for (const { from, to } of route.legs) [from, ...water.filter((m) => m > from && m < to).sort((a, b) => a - b), to].reduce((a, b) => { dry = Math.max(dry, b - a); return b; });
      for (const [from, to, usual, name] of land) {
        const own = allow["*"] ?? (names[name] ? allow[Object.keys(allow).find((k) => names[name].startsWith(k))] : allow.private);
        if ((own ?? usual) === "yes") free += to - from;
      }
      const { up } = ground(route, 0, route.miles);
      return [t.id, {
        id: t.id, trail: t, inner, loop: t.kind !== "Point to point", miles: inner ? route.miles : parseFloat(t.miles), up, slope: up / route.miles, dry,
        free: free / route.miles, road: t.roads.reduce((sum, [a, b]) => sum + b - a, 0), share: t.roads.reduce((sum, [a, b]) => sum + b - a, 0) / route.miles,
        level: guide.level ?? "", blaze: guide.blaze, overnight: !t.limited && allow["*"] !== "no",
        has: (test) => mine.filter(({ p }) => test(p)).length,
        name: t.name.toLowerCase().replace(/[()]/g, ""), text: [t.name, t.where, t.note, ...new Set(land.map(([, , , name]) => names[name] ?? ""))].join(" | ").toLowerCase().replace(/[()]/g, ""),
      }];
    }));
    return all;
  }

  // Whether a word or name is in what the map says about a trail. The end can still be missing, while someone is typing.
  const holds = (f, words) => new RegExp(`(?<![a-z0-9])${words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(f.text);

  // ---------- wishes ----------
  // A wish has its words for the page, a test, what to say about a trail that passes, and maybe an order (small numbers first).
  const lengthOf = (f) => (f.inner ? `The loop on the map is ${mi(f.miles)} miles` : `${mi(f.miles)} miles`);
  const length = (text, low, high) => ({ text, fits: (f) => f.miles >= low && f.miles <= high, why: lengthOf });
  const days = (from, to, text) => length(`${text} (${n(from * DAY[0])} to ${n(to * DAY[1])} miles)`, from * DAY[0], to * DAY[1]);
  const LAYERS = [
    ["(?:fire|lookout|observation) towers?", "lookout tower", (p) => p.kind === "Lookout tower"],
    ["vistas?|views?|overlooks?|viewpoints?|scenic|scenery|lookouts?", "vista", (p) => p.layer === "vista"],
    ["waterfalls?|falls|cascades?", "waterfall", (p) => p.layer === "waterfall"],
    ["lakes?|ponds?", "lake or pond", (p) => p.kind === "Lake or pond", "lakes or ponds"],
    ["shelters?|lean-?tos?|huts?", "shelter", (p) => p.layer === "shelter" && !p.kind.startsWith("Unconfirmed")],
    ["camp ?sites?|camp ?grounds?|tent ?sites?|(?:marked )?places to camp", "campsite", (p) => p.layer === "camp"],
    ["toilets?|bathrooms?|restrooms?|privy|privies|outhouses?", "toilet", (p) => p.layer === "toilets"],
    ["food|stores?|shops?|resuppl(?:y|ies)|supplies|restaurants?|grocer(?:y|ies)|towns? on the way", "place with food or supplies", (p) => p.layer === "supplies", "places with food or supplies"],
    ["hotels?|motels?|hostels?|lodging|inns?|guest ?houses?", "place to stay indoors", (p) => p.layer === "lodging", "places to stay indoors"],
    ["caves?", "cave", (p) => p.kind === "Cave"],
    ["rock formations?|boulders?|boulder fields?|rocks", "rock formation or boulder field", (p) => /^(Rock formation|Boulder field)$/.test(p.kind), "rock formations or boulder fields"],
    ["histor(?:y|ic|ical)(?: sites?| places?)?|ruins", "historic site", (p) => p.kind === "Historic site"],
    ["springs?", "spring", (p) => p.kind === "Spring"],
  ];
  const NUMBERS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };
  const NUM = `(\\d[\\d,]*(?:\\.\\d+)?|${Object.keys(NUMBERS).join("|")})`, num = (text) => NUMBERS[text] ?? parseFloat(text.replace(/,/g, ""));
  const LESS = "(?:less than|fewer than|under|below|shorter than|at most|no more than|not more than|no longer than|not longer than|not over|up to|maximum(?: of)?|max|within|<=?)";
  const MORE = "(?:more than|over|above|longer than|at least|no less than|not less than|minimum(?: of)?|min|>=?)";
  const ABOUT = "(?:about|around|roughly|approximately|approx|close to|nearly|~)";
  const UNIT = "[ -]*(miles?|mi|kilometers?|kilometres?|km|k)", inMiles = (value, unit) => (/^k/.test(unit ?? "") ? value / 1.609344 : value);
  const NOT = "(?:no|not|isn'?t|is not|aren'?t|don'?t want|doesn'?t have|without|avoid(?:ing)?|skip|nothing|never)(?: (?:a|an|any|too|very|so|that|much|many|lots? of|the))*";
  const MANY = "(?:(?:with )?(?:lots of|plenty of|many|a lot of|several|multiple|good|great|nice|beautiful|amazing)) ", MOST = "(?:the )?(?:most|best) ";
  const COMPASS = { north: ([, lat]) => lat > 41.42, south: ([, lat]) => lat < 40.57, east: ([lon]) => lon > -76.6, west: ([lon]) => lon < -78.6 };
  const middle = ([lon]) => lon >= -78.6 && lon <= -76.6;

  const ALIAS = { philly: "philadelphia", "new york city": "new york", nyc: "new york", dc: "washington dc", "washington d.c.": "washington dc", "washington d.c": "washington dc", "penn state": "state college" };
  let towns = null;
  function townIn(words) {
    towns ??= new Map(Object.entries(window.TOWNS).map(([name, at]) => [name.toLowerCase(), { name, at }]));
    const parts = words.split(/\s+/).filter(Boolean);
    for (let some = Math.min(4, parts.length); some; some--) {
      const said = parts.slice(0, some).join(" ").replace(/[.,]+$/, ""), key = ALIAS[said] ?? said;
      const close = said.length > 5 && !towns.has(key) ? [...towns.keys()].filter((name) => oneOff(said, name)) : [];
      const town = towns.get(key) ?? (close.length === 1 ? towns.get(close[0]) : null);
      if (town) return { ...town, used: some };
    }
    return null;
  }
  const away = new Map();
  function from(f, { name, at }) {
    const key = `${f.id} ${name}`;
    if (!away.has(key)) away.set(key, nearest(f.trail.lines, at).metres / MILE);
    return away.get(key);
  }
  const nearTown = (town, within, text) => ({ text, fits: (f) => from(f, town) <= within, why: (f) => `${from(f, town) < 1 ? "Less than a mile" : count(Math.round(from(f, town)), "mile")} from ${town.name}`, order: (f) => from(f, town) });

  // Each rule has a pattern and makes a wish out of what it found, or null if it was not meant that way. The first ones win.
  const RULES = [];
  const rule = (pattern, make) => RULES.push([new RegExp(`(?<![a-z0-9])(?:${pattern})(?![a-z0-9])`, "g"), make]);
  // The same, for something that can also be unwanted.
  const topic = (pattern, make) => rule(`(?:(${NOT}) )?(?:${pattern})`, ([, not]) => make(Boolean(not)));
  const TOWN = " ((?:[a-z][a-z.'-]*,? ?){1,4})";

  // Places come before miles, because "within 50 miles of Pittsburgh" is not about the length of a trail.
  const place = (pattern, make) => rule(pattern + TOWN, (found) => {
    const words = found.at(-1), town = townIn(words);
    if (!town) return null;
    // "Near Parker Dam" means the park, although Parker is a town.
    const next = words.trim().split(/\s+/).slice(0, town.used + 1);
    if (next.length > town.used && !PLAIN.has(next.at(-1)) && [...facts().values()].some((f) => holds(f, next.join(" ")))) return null;
    const past = (some) => some.slice(/^(pa|pennsylvania|ny|nj|md)$/.test(some[0] ?? "") ? 1 : 0), after = past(words.trim().split(/\s+/).slice(town.used)), wish = make(town, found);
    const other = after[0] === "or" ? townIn(after.slice(1).join(" ")) : null;
    if (!other) return { ...wish, left: after.join(" ") };
    // "Near Scranton or Williamsport": the closer one of the two counts.
    const second = make(other, found), closer = (f) => (wish.order(f) <= second.order(f) ? wish : second);
    return { text: `${wish.text} or ${other.name}`, fits: (f) => closer(f).fits(f), why: (f) => closer(f).why(f), order: (f) => closer(f).order(f), left: past(after.slice(1 + other.used)).join(" ") };
  });
  place(`(?:${LESS} |${ABOUT} )?${NUM}${UNIT} (?:drive |away )?(?:of|from|to|around)`, (town, [, far, unit]) => { const miles = inMiles(num(far), unit); return nearTown(town, miles, `within ${count(Math.round(miles), "mile")} of ${town.name}`); });
  place(`(?:${LESS} |${ABOUT} )?(?:${NUM}|half an)[ -]*(hours?|hrs?|h|minutes?|mins?)(?:'s?)?(?: (?:drive|driving|car ride|by car|away))*(?: (?:of|from|to|around))`, (town, [, long, unit]) => {
    const miles = Math.round((/^m/.test(unit) ? num(long) / 60 : long ? num(long) : 0.5) * HOUR);
    return nearTown(town, miles, `within about ${miles} miles of ${town.name}`);
  });
  place("(?:near(?:by)?(?: to)?|close to|around|not far from|by|outside(?: of)?|closest to|nearest(?: to)?|from|driving distance (?:of|from|to))", (town) => nearTown(town, NEAR, `near ${town.name}`));

  rule("near(?:by)? (?:me|here|my (?:home|house|place))|close to (?:me|home|here)|around (?:me|here)|nearby", ([found]) => ({ unknown: found }));

  // Feet, days and miles.
  rule(`(${LESS}|${MORE}) ${NUM} ?(?:feet|foot|ft|')(?: (?:of|in))?(?: (?:climb(?:ing)?|elevation(?: gain)?|gain|ascent|up))?`, ([, way, feet]) => {
    const most = new RegExp(`^${LESS}$`).test(way), limit = num(feet);
    return { text: `${most ? "under" : "over"} ${n(limit)} feet up`, fits: (f) => (most ? f.up <= limit : f.up >= limit), why: (f) => `${n(f.up)} feet up` };
  });
  const aDay = () => length(`a day (up to ${DAY[1]} miles)`, 0, DAY[1]);
  const LONG = { day: 1, night: 1, week: 7 };
  rule(`(?:(?:at|doing|walking|hiking) )?(?:${ABOUT} )?${NUM}${UNIT} (?:a|per|each) day(?: for ${NUM} days?)?`, ([, pace, unit, long]) => { const all = inMiles(num(pace), unit) * num(long ?? "1"); return long ? length(`${long} days at ${pace} a day (about ${n(all)} miles)`, all * 0.85, all * 1.15) : { pace: inMiles(num(pace), unit) }; });
  rule("(?:a )?long weekend(?: trip| hike)?", () => days(3, 3, "a long weekend"));
  rule("(?:a |the |this |next )*weekend(?: trip| hike| getaway)?", () => days(2, 3, "a weekend"));
  rule(`(?:(${LESS}|${MORE}) |${ABOUT} )?${NUM}(?:(?: to | ?- ?| or )${NUM})?[ -]*(day|night|week)s?(?:[ -]?(?:trips?|hikes?|long))*`, ([, way, one, two, unit]) => {
    const [low, high] = [num(one), num(two ?? one)].map((v) => v * LONG[unit] + (unit === "night" ? 1 : 0)), text = `${one}${two ? ` to ${two}` : ""} ${unit}${num(two ?? one) === 1 ? "" : "s"}`;
    if (!way && high === 1) return aDay();
    if (!way) return { ...days(low, high, text), long: [low, high], said: text };
    return new RegExp(`^${LESS}$`).test(way) ? length(`up to ${text} (up to ${n(high * DAY[1])} miles)`, 0, high * DAY[1]) : length(`${text} or more (from ${n(low * DAY[0])} miles)`, low * DAY[0], Infinity);
  });
  rule("day ?(?:hike|trip)s?", aDay);
  rule("week[ -]?long(?: trip| hike)?", () => days(7, 7, "a week"));
  rule(`(?:between |from )?${NUM}(?:${UNIT})?(?: to | and | ?- ?)${NUM}${UNIT}(?: long)?`, ([, a, , b, unit]) => { const [low, high] = [num(a), num(b)].sort((p, q) => p - q); return length(`${mi(low)} to ${mi(high)} ${/^k/.test(unit) ? "km" : "miles"}`, inMiles(low, unit), inMiles(high, unit)); });
  const upTo = (value, unit) => length(`under ${mi(value)} ${/^k/.test(unit ?? "") ? "km" : "miles"}`, 0, inMiles(value, unit)), fromOn = (value, unit) => length(`over ${mi(value)} ${/^k/.test(unit ?? "") ? "km" : "miles"}`, inMiles(value, unit), Infinity);
  rule(`${NUM}(?:${UNIT})? (?:or|and) (less|under|fewer|shorter|below|more|over|longer|above|up)`, ([, value, unit, way]) => (/^(more|over|longer|above|up)$/.test(way) ? fromOn : upTo)(num(value), unit));
  rule(`${LESS} ${NUM}(?:${UNIT})?(?: long)?`, ([, value, unit]) => upTo(num(value), unit));
  rule(`${MORE} ${NUM}(?:${UNIT})?(?: long)?`, ([, value, unit]) => fromOn(num(value), unit));
  rule(`(?:${ABOUT} )?${NUM}${UNIT}(?:s)?(?: long)?`, ([, value, unit]) => { const miles = inMiles(num(value), unit); return length(`about ${mi(num(value))} ${/^k/.test(unit) ? "km" : "miles"}`, miles * 0.8, miles * 1.2); });

  // The best of something.
  const best = (pattern, text, order, why, fits = () => true) => rule(`(?:the )?(?:${pattern})`, () => ({ text, order, why, fits, few: true }));
  const RANK = { easy: 1, moderate: 2, strenuous: 3 }, ranks = (f) => (f.level.toLowerCase().match(/easy|moderate|strenuous/g) ?? []).map((word) => RANK[word]), mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const rated = (f) => (f.level.includes(".") ? "Sources rate it differently" : `Rated ${f.level.toLowerCase()}`);
  best("longest", "longest first", (f) => -f.miles, lengthOf);
  best("(?:most |more )?popular(?:ity)?|busiest|(?:best|most well)[ -]known|most famous", "most popular first", (f) => -(window.POPULARITY.views[f.id] ?? 0), () => "", (f) => f.id in window.POPULARITY.views);
  best("shortest", "shortest first", (f) => f.miles, lengthOf);
  best("easiest", "easiest first", (f) => mean(ranks(f)), rated, (f) => f.level);
  best("hardest|toughest|most (?:difficult|strenuous|challenging)", "hardest first", (f) => -mean(ranks(f)), rated, (f) => f.level);
  best("flattest|least (?:climbing|elevation(?: gain)?|steep)", "flattest first", (f) => f.slope, (f) => `${n(f.slope)} feet up a mile`);
  best("steepest|hilliest|most (?:climbing|elevation(?: gain)?)", "steepest first", (f) => -f.slope, (f) => `${n(f.slope)} feet up a mile`);

  // The shape.
  const shape = (loop) => ({ text: loop ? "loop" : "point to point", fits: (f) => f.loop === loop, why: (f) => (loop && f.trail.kind === "Figure eight" ? "Figure eight" : loop ? "Loop" : "Point to point") });
  rule("no shuttle|without a shuttle|(?:end|ends|finish|finishes|get|gets|comes?|back|returns?)(?: up)?(?: back)? (?:where (?:it|i|we) starts?(?:ed)?|(?:at|to) (?:my|the|our) car)|(?:starts?|begins?) and (?:ends?|finish(?:es)?) (?:at|in) the same (?:place|spot)", () => shape(true));
  topic("(?:loops?|circuits?|circular|round ?trips?|lollipop)(?: (?:trails?|hikes?))?", (not) => shape(!not));
  topic("(?:point[ -]to[ -]point|one[ -]way|thru|through)(?:[ -]?hik(?:e|es|ing))?", (not) => shape(not));

  // Water, roads and camping. Without a "good" before it, "water" still means that someone wants enough of it.
  rule(`(?:${NOT} )?(?:long )?(?:dry (?:stretch(?:es)?|sections?)|water carr(?:y|ies))|(?:${MANY}|${MOST}|reliable |enough |frequent |drinking |clean )*water(?: sources?)?`, ([found]) => ({ text: "good water", fits: (f) => f.dry <= DRY + 0.05, why: (f) => `At most ${mi(f.dry)} miles between water`, order: (f) => f.dry, few: /most|best/.test(found) }));
  rule(`(?:${NOT}|few|little|less) (?:roads?|pavement|highways?)(?:[ -]?walk(?:s|ing)?)?`, () => ({ text: "hardly any road walks", fits: (f) => f.share <= 0.02, why: (f) => (f.road < 0.05 ? "No road walks" : `${mi(f.road)} miles along roads`) }));
  rule("free camping|camp(?:ing)? (?:anywhere|almost anywhere|for free)|dispersed(?: camping)?|primitive camping|wild camping|backcountry camping", () => ({ text: "camping allowed on most of it", fits: (f) => f.free >= 0.5, why: (f) => `Camping allowed on ${Math.round(f.free * 100)}% of it`, order: (f) => -f.free }));
  for (const [words, name, test, plural = `${name}s`] of LAYERS) {
    rule(`(?:(${NOT}) |(${MOST})|(${MANY}))?(?:${words})`, ([, not, most, many]) => not
      ? { text: `no ${plural}`, fits: (f) => !f.has(test), why: () => `No ${plural} on the map` }
      : { text: `${most ? "most " : many ? "several " : ""}${plural}`, fits: (f) => f.has(test) >= (many ? 3 : 1), why: (f) => count(f.has(test), name, plural), order: (f) => -f.has(test), few: Boolean(most) });
  }
  topic("(?:over ?night|(?:allows?|allowed|can|to) camp(?:ing)?|camping(?: (?:is )?allowed)?|camp)", (not) => ({ text: not ? "day hikes only" : "overnight allowed", fits: (f) => f.overnight !== not, why: (f) => (f.overnight ? "Overnight trail" : "Hard to camp on") }));

  // How hard it is. Nobody has rated some of the trails, and those are left out.
  const level = (text, test) => ({ text, fits: (f) => Boolean(f.level) && test(ranks(f), f), why: rated, unrated: true });
  const mixed = (f) => f.level.includes("."); // two sources that disagree
  const easy = (f) => ranks(f).includes(1) && (mixed(f) || !ranks(f).includes(3));
  topic("(?:easy|easier|beginners?|beginner[ -]friendly|simple|relaxed|relaxing)", (not) => (not ? level("not easy", (r, f) => !easy(f)) : level("easy", (r, f) => easy(f))));
  topic("(?:moderate|medium|intermediate)(?:ly (?:hard|difficult))?", (not) => level(not ? "not moderate" : "moderate", (r) => r.includes(2) !== not));
  topic("(?:hard|harder|difficult|strenuous|challenging|challenge|tough|rugged|demanding)", (not) => (not ? level("not too hard", (r) => !r.includes(3)) : level("hard", (r) => r.includes(3))));
  const flat = (yes) => ({ text: yes ? "little climbing" : "a lot of climbing", fits: (f) => (yes ? f.slope <= FLAT : f.slope >= STEEP), why: (f) => `${n(f.slope)} feet up a mile`, order: (f) => (yes ? f.slope : -f.slope) });
  rule("(?:little|less|low|minimal|not much|without much|no|not a lot of|few) (?:climb(?:ing|s)?|elevation(?: gain| change)?|hills?|ascent)", () => flat(true));
  rule("(?:(?:lots? of|a lot of|big|much|high|more|steep) )+(?:climb(?:ing|s)?|elevation(?: gain)?|hills?)", () => flat(false));
  topic("(?:flat|flatter|gentle|level)", (not) => flat(!not));
  topic("(?:steep|hilly|mountainous)", (not) => flat(not));
  topic("(?:short|shorter)", (not) => (not ? length("not short (over 30 miles)", 30, Infinity) : length("short (under 30 miles)", 0, 30)));
  topic("(?:long|longer|long[ -]distance)", (not) => (not ? length("not long (under 60 miles)", 0, 60) : length("long (over 60 miles)", 60, Infinity)));

  // Another state, once the map has trails there. Which part of it, the map does not know.
  const STATES = Object.entries(window.STATES ?? {}), SHORT = { pennsylvania: "PA", pa: "PA", penna: "PA", ny: "NY", nj: "NJ", md: "MD", de: "DE", wv: "WV", ...Object.fromEntries(STATES.map(([id, name]) => [name.toLowerCase(), id])) };
  const STATE = STATES.length ? Object.keys(SHORT).sort((a, b) => b.length - a.length).join("|") : "(?!)";
  rule(`(?:(?:in|across|through) )?(?:(north|south|east|west|central|upstate|southeast|southwest|northeast|northwest)(?:ern)? )?(?:the state of )?(${STATE})(?! (?:water|river|state|city))`, ([found, part, said]) => {
    const id = SHORT[said], name = window.STATES[id];
    if (part) return id === "PA" ? null : { unknown: found };
    return { text: `in ${name}`, fits: (f) => (f.trail.states ?? ["PA"]).includes(id), why: () => `In ${name}` };
  });
  // Where in the state. "West Rim" is a trail, so a plain "west" needs the state after it.
  const area = (words, tests) => ({ text: `in ${words} Pennsylvania`, fits: (f) => !f.trail.states && f.trail.lines.some((line) => line.some((at) => tests.every((test) => test(at)))), why: () => `Runs through ${words} Pennsylvania` });
  rule("(?:in )?(?:the )?(?:(north|south)[ -]?)?(east|west|central|north|south)(ern)?(?: (?:part|corner|half|side) of)?(?: the)?( pa| pennsylvania| state)?", ([, first, second, ern, state]) => {
    if (!ern && !state && !first) return null;
    if (/^(north|south)$/.test(second) && first) return null;
    const words = first ? `${first}${second === "central" ? "-central" : second}` : second;
    return area(`${words}${second === "central" ? "" : "ern"}`, [first && COMPASS[first], second === "central" ? middle : COMPASS[second]].filter(Boolean));
  });
  rule("(orange|yellow|blue|white|red|green|gr[ae]y)[ -]blaz(?:e|es|ed)", ([, color]) => { const own = color.replace("grey", "gray"); return { text: `${own} blazes`, fits: (f) => f.blaze.includes(own), why: () => `${own[0].toUpperCase()}${own.slice(1)} blazes` }; });

  // What someone has walked or likes.
  rule("(?:that |which )?(?:(?:i|we)(?: have|'ve)? )?(?:haven'?t|have not|not|never)(?: yet)? (?:walked|done|hiked|completed|been on)(?: yet| before)?|new to me", () => ({ text: "not walked yet", fits: (f, { walked }) => !walked.has(f.id), why: () => "Not walked yet" }));
  rule("(?:that |which )?(?:i|we)(?: have|'ve)? (?:already )?(?:walked|done|hiked|completed)|already (?:walked|done|hiked)", () => ({ text: "walked", fits: (f, { walked }) => walked.has(f.id), why: () => "Walked" }));
  rule("(?:of |from )?(?:my |our )?(?:favou?rites?|starred|hearted)", () => ({ text: "favorites", fits: (f, { favorites }) => favorites.has(f.id), why: () => "Favorite" }));

  // ---------- reading a question ----------
  // Words that say nothing about a trail.
  const PLAIN = new Set(`a an and any anything also are as at away back backpack backpacking be best but by can city could do does drive fewest find for free friendly from get give go going good great has have having hello hey hi hike hiker hikes hiking how i i'd i'm i've in is it it's its like list long looking love many maybe me miles more most my near need nice of off on one ones or our out pa path paths pennsylvania please plus possible recommend route routes search see should show some something somewhere suggest suitable take than that that's the them then there these they thing this time to trail trails trek trekking trip trips try up us walk walks walking want we what what's where which who will with within would you your`.split(" "));
  const VOCABULARY = "about beginner between campsite campsites camping circuit climbing difficult easiest elevation favorites flattest hardest kilometers longest longer miles moderate overlook overnight shelter shelters shortest shorter steepest strenuous under under vista vistas water waterfall waterfalls weekend within".split(" ");
  // Whether two words differ by one letter: another one, one too many, or two that changed places.
  function oneOff(a, b) {
    if (a === b || Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    const [x, y] = [a.slice(i), b.slice(i)];
    return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
  }
  let known = null;
  const mend = (word) => {
    known ??= new Set([...facts().values()].map((f) => f.text).join(" ").split(/[^a-z']+/));
    return word.length < 5 || PLAIN.has(word) || known.has(word) || VOCABULARY.includes(word) ? word : VOCABULARY.find((right) => oneOff(word, right)) ?? word;
  };

  function read(question) {
    const list = [...facts().values()], clean = question.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”"?!;:()]/g, " ").replace(/[–—]/g, "-").replace(/,(?!\d{3})|\.(?!\d|[a-z])/g, " ").replace(/\s+/g, " ").trim();
    const bare = clean.split(" ").filter((word) => !/^(the|a|an|trail|trails)$/.test(word)).join(" ");
    const words = (phrase) => ({ text: `“${phrase}”`, plain: true, order: (f) => (f.name.includes(phrase) ? 0 : 1), // its own name before a park on the way
      fits: (f) => holds(f, phrase), why: null });
    // The name of a trail or an area, as in "Black Forest" or "Delaware Water Gap", even if one of its words means something else.
    if (bare.length > 2 && !new RegExp(`^(?:in )?(?:${STATE})$`).test(bare) && !/^(near|close|around|by|within)\b/.test(clean) && !/^(in )?(the )?(north|south|east|west|central)[a-z -]*( pa| pennsylvania)$/.test(clean)) {
      const phrase = [clean, bare].find((one) => one.includes(" ") && list.some((f) => holds(f, one)));
      if (phrase) return { wishes: [words(phrase)], unknown: [] };
    }
    let rest = clean.replace(/[a-z']+/g, mend), pace = null;
    const found = [], unknown = [];
    for (const [pattern, make] of RULES) {
      rest = rest.replace(pattern, (all, ...more) => {
        const at = more.find((part) => typeof part === "number"), wish = make([all, ...more.slice(0, more.indexOf(at))]);
        if (!wish) return all;
        const { left = "", ...rule } = wish, size = all.trimEnd().length - left.length;
        if (rule.unknown) { unknown.push(rule.unknown); return "\u0001".repeat(all.length); }
        if (rule.pace) pace = rule; else found.push({ ...rule, at, end: at + size });
        return "\u0001".repeat(size) + all.slice(size);
      });
    }
    // "3 days at 10 miles a day" is about 30 miles.
    if (pace) for (const wish of found) if (wish.long) { const [low, high] = wish.long.map((v) => v * pace.pace); Object.assign(wish, length(`${wish.said} at ${mi(pace.pace)} miles a day`, low * 0.85, high * 1.15)); }
    found.sort((a, b) => a.at - b.at);
    const said = rest;
    // What is left can be the name of a trail, a park or a county. Whatever the map does not know, it says.
    for (const { 0: part, index } of rest.matchAll(/[^\u0001]+/g)) {
      const tokens = part.trim().split(/\s+/).filter(Boolean);
      let run = [];
      const settle = () => {
        while (run.length && PLAIN.has(run[0])) run.shift();
        while (run.length && PLAIN.has(run.at(-1))) run.pop();
        const phrase = run.join(" ");
        if (phrase.length > 2) {
          if (list.some((f) => holds(f, phrase))) found.push({ ...words(phrase), at: index, end: index });
          else for (const word of run) if (word.length > 2 && !PLAIN.has(word)) { if (list.some((f) => holds(f, word))) found.push({ ...words(word), at: index, end: index }); else unknown.push(word); }
        }
        run = [];
      };
      for (const word of tokens) if (/^(and|or|with|in|near|for)$/.test(word)) settle(); else run.push(word);
      settle();
    }
    // "Waterfalls or vistas" needs only one of the two.
    const wishes = [];
    for (const wish of found) {
      const before = wishes.at(-1);
      if (before && !wish.plain && !before.plain && !wish.few && !before.few && wish.at > before.end && /^\s*or\s*$/.test(said.slice(before.end, wish.at))) {
        const [a, b] = [before, wish];
        wishes[wishes.length - 1] = { text: `${a.text} or ${b.text}`, at: a.at, end: b.end, unrated: a.unrated || b.unrated, fits: (f, me) => a.fits(f, me) || b.fits(f, me), why: (f, me) => [a, b].filter((one) => one.fits(f, me)).map((one) => one.why(f, me)).join(", ") };
      } else if (!wishes.some((other) => other.text === wish.text)) wishes.push(wish);
    }
    return { wishes, unknown };
  }

  // The trails that answer a question, best first, out of some. `me` has what someone walked and likes.
  // If none has all of it, `close` is true, and the rows are those that miss one thing.
  function answer(question, ids, me = { walked: new Set(), favorites: new Set() }) {
    const { wishes, unknown } = read(question), some = ids.map((id) => facts().get(id)), question_ = wishes.some((wish) => !wish.plain);
    const missed = (f) => wishes.filter((wish) => !wish.fits(f, me));
    let rows = some.filter((f) => !missed(f).length), close = false;
    if (!rows.length && wishes.length > 1) { rows = some.filter((f) => missed(f).length === 1); close = rows.length > 0; }
    if (!wishes.length && unknown.length) rows = [];
    const order = (wishes.find((wish) => wish.few) ?? wishes.find((wish) => wish.order && !wish.plain) ?? wishes.find((wish) => wish.order))?.order;
    if (order) { const safe = (f) => { const v = order(f); return Number.isFinite(v) ? v : Infinity; }; rows.sort((a, b) => (safe(a) === safe(b) ? 0 : safe(a) - safe(b))); }
    if (wishes.some((wish) => wish.few)) rows = rows.slice(0, FEW);
    return {
      asked: question_, close, unknown, wishes: wishes.map((wish) => wish.text), unrated: wishes.some((wish) => wish.unrated),
      rows: rows.map((f) => ({ id: f.id, why: wishes.filter((wish) => wish.why && wish.fits(f, me)).map((wish) => wish.why(f, me)).filter((text, i, list) => text && list.indexOf(text) === i), misses: missed(f).map((wish) => wish.text) })),
    };
  }
  return { answer, EXAMPLES };
})();
