"use strict";
// Makes a piece of the page. Text goes in as text, never as HTML: many of the names come from public map data.
window.el = (tag, set = {}, ...kids) => {
  const made = Object.assign(document.createElement(tag), set);
  made.append(...kids.flat(3).filter((k) => k || k === 0));
  return made;
};
window.el.button = (text, what, className = "") => {
  const made = window.el("button", { type: "button", className }, text);
  made.addEventListener("click", what);
  return made;
};
// For what cannot be undone: it asks once more on the button itself. A question from the browser would stop a walk.
window.el.twice = (text, sure, what) => {
  const made = window.el.button(text, () => {
    if (made.textContent !== text) return what();
    made.textContent = sure;
    setTimeout(() => { made.textContent = text; }, 4000);
  }, "link");
  return made;
};
// A star that makes something a favorite. `on` says whether it is one now, and `set` changes that. Whoever hears of a change that
// was made elsewhere can call draw().
window.el.star = (name, on, set, words = "") => {
  const draw = () => made.setAttribute("aria-pressed", on()), made = Object.assign(window.el.button(words, () => { set(!on()); draw(); }, words ? "link star" : "star"), { draw });
  made.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1-5.4-3-5.4 3 1.1-6.1-4.5-4.3 6.1-.8z"/></svg>');
  made.setAttribute("aria-label", `Favorite: ${name}`);
  if (!words) made.title = "Favorite";
  draw();
  return made;
};
// Puts new pieces in a box. Someone who uses the keyboard keeps their place in it.
window.el.put = (box, ...kids) => {
  const able = () => [...box.querySelectorAll("a[href], button, input, textarea, summary")], at = able().indexOf(document.activeElement);
  box.replaceChildren(...kids.flat(3).filter(Boolean));
  if (at >= 0) able().at(Math.min(at, able().length - 1))?.focus({ preventScroll: true });
};
// For pieces of the page that show something which can change. After every change they draw themselves again, until they are
// no longer on the page. A new piece gets a second to arrive there.
window.el.news = () => {
  const pieces = new Map(), sweep = () => { for (const [piece, { since }] of pieces) if (!piece.isConnected && Date.now() - since > 1000) pieces.delete(piece); };
  return {
    tell() { sweep(); for (const { draw } of pieces.values()) draw(); },
    live(piece, draw) { sweep(); pieces.set(piece, { draw, since: Date.now() }); draw(); return piece; },
  };
};
