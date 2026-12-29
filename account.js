"use strict";
// Signing in, for those who want an account. It happens on AWS's own page, so no password ever gets to this one.
//
// An app on the home screen of an iPhone leaves its window for that page, and nobody promises that people come back to the same
// one. So there are three ways to arrive: in the app, in another window that knows what the app keeps, or in one that does not.
// The last one shows a code to take to the app. Nobody else can use that code, because only the app has the other half.
window.account = (() => {
  const { app, store, offline, backup, sync, CLOUD, el: h } = window, { button, twice } = h, $ = (id) => document.getElementById(id);
  const home = new URL("./", location.href).href; // AWS sends people back to this address and no other
  const able = Boolean(CLOUD) && location.protocol.startsWith("http"), watchers = new Set();
  const OPEN = 60 * 60000; // how long a sign-in may take. Someone may have to look for an email first
  const who = () => store.read("account", null);
  // A sign-in that someone began here and has not finished.
  const begun = () => { const one = store.read("signing-in", null); return one && Date.now() - one.since < OPEN ? one : null; };
  const web = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  const secret = () => web(crypto.getRandomValues(new Uint8Array(32)));
  const told = (token) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split(".")[1].replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0))));

  // Asks AWS. What goes wrong has the name that AWS gives it, or "no answer".
  async function ask(what, fields) {
    const reply = await fetch(`${CLOUD.signIn}/oauth2/${what}`, { method: "POST", body: new URLSearchParams({ client_id: CLOUD.client, ...fields }) }).catch(() => null);
    if (!reply) throw new Error("no answer");
    const said = await reply.json().catch(() => ({}));
    if (!reply.ok) throw new Error(said.error ?? `answer ${reply.status}`);
    return said;
  }

  // The key for the next hour. AWS gives a new one for the long one that this device keeps.
  let key = null;
  async function hourly() {
    const mine = who();
    if (key?.of === mine.refresh && key.until > Date.now()) return key.text;
    try {
      const got = await ask("token", { grant_type: "refresh_token", refresh_token: mine.refresh });
      key = { of: mine.refresh, text: got.access_token, until: Date.now() + (got.expires_in - 60) * 1000 };
      return key.text;
    } catch (error) { if (error.message === "invalid_grant") lost(mine); throw error; }
  }
  // Signed out from elsewhere, or after a year. What is on the device stays, and goes to the account after the next sign-in.
  function lost({ id, email, refresh }) { if (who()?.refresh === refresh) { store.write("account", null); store.write("was", { id, email }); tell(); } }
  async function api(method, path, body) {
    const mine = who(), reply = await fetch(CLOUD.api + path, { method, headers: { authorization: `Bearer ${await hourly()}`, "content-type": "application/json" }, ...(body && { body: JSON.stringify(body) }) }).catch((error) => { throw error.message === "invalid_grant" ? error : new Error("no answer"); });
    if (reply.status === 410) lost(mine);
    if (!reply.ok) throw new Error(`answer ${reply.status}`);
    return reply.json();
  }

  // ---------- there and back ----------
  async function signIn() {
    if (app.walker.on) return app.say("Stop walking mode first. The sign-in page takes the place of the map for a moment.");
    if (!navigator.onLine) return app.say("Signing in needs a connection.");
    const verifier = secret(), state = secret(), proof = web(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    if (!store.write("signing-in", { verifier, state, since: Date.now(), app: offline.installed() })) return app.say("This was not saved. Your device may be out of space.");
    location.assign(`${CLOUD.signIn}/oauth2/authorize?${new URLSearchParams({ response_type: "code", client_id: CLOUD.client, redirect_uri: home, scope: "openid email", state, code_challenge_method: "S256", code_challenge: proof })}`);
  }
  async function finish(code, { verifier }) {
    const got = await ask("token", { grant_type: "authorization_code", redirect_uri: home, code, code_verifier: verifier }), { sub, email } = told(got.id_token);
    store.write("signing-in", null);
    if (!store.write("account", { id: sub, email, refresh: got.refresh_token })) throw new Error("not saved");
    store.write("was", null);
    tell();
    sync.run();
  }
  const wrong = ({ message }) => ({
    "no answer": "There is no answer from the sign-in service. Try again when you have a connection.",
    invalid_grant: "That code does not work, or no longer. Please sign in again.",
    "not saved": "This was not saved. Your device may be out of space.",
  })[message] ?? `Signing in did not work (${message}). Please try again.`;

  function show(...kids) {
    const box = h("dialog", { className: "text" }, kids, button("Close", () => box.close(), "shut"));
    box.addEventListener("close", () => box.remove());
    document.body.append(box);
    box.showModal();
  }
  async function arrive(code, state, error) {
    const mine = begun();
    // Anyone can make a link with something behind the address. So only what looks like AWS gets onto the page.
    if (error || !/^[\w-]{8,200}$/.test(code)) {
      if (mine?.state === state) store.write("signing-in", null);
      draw();
      return app.say(wrong({ message: /^[a-z_]{3,40}$/.test(error) ? error : "no code" }));
    }
    if (mine?.state !== state) {
      const copied = h("p", { role: "status" });
      return show(h("h2", {}, "Almost done"), h("p", {}, "Take this code to the map that you came from. There, open the settings and paste it. It works for five minutes."),
        h("p", { className: "code" }, code), button("Copy the code", () => navigator.clipboard.writeText(code).then(() => { copied.textContent = "Copied."; }, () => { copied.textContent = "This browser did not allow copying. Hold your finger on the code instead."; }), "main"), copied);
    }
    try { await finish(code, mine); } catch (problem) { return app.say(wrong(problem)); }
    if (mine.app && !offline.installed()) return show(h("h2", {}, "You are signed in"), h("p", {}, "Close this window to go back to the app."));
    app.say(`You are signed in as ${who().email}.`);
  }

  // Takes the trips, favorites and markers off this device too, because the next person may be someone else. So all of them have
  // to be in the account first.
  async function signOut() {
    if (app.walker.on) return app.say("Stop walking mode first.");
    await sync.run();
    if (sync.left) return app.say("Not everything is in your account yet. Sign out when you have a connection.");
    const { refresh } = who();
    leave();
    await ask("revoke", { token: refresh }).catch(() => {});
    end();
  }
  function leave(keep) { store.write("account", null); key = null; sync.end(keep); tell(); }
  // AWS's page would let the next person in for an hour without asking for the password. This ends that.
  const end = () => { if (navigator.onLine) location.assign(`${CLOUD.signIn}/logout?${new URLSearchParams({ client_id: CLOUD.client, logout_uri: home })}`); };
  async function remove() {
    try { await api("DELETE", "/v1/me"); } catch { return app.say("Your account was not deleted. Please try again when you have a connection."); }
    leave(true);
    end();
  }

  // AWS's page has no way back for someone who signed up and left before typing the code from the email. So the map has one.
  const WHY = { CodeMismatchException: "That code is not right.", ExpiredCodeException: "That code does not work, or no longer. Ask for a new one.", LimitExceededException: "That was too often. Please try again later.", TooManyRequestsException: "That was too often. Please try again later." };
  async function people(what, fields) {
    const reply = await fetch(`https://cognito-idp.${new URL(CLOUD.signIn).hostname.split(".").at(-3)}.amazonaws.com/`, { method: "POST", headers: { "content-type": "application/x-amz-json-1.1", "x-amz-target": `AWSCognitoIdentityProviderService.${what}` }, body: JSON.stringify({ ClientId: CLOUD.client, ...fields }) }).catch(() => null);
    if (!reply) throw new Error("There is no answer from the sign-in service. Try again when you have a connection.");
    if (!reply.ok) throw new Error(WHY[(await reply.json().catch(() => ({}))).__type?.split("#").at(-1)] ?? "That did not work. Please check the address and the code.");
  }
  function confirming() {
    const email = h("input", { type: "email", autocomplete: "email", required: true }), code = h("input", { type: "text", inputMode: "numeric", autocomplete: "one-time-code", required: true });
    const made = h("form", {}, h("label", {}, "Email address", email), h("label", {}, "Code from the email", code), h("button", {}, "Confirm my address"),
      button("Send me a new code", async () => {
        if (!email.reportValidity()) return;
        try { await people("ResendConfirmationCode", { Username: email.value.trim() }); app.say("If this address is waiting for a code, a new one is on its way."); } catch (error) { app.say(error.message); }
      }, "link"));
    made.addEventListener("submit", async (e) => {
      e.preventDefault();
      try { await people("ConfirmSignUp", { Username: email.value.trim(), ConfirmationCode: code.value.trim() }); app.say("Your address is confirmed. Now sign in."); made.closest("details").open = false; } catch (error) { app.say(error.message); }
    });
    return h("details", {}, h("summary", {}, "Signed up, but no code entered?"), made);
  }

  // ---------- in the settings ----------
  function form() {
    const code = h("input", { type: "text", autocapitalize: "none", autocomplete: "off", spellcheck: false, required: true }), made = h("form", {}, h("label", {}, "Did the sign-in page show you a code? Paste it here.", code), h("button", {}, "Go on"));
    made.addEventListener("submit", async (e) => {
      e.preventDefault();
      const mine = begun();
      if (!mine) { tell(); return app.say(wrong({ message: "invalid_grant" })); }
      try { await finish(code.value.trim(), mine); app.say(`You are signed in as ${who().email}.`); } catch (problem) { app.say(wrong(problem)); }
    });
    return made;
  }
  let drawn = "";
  function draw() {
    const mine = who(), was = store.read("was", null), left = mine ? sync.left : 0, now = JSON.stringify([mine?.email, was?.email, begun()?.state, left > 0, sync.state]);
    if (now === drawn) return; // someone may be typing the code
    drawn = now;
    const open = $("account").querySelector("details")?.open ?? false; // as someone left it
    h.put($("account"), mine
      ? [h("p", {}, "Signed in as ", h("b", {}, mine.email)),
        h("p", { className: "small", role: "status" }, sync.state === "full" ? "Your account is full. Delete old trips to save new ones." : left ? "Your last changes are only on this device. They go to your account when there is a connection." : "Your trips, favorites and markers are in your account."),
        h("details", { open }, h("summary", {}, "Manage account"),
          h("p", { className: "small" }, "Signing out takes your trips, favorites and markers off this device. They stay in your account."), button("Sign out", signOut, "link"),
          button("Download my things", () => backup.save(), "link"),
          h("p", { className: "small" }, "Deleting your account cannot be undone. What is on this device stays here."), twice("Delete my account", "Really delete it?", remove))]
      : [was && h("p", { className: "small" }, `You are no longer signed in as ${was.email}. Your things are still on this device.`), button("Sign in or sign up", signIn),
        h("p", { className: "small" }, "An account keeps your trips, favorites and markers, on all your devices. It is free, and for people of 13 or older."), begun() && form(), confirming()]);
  }

  function tell() { draw(); for (const watcher of watchers) watcher(); }
  if (able) {
    $("account").hidden = false;
    sync.start({ who, api });
    sync.watch(draw);
    draw();
    sync.run();
    addEventListener("online", () => sync.run());
    // Another window can have signed in or out in the meantime.
    addEventListener("storage", (e) => { if (e.key === null || e.key === "mapper-account") tell(); });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { tell(); sync.run(); } });
    addEventListener("pageshow", (e) => { if (e.persisted) tell(); });
    const back = new URLSearchParams(location.search), code = back.get("code"), error = back.get("error");
    if (code || error) {
      // Off the address first, so that opening the page again does not try it twice.
      history.replaceState(null, "", home);
      arrive(code, back.get("state"), error);
    }
  }
  return { able, who, signIn, signOut, ask, api, watch: (what) => watchers.add(what) };
})();
// Only now: before this, window.account is the box in the settings that has the same name.
window.reviews.load();
