"use strict";
// The version that people see. It is the same as the newest one in CHANGELOG.md, and a test checks that.
window.VERSION = "0.15.0";
// The menu in the upper right, the terms and the privacy policy, and the code that takes the map to a phone. What the switches do is in app.js.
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

  for (const v of document.querySelectorAll(".version")) v.textContent = `Version ${window.VERSION}`;
  for (const b of document.querySelectorAll("[data-opens]")) b.addEventListener("click", () => { $(b.dataset.opens).showModal(); $(b.dataset.opens).scrollTop = 0; });
  for (const d of document.querySelectorAll("dialog.text")) d.addEventListener("click", (e) => { if (e.target === d || e.target.className === "shut") d.close(); });

  // On a phone, Share stands where a computer has "Send to phone". Only the address of the map goes along, not the trail or a position.
  $("share-map").addEventListener("click", async () => {
    const url = $("send-link").href;
    if (navigator.share) {
      try { await navigator.share({ title: document.title, url }); return; } catch (error) { if (error.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); window.app.say("Link copied."); } catch { window.app.say(`The link is ${url}`); }
  });

  const send = $("send"), said = $("send-said");
  $("send-open").addEventListener("click", () => { said.textContent = ""; send.showModal(); });
  $("send-close").addEventListener("click", () => send.close());
  send.addEventListener("click", (e) => { if (e.target === send) send.close(); });
  $("send-copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("send-link").href); said.textContent = "Copied."; } catch { said.textContent = "This browser did not allow copying."; }
  });
}
