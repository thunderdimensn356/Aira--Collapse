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

  // In naamon ki website Colab jaisi khulti hai, aur API ho to bg sach mein peeche chalta hai
  const WEB = { gemini: "https://gemini.google.com/app", chatgpt: "https://chatgpt.com/",
    claude: "https://claude.ai/new", grok: "https://grok.com/" };
  const PROVIDER = { gemini: "gemini", chatgpt: "openai", grok: "xai" };

  async function ask(link, name, question) {
    const provider = PROVIDER[name];
    if (provider) {
      const config = await call("apiConfig");
      const set = config && config.providers && config.providers[provider];
      if (set && set.hasKey && set.models) {
        const result = await call("apiOne", [provider, [{ role: "user", content: question }]]);
        return result.text || "API se jawab nahi mila:\n" + result;
      }
    }
    return call("ask", [link.app, link.box, question, true]);
  }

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
      return ask(link, link.name, text.trim());
    }
    const links = load();
    if (!Object.prototype.hasOwnProperty.call(links, said)) return null;
    const link = links[said];
    // Foreground: bas app kholo. Sawal sirf background (bg) mein
    const name = said.replace(/ bg$/, "");
    if (link.mode !== "bg") {
      if (!WEB[name]) return call("ask", [link.app, "", "", false]);
      return call("tab", [WEB[name]]).then(function (error) { return error && error !== "OK" ? String(error) : "Khol diya."; });
    }
    asking = Object.assign({ name: name }, link);
    return Promise.resolve("What do you want to ask " + said.replace(/ bg$/, "") + "? Say cut to cancel.");
  }

  window.AiraLinks = { handle: handle, asking: function () { return !!asking; } };
})();
