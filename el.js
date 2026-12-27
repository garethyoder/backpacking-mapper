"use strict";
// Makes a piece of the page. Text goes in as text, never as HTML: many of the names come from public map data.
window.el = (tag, set = {}, ...kids) => {
  const made = Object.assign(document.createElement(tag), set);
  made.append(...kids.flat(3).filter((k) => k || k === 0));
  return made;
};
