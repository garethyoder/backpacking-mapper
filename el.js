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
// A heart that makes something a favorite. `on` says whether it is one now, and `set` changes that. Whoever hears of a change that
// was made elsewhere can call draw().
window.el.heart = (name, on, set, words = "") => {
  const draw = () => made.setAttribute("aria-pressed", on()), made = Object.assign(window.el.button(words, () => { set(!on()); draw(); }, words ? "link heart" : "heart"), { draw });
  made.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5l-1.3-1.2C5.9 15 3 12.3 3 8.9 3 6.2 5.1 4.1 7.8 4.1c1.6 0 3.1.7 4.2 1.9 1.1-1.2 2.6-1.9 4.2-1.9 2.7 0 4.8 2.1 4.8 4.8 0 3.4-2.9 6.1-7.7 10.4z"/></svg>');
  made.setAttribute("aria-label", `Favorite: ${name}`);
  if (!words) made.title = "Favorite";
  draw();
  return made;
};
// Five stars to choose from, as one group for the keyboard and for screen readers. `now` is how many are chosen, or 0.
window.el.stars = (question, now, choose) => {
  const { el } = window, name = `stars-${Math.random().toString(36).slice(2)}`;
  return el("fieldset", { className: "rating" }, el("legend", {}, question), [1, 2, 3, 4, 5].map((n) => {
    const one = el("input", { type: "radio", name, value: n, checked: n === now, ariaLabel: `${n} ${n === 1 ? "star" : "stars"}` });
    one.addEventListener("change", () => choose(n));
    return el("label", { className: n <= now ? "on" : "" }, one, el("span", { ariaHidden: "true" }, n <= now ? "★" : "☆"));
  }));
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
