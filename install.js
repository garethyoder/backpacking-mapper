"use strict";
// Puts the map on a phone's home screen. Android lets a button do that. On an iPhone only the owner can, so there it shows how.
window.install = (() => {
  const { el: h, offline, store } = window, $ = (id) => document.getElementById(id), apple = offline.isApple();
  const button = (text, what, className) => { const b = h("button", { type: "button", className }, text); b.addEventListener("click", what); return b; };
  const boxes = new Set();
  let asking = null, waiting = false; // Chrome's own offer, and someone who tapped before it came
  // The map used to be at an address of GitHub. The copy there goes on working for people who have it on their phone, but the
  // map goes on without it. So there it does not ask to be installed. It says where the map is now.
  const home = $("send-link").href, moved = /\.github\.io$/.test(location.hostname) && new URL(home).host !== location.host;
  let later = false;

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
  const farewell = (box) => box.replaceChildren(
    h("p", {}, h("b", {}, "This map has moved."), " This copy goes on working, also with no service, but it gets no more updates."),
    h("ol", {},
      h("li", {}, "Save your goals, markers and hikes in a file."),
      h("li", {}, `Open the new address${apple ? " in Safari" : ""} and add it to your home screen.`),
      h("li", {}, "Open the file there, under “Saved”. Offline maps have to be saved again.")),
    h("div", { className: "row" },
      button("Save my things", () => window.backup.save(), "main"),
      h("a", { href: home, target: "_blank", rel: "noopener" }, "Open the new address"),
      ...(box.id === "install" ? [button("Later", () => { later = true; draw(); }, "link")] : [])));
  const fill = (box) => (moved ? farewell(box) : box.replaceChildren(
    h("p", {}, h("b", {}, "Put this map on your home screen."), " It then opens like an app, also with no service."),
    ...(waiting && !asking ? [h("p", { className: "wait", role: "status" }, help())] : []),
    h("div", { className: "row" },
      waiting && !asking ? h("span") : button(apple ? "Show me how" : waiting ? "Add now" : "Add to home screen", add, "main"),
      ...(box.id === "install" ? [button("Not now", () => { store.write("no-banner", true); draw(); }, "link")] : []))));
  function draw() {
    // Nobody can move without service, so on the trail it does not ask.
    $("install").hidden = moved ? later || !navigator.onLine : offline.installed() || store.read("on-home", false) || store.read("no-banner", false);
    for (const box of boxes) if (box.id === "install" || box.isConnected) fill(box); else boxes.delete(box);
  }
  // The same for the Saved page, where it stays after "Not now".
  function card() {
    if (offline.installed() && !moved) return null;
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
  if (moved) {
    for (const event of ["online", "offline"]) addEventListener(event, draw);
    // Someone who has nothing here goes straight on, if the new address answers. An app on a phone stays, because it may be
    // needed without service. On a computer the notice does not show, so there it goes on as well.
    const small = matchMedia("(max-width: 900px), (pointer: coarse)").matches;
    if (!small || !offline.installed()) window.backup.any().then((some) => some || fetch(home, { mode: "no-cors", cache: "no-store" }).then(() => location.replace(home), () => {}));
  }
  return { card };
})();
