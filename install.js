"use strict";
// Puts the map on a phone's home screen. Android lets a button do that. On an iPhone only the owner can, so there it shows how.
window.install = (() => {
  const { el: h, offline, store } = window, $ = (id) => document.getElementById(id), apple = offline.isApple();
  const button = (text, what, className) => { const b = h("button", { type: "button", className }, text); b.addEventListener("click", what); return b; };
  const boxes = new Set();
  let asking = null, waiting = false; // Chrome's own offer, and someone who tapped before it came

  // Chrome makes its offer after a tap and about half a minute on the page. Other browsers never make one.
  const help = () => (!("onbeforeinstallprompt" in window) ? "In your browser’s menu, choose “Add to Home screen” or “Install”."
    : "Chrome allows this after about half a minute on this page. The button then says “Add now”. Or do it yourself: tap ⋮, then “Add to Home screen”.");
  async function add() {
    if (apple) return $("guide").showModal();
    if (!asking) { waiting = true; return draw(); }
    const offer = asking;
    asking = null; waiting = false; // an offer works only once
    offer.prompt();
    await offer.userChoice;
    draw();
  }
  const fill = (box) => box.replaceChildren(
    h("p", {}, h("b", {}, "Put this map on your home screen."), " It then opens like an app, also with no service."),
    ...(waiting && !asking ? [h("p", { className: "wait", role: "status" }, help())] : []),
    h("div", { className: "row" },
      waiting && !asking ? h("span") : button(apple ? "Show me how" : waiting ? "Add now" : "Add to home screen", add, "main"),
      ...(box.id === "install" ? [button("Not now", () => { store.write("no-banner", true); draw(); }, "link")] : [])));
  function draw() {
    $("install").hidden = offline.installed() || store.read("on-home", false) || store.read("no-banner", false);
    for (const box of boxes) if (box.id === "install" || box.isConnected) fill(box); else boxes.delete(box);
  }
  // The same offer for the Saved page, where it stays after "Not now".
  function card() {
    if (offline.installed()) return null;
    const box = h("section", { className: "card" });
    fill(box);
    boxes.add(box);
    return box;
  }

  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); asking = e; store.write("on-home", false); draw(); });
  addEventListener("appinstalled", () => { store.write("on-home", true); draw(); window.app?.say("Done. Open the map from its new icon."); });
  // Chrome and the app share what they keep, so Chrome need not ask again. On an iPhone they do not.
  if (offline.installed()) store.write("on-home", true);
  $("guide-close").addEventListener("click", () => $("guide").close());
  $("guide").addEventListener("click", (e) => { if (e.target === $("guide")) $("guide").close(); });
  $("guide-other").hidden = !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA\//.test(navigator.userAgent);
  boxes.add($("install"));
  draw();
  return { card };
})();
