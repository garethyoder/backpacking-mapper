"use strict";
// The colors that trails are blazed with: how they look on the map, and what to call them.
// A blaze is written "blue", or "yellow/red" for yellow with some red on it, or "none". Without one, no source says.
window.blazes = (() => {
  // line is the blaze itself. ink is a darker version of it, for words, mile markers and the chart.
  // The pale ones need a dark edge to be seen on a light map. The others stand out by themselves.
  const COLORS = {
    white: { line: "#ffffff", ink: "#5b6761", pale: true },
    yellow: { line: "#ffd21f", ink: "#806000", pale: true },
    orange: { line: "#f97b16", ink: "#b04a00", pale: true },
    pink: { line: "#f48cc4", ink: "#b0307a", pale: true },
    gray: { line: "#b9c2c4", ink: "#5a6669", pale: true },
    red: { line: "#e12d2d", ink: "#b01c1c" },
    blue: { line: "#2477e6", ink: "#1b5cb5" },
    green: { line: "#2f9e44", ink: "#1f7434" },
    teal: { line: "#159a98", ink: "#0f6f6e" },
    purple: { line: "#9650d6", ink: "#7a36ba" },
    brown: { line: "#8d5524", ink: "#7a4718" },
    black: { line: "#20282a", ink: "#20282a" },
  };
  const parts = (blaze) => (blaze && blaze !== "none" ? blaze.split("/") : []);
  const list = (words) => (words.length < 3 ? words.join(" and ") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);

  return {
    list,
    // What the map needs to draw a trail with these blazes. A second color makes bands across the first.
    paint(blaze) {
      const [first, second] = parts(blaze).map((name) => COLORS[name]);
      return first && { line: first.line, ink: first.ink, pale: Boolean(first.pale), second: second?.line ?? "" };
    },
    say: (blaze) => (!blaze ? "blaze color not known" : blaze === "none" ? "no blazes" : `${list(parts(blaze))} blazes`),
    // A short piece of the line as the map draws it, to put in front of a name.
    swatch(blaze, main = false) {
      const el = document.createElement("i"), [first, second] = parts(blaze).map((name) => COLORS[name]);
      el.className = `line${main ? " main" : ""}${!first ? " plain" : first.pale ? " pale" : ""}`;
      if (first) el.style.background = second ? `repeating-linear-gradient(90deg, ${first.line} 0 6px, ${second.line} 6px 9px)` : first.line;
      return el;
    },
  };
})();
