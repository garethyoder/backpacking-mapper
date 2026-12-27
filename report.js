"use strict";
// The form for reporting a problem. It sends nothing itself: it opens a filled-in issue on GitHub, or copies the text.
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
  $("report-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const { title, body } = words();
    if (e.submitter?.id !== "report-copy") {
      window.open(`${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`, "_blank", "noopener");
      said.textContent = "GitHub is open in a new tab. Your report is sent when you press the button to create the issue there.";
      return;
    }
    try {
      await navigator.clipboard.writeText(`${title}\n\n${body}`);
      said.textContent = "Copied. Paste it into a message to whoever gave you this map.";
    } catch {
      said.textContent = "This browser did not allow copying.";
    }
  });
  return { open };
};
