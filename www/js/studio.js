(function () {
  "use strict";
  // AIRA Studio: Cloudflare Workers AI (FLUX) se photo banao
  const STYLES = {
    toon: ["Toon", "2D cartoon illustration, clean bold outlines, flat bright colors, cel shading, expressive, playful"],
    anime: ["Anime", "high quality anime art, detailed expressive eyes, soft cel shading, cinematic anime background"],
    real: ["Real", "photorealistic photograph, natural light, realistic textures, shallow depth of field, 50mm lens, highly detailed"],
    fusion: ["Fusion", ""],
    render: ["3D", "3D animated movie style render, soft global illumination, smooth rounded shapes, detailed materials"],
    sketch: ["Sketch", "hand drawn pencil sketch, fine cross hatching, white paper, monochrome"],
    logo: ["Logo", "minimal flat vector logo, simple geometric shapes, centered, plain white background"]
  };

  function fusion(mix) {
    const look = mix < 34 ? "mostly cartoon world with a few realistic lighting effects"
      : mix > 66 ? "mostly photorealistic world, with the main subject as a stylized cartoon character"
        : "half cartoon and half photorealistic, a stylized 3D cartoon subject inside a real photographed scene";
    return look + ", seamless blend, matching shadows, cinematic light";
  }

  const call = function (action, args) {
    return new Promise(function (resolve, reject) {
      if (!window.cordova) return reject("Sirf APK mein chalta hai.");
      cordova.exec(resolve, reject, "AiraShell", action, args);
    });
  };
  const el = function (tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };
  const button = function (text, tap, cls) {
    const b = el("button", cls, text);
    b.type = "button";
    b.onclick = tap;
    return b;
  };

  let mix = 50;

  // "cartoon billi ki image banao" -> { style: "toon", idea: "billi" }
  function parse(text) {
    const make = /\b(bana\s?(o|do|de|kar do)?|banado|banaiye|generate|create|draw)\b|बनाओ/i;
    const thing = /\b(image|photo|pic|picture|tasveer|wallpaper|logo|sketch)s?\b|फोटो|तस्वीर/i;
    if (!make.test(text) || !thing.test(text) || /\?|\b(kaise|how|zip|file|video)\b/i.test(text)) return null;
    const styles = [["fusion", /\b(fusion|mix)\b/i], ["anime", /\banime\b/i], ["toon", /\b(toon|cartoon(istic)?)\b/i],
      ["render", /\b3 ?d\b/i], ["sketch", /\bsketch\b/i], ["logo", /\blogo\b/i], ["real", /\b(real(istic)?|asli)\b/i]];
    const found = styles.filter(function (s) { return s[1].test(text); });
    let idea = text.replace(new RegExp(make.source, "gi"), " ")
      .replace(/\b(image|photo|pic|picture|tasveer)s?\b|फोटो|तस्वीर/gi, " ");
    found.forEach(function (s) { if (s[0] !== "logo") idea = idea.replace(new RegExp(s[1].source, "gi"), " "); });
    idea = idea.replace(/\b(ek|an?|ki|ka|ke|mujhe|please|plz|aira|style|wali|wala|of|me|mein)\b/gi, " ").replace(/\s+/g, " ").trim();
    return { style: found.length ? found[0][0] : "fusion", idea: idea, asked: found.length > 0 };
  }

  const RULE = "The idea may be written in Hindi or Hinglish (romanised Hindi), for example lomdi = fox, barf = snow, " +
    "lal = red, sher = lion, ladka = boy. Keep exactly the subject, colours and place the user asked for.\n";

  // Gemini (API mode) ya Cloudflare ka text model
  async function ask(prompt) {
    try {
      if (window.AiraApi && await window.AiraApi.enabled()) {
        const r = await window.AiraApi.chat([{ role: "user", content: prompt }]);
        if (r.text && r.text.trim()) return r.text.trim();
      }
    } catch (e) { /* Cloudflare try karo */ }
    const r = await call("apiCfText", [prompt]);
    return String(r.text || "").trim();
  }

  // Bina translate kiye mat bhejo: galat photo banti hai aur quota jata hai
  async function english(idea) {
    const line = (await ask(RULE + "Translate this image idea into one short English image prompt. Reply with the prompt only.\n" + idea))
      .split("\n")[0].replace(/^["'\s]+|["'\s]+$/g, "");
    if (!line) throw "Idea English mein nahi badal payi. English mein likh kar try karo.";
    return line;
  }

  function send(text) {
    document.getElementById("chat-input").value = text;
    document.getElementById("send-btn").click();
  }

  // Chat mein row banti hai, photo peeche banti rehti hai
  function generate(row, style, idea) {
    const box = el("div", "studio-result");
    const wait = el("div", "typing-message");
    const dots = el("div", "typing-dots");
    dots.append(el("span"), el("span"), el("span"));
    wait.appendChild(dots);
    box.appendChild(wait);
    row.appendChild(box);
    const level = mix;

    (async function () {
      try {
        const look = style === "fusion" ? fusion(level) : STYLES[style][1];
        const clear = await english(idea);
        const prompt = clear.slice(0, 1600) + ", " + look;
        const result = await call("apiImage", [prompt]);
        const img = el("img");
        img.src = "data:image/jpeg;base64," + result.image;
        img.alt = clear;
        const bar = el("div", "aira-actions");
        const save = button("Save", function () {
          window.AiraWeb.saveFile("aira-studio-" + Date.now() + ".jpg", result.image, "image/jpeg",
            function (f) { save.textContent = "Saved: " + f.location; }, function (e) { alert(String(e)); });
        });
        bar.append(save,
          button("Dobara banao", function () { generate(row, style, idea); }),
          button("Style badlo", function () { open(idea); }));
        box.replaceChildren(img, bar);
      } catch (error) {
        const bar = el("div", "aira-actions");
        bar.append(button("Dobara try karo", function () { box.remove(); generate(row, style, idea); }),
          button("Studio kholo", function () { open(idea); }));
        box.replaceChildren(el("p", "", "Photo nahi bani: " + error), bar);
      }
    })();
  }

  function keys(body, done) {
    const account = el("input", "ws-search");
    account.placeholder = "Cloudflare Account ID";
    const token = el("input", "ws-search");
    token.type = "password";
    token.placeholder = "Workers AI API token";
    body.append(el("h4", "", "Ek baar ki setting"), account, token, button("Save", function () {
      call("apiCfSave", [account.value.trim(), token.value.trim()]).then(done, function (e) { alert(String(e)); });
    }, "studio-go"));
  }

  function open(idea) {
    const back = el("div", "ws-sheet");
    const body = el("div", "ws-sheet-body");
    back.onclick = function (e) { if (e.target === back) back.remove(); };
    body.append(button("✕", function () { back.remove(); }, "ws-close"), el("h3", "", "AIRA Studio"));
    const main = el("div");
    body.appendChild(main);
    back.appendChild(body);
    document.body.appendChild(back);

    const draw = function () {
      main.replaceChildren();
      const text = el("textarea", "ws-search");
      text.rows = 3;
      text.placeholder = "Kya banana hai? (English mein likhne se behtar banti hai)";
      text.value = idea || "";
      const chips = el("div", "aira-actions");
      let chosen = "fusion";
      const slider = el("input");
      slider.type = "range";
      slider.min = 0;
      slider.max = 100;
      slider.value = mix;
      slider.oninput = function () { mix = Number(slider.value); };
      const mixer = el("label", "studio-mix");
      mixer.append(el("span", "", "Toon"), slider, el("span", "", "Real"));
      Object.keys(STYLES).forEach(function (id) {
        const chip = button(STYLES[id][0], function () {
          chosen = id;
          mixer.hidden = id !== "fusion";
          chips.querySelectorAll("button").forEach(function (b) { b.classList.toggle("on", b === chip); });
        }, id === chosen ? "on" : "");
        chips.appendChild(chip);
      });
      main.append(text, chips, mixer, button("Banao", function () {
        const value = text.value.replace(/\s+/g, " ").trim();
        if (!value) return text.focus();
        if (document.getElementById("send-btn").disabled) return alert("AIRA abhi jawab de rahi hai, ek pal ruko.");
        back.remove();
        const home = document.querySelector("[data-view='Home']");
        if (home) home.click();
        send(STYLES[chosen][0].toLowerCase() + " image banao: " + value);
      }, "studio-go"), button("Video banao (AIRA Motion)", function () {
        const value = text.value.replace(/\s+/g, " ").trim();
        if (!value) return text.focus();
        if (document.getElementById("send-btn").disabled) return alert("AIRA abhi jawab de rahi hai, ek pal ruko.");
        back.remove();
        const home = document.querySelector("[data-view='Home']");
        if (home) home.click();
        send(STYLES[chosen][0].toLowerCase() + " video banao: " + value);
      }, "studio-go"), button("Cloudflare keys badlo", function () { main.replaceChildren(); keys(main, draw); }));
    };

    call("apiCfReady", []).then(function (ready) {
      if (ready === "yes") draw(); else keys(main, draw);
    }, function (e) { main.textContent = String(e); });
  }

  const look = function (style) { return style === "fusion" ? fusion(mix) : STYLES[style][1]; };

  window.AiraStudio = { ask: ask, RULE: RULE, look: look, open: open, parse: parse, generate: generate };
})();
