"use strict";
// The forms for reporting a problem and for requesting a feature. They send nothing themselves: they open a filled-in issue on GitHub, or copy the text.
window.reporter = function ({ trails, wayOf, spotOf }) {
  const REPO = "https://github.com/garethyoder/backpacking-mapper";
  const $ = (id) => document.getElementById(id);
  const form = $("report"), trail = $("report-trail"), mile = $("report-mile"), text = $("report-text"), said = $("report-said");
  let place = null;

  trail.append(...[["", "The map as a whole"], ...trails.map((t) => [t.id, t.name])].map(([value, name]) => new Option(name, value)));
  const nameOf = (id) => trails.find((t) => t.id === id)?.name;

  // Open it for a trail, for one place on it, or for nothing in particular.
  function open({ id = "", at = null, point = null } = {}) {
    place = point && { id, mile: at, point };
    $("report-form").reset();
    trail.value = id;
    mile.value = at ?? "";
    $("report-kind").value = !point ? "" : { water: "Water", side: "Route" }[point.layer] ?? "Place";
    said.textContent = "";
    show();
    form.showModal();
  }
  function show() {
    if (place && trail.value !== place.id) place = null;
    $("report-place").hidden = !place;
    $("report-place").textContent = place ? `Place: ${place.point.name || place.point.kind}` : "";
    $("report-where").hidden = !trail.value;
  }

  function words() {
    const id = trail.value, at = id && mile.value !== "" ? Number(mile.value) : null, name = nameOf(id), kind = $("report-kind").value;
    const named = place && (place.point.name || place.point.kind), spot = place && at === place.mile ? place.point.at : at === null ? place?.point.at : spotOf(id, at);
    const rows = [["Trail", name ?? "The map as a whole"], ["Place", named && (place.point.name && place.point.name !== place.point.kind ? `${named} (${place.point.kind.toLowerCase()})` : named)],
      ["Mile", at !== null && `${at}, walking ${wayOf(id)}`], ["Position", spot && `${spot[1].toFixed(5)}, ${spot[0].toFixed(5)}`], ["Seen on", $("report-date").value]];
    return {
      title: `${kind}: ${[name ?? "map", named, at !== null && `mile ${at}`].filter(Boolean).join(", ")}`,
      body: `${text.value.trim()}\n\n---\n${rows.filter(([, v]) => v).map(([k, v]) => `- ${k}: ${v}`).join("\n")}`,
    };
  }

  trail.addEventListener("change", () => { mile.value = ""; show(); });
  $("report-close").addEventListener("click", () => form.close());
  // A click beside the form closes it, but not if that would throw away what someone wrote.
  form.addEventListener("click", (e) => { if (e.target === form && !text.value.trim()) form.close(); });
  $("report-form").addEventListener("submit", (e) => pass(e, words(), "report", said));

  const wish = $("wish"), idea = $("wish-name"), why = $("wish-text"), told = $("wish-said");
  // What someone wrote stays in the form until they have passed it on, so closing it by mistake loses nothing.
  let passed = false;
  function ask() {
    if (passed) $("wish-form").reset();
    passed = false;
    told.textContent = "";
    wish.showModal();
  }
  $("wish-close").addEventListener("click", () => wish.close());
  wish.addEventListener("click", (e) => { if (e.target === wish) wish.close(); });
  // The words "Feature request" in the title tell it from a problem report. A link cannot set a label for people who do not own the project.
  $("wish-form").addEventListener("submit", async (e) => {
    passed = await pass(e, { title: `Feature request: ${idea.value.trim()}`, body: `${why.value.trim()}\n\n---\n- Map version: ${window.VERSION}` }, "request", told);
  });

  // Open GitHub with the text, or copy it. True if that worked.
  async function pass(e, { title, body }, what, said) {
    e.preventDefault();
    if (!e.submitter?.id.endsWith("-copy")) {
      window.open(`${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`, "_blank", "noopener");
      said.textContent = `GitHub is open in a new tab. Your ${what} is sent when you press the button to create the issue there.`;
      return true;
    }
    try {
      await navigator.clipboard.writeText(`${title}\n\n${body}`);
      said.textContent = "Copied. Paste it into a message to whoever gave you this map.";
      return true;
    } catch {
      said.textContent = "This browser did not allow copying.";
      return false;
    }
  }
  return { open, ask };
};
