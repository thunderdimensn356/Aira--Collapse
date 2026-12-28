// Seekhe hue function links: "gemini" (foreground) aur "gemini bg" (background)
(function () {
  let asking = null;
  const load = function () {
    try { return JSON.parse(localStorage.getItem("airaLinks")) || {}; } catch (e) { return {}; }
  };
  const call = function (action, args) {
    return new Promise(function (resolve) {
      cordova.exec(resolve, function (e) { resolve(String(e)); }, "AiraShell", action, args || []);
    });
  };

  function learn(text) {
    const m = text.replace(/["'<>“”]/g, "").match(/^\/aira\s+learn\s+(aira:\/\/fn\?\S+)\s*([\w-]*)$/i);
    if (!m) return "Aise likho: /aira learn <link> gemini";
    const q = new URL(m[1]).searchParams;
    const app = q.get("app") || "";
    const name = (m[2] || (/bard|gemini/.test(app) ? "gemini" : app.split(".").pop())).toLowerCase();
    const mode = q.get("mode") === "bg" ? "bg" : "fg";
    const links = load();
    links[mode === "bg" ? name + " bg" : name] = { app: app, box: q.get("box") || "", mode: mode };
    try { localStorage.setItem("airaLinks", JSON.stringify(links)); } catch (e) { return "Save nahi hua."; }
    return "Seekh liya. Ab bolo: " + name + (mode === "bg" ? " bg" : "");
  }

  // Link wali baat na ho to null
  function handle(text) {
    if (/^\/aira\b/i.test(text)) return Promise.resolve(learn(text.trim()));
    const said = text.trim().toLowerCase().replace(/[.!?]+$/, "").replace(/\bb g$/, "bg");
    if (asking) {
      const link = asking;
      asking = null;
      if (/^(cut|cancel|band|band karo)$/.test(said)) return Promise.resolve("Band kar diya.");
      return call("ask", [link.app, link.box, text.trim(), link.mode === "bg"]);
    }
    const links = load();
    if (!Object.prototype.hasOwnProperty.call(links, said)) return null;
    const link = links[said];
    // Foreground: bas app kholo. Sawal sirf background (bg) mein
    if (link.mode !== "bg") return call("ask", [link.app, "", "", false]);
    asking = link;
    return Promise.resolve("What do you want to ask " + said.replace(/ bg$/, "") + "? Say cut to cancel.");
  }

  window.AiraLinks = { handle: handle, asking: function () { return !!asking; } };
})();
