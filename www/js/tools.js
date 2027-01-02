// AIRA ke tools: har feature alag, AIRA code likh kar chalati hai
(function () {
  "use strict";
  const get = function (k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
  const set = function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const native = function (action, args) {
    return new Promise(function (resolve, reject) {
      if (!window.cordova) return reject("Sirf APK mein chalta hai.");
      cordova.exec(resolve, reject, "AiraShell", action, args || []);
    });
  };
  // Naya tool jodna ho to yahan ek entry
  const TOOLS = {
    see: ["[[see QUESTION]] look at a screenshot", "👁 Looked at the screen", function (a) { return native("look", [a || "What is on the screen?"]); }],
    screen: ["[[screen]] read screen text", "👁 Read the screen", function () { return native("phone", ["screen", "", false]); }],
    camera: ["[[camera front|back QUESTION]] use the camera", "📷 Used the camera", function (a) {
      return native("camera", [!/^back\b/i.test(a), a.replace(/^(front|back)\b\s*/i, "") || "What do you see?"]);
    }],
    say: ["[[say TEXT]] speak aloud", "🔊 Spoke", function (a) { return native("say", [a]).then(function () { return a; }); }],
    listen: ["[[listen]] hear the user's next words", "🎤 Listening", null]
  };
  const CODE = /\[\[(see|screen|camera|say|listen)\b\s*([^\]]*)\]\]/gi;
  const enabled = function () { return get("airaTools") !== "off"; };

  function guide() {
    if (!enabled()) return "";
    const rules = get("airaRules");
    return "\nYou have tools. Write a code only when the user's message needs it; you may choose not to. " +
      "Codes: " + Object.keys(TOOLS).map(function (k) { return TOOLS[k][0]; }).join("; ") + "." +
      (rules ? "\nThe user's rules for when to use them and how to behave:\n" + rules : "");
  }

  // File ki "shabd => [[code]]" wali line: bina API ke bhi chalti hai
  function match(value) {
    const said = value.trim().toLowerCase().replace(/[.!?]+$/, "");
    const line = get("airaRules").split("\n").map(function (l) { return l.split("=>"); })
      .find(function (p) { return p.length === 2 && p[0].trim().toLowerCase() === said; });
    return enabled() && line ? line[1].trim() : "";
  }

  // Code chalao. Tool ke nateeje ke andar ke code kabhi nahi chalte
  async function run(reply) {
    const calls = [];
    const text = String(reply).replace(CODE, function (all, name, arg) {
      calls.push([name.toLowerCase(), arg.trim()]);
      return "";
    }).trim();
    const out = text ? [text] : [];
    let listen = false;
    for (const call of enabled() ? calls.slice(0, 3) : []) {
      const tool = TOOLS[call[0]];
      if (call[0] === "listen") { listen = true; continue; }
      try {
        const result = await tool[2](call[1]);
        out.push(tool[1] + (call[0] === "say" && text ? "" : ":\n" + result));
      } catch (e) { out.push(tool[1] + " failed: " + e); }
    }
    return { text: out.join("\n\n") || (listen ? "🎤 Listening…" : "Tools are off."), listen: listen };
  }

  function load() {
    const pick = document.createElement("input");
    pick.type = "file";
    pick.onchange = function () {
      const file = pick.files[0];
      if (!file) return;
      if (file.size > 6000) return alert("File 6 KB se chhoti rakho.");
      file.text().then(function (t) { alert(set("airaRules", t) ? "AIRA ne file padh li." : "Save nahi hui."); });
    };
    pick.click();
  }

  function command(value) {
    const v = value.trim().toLowerCase();
    if (v === "rules load") { load(); return "Choose your rules file."; }
    if (v === "rules show") return get("airaRules") || "No rules yet.";
    if (v === "rules clear") { set("airaRules", ""); return "Rules cleared."; }
    if (v === "tools off" || v === "tools on") { set("airaTools", v.slice(6)); return "Tools " + v.slice(6) + "."; }
    return "";
  }

  window.AiraTools = { guide: guide, match: match, run: run, command: command, hear: function () { return native("hear"); } };
})();
