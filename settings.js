"use strict";
// The menu in the upper right, and the code that takes the map to a phone. What the switches do is in app.js.
{
  const { map, phone } = window.app, $ = (id) => document.getElementById(id), menu = $("settings"), opener = $("settings-open");
  function show(open) {
    menu.hidden = !open;
    opener.setAttribute("aria-expanded", open);
  }
  opener.addEventListener("click", () => show(menu.hidden));
  // On a computer the menu can stay open beside the map. On a phone it covers most of it, so a tap on the map closes it.
  map.on("click", () => { if (phone.matches) show(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden && !document.querySelector("dialog[open]")) { show(false); opener.focus(); } });

  const send = $("send"), said = $("send-said");
  $("send-open").addEventListener("click", () => { said.textContent = ""; send.showModal(); });
  $("send-close").addEventListener("click", () => send.close());
  send.addEventListener("click", (e) => { if (e.target === send) send.close(); });
  $("send-copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("send-link").href); said.textContent = "Copied."; } catch { said.textContent = "This browser did not allow copying."; }
  });
}
