// Phone control ki seedhi commands (chat aur ball dono ke liye)
(function () {
  let pending = null;

  const NUMBERS = { ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5,
    one: 1, two: 2, three: 3, four: 4, five: 5 };
  const COUNT = /\s*\b(\d+|ek|do|teen|tin|char|chaar|paanch|panch|one|two|three|four|five)\s*(?:baar|bar|times|dafa)\b\s*/i;

  // "3 baar" alag nikalo, phir bachi hui command samjho
  function parse(text) {
    const m = text.match(COUNT);
    const times = m ? Math.min(Number(m[1]) || NUMBERS[m[1].toLowerCase()], 10) : 1;
    let rest = text.replace(COUNT, " ").replace(/\s+/g, " ").replace(/scro+l+/gi, "scroll").trim();
    const command = parseOne(rest);
    if (command) command.push(["down", "up", "back"].indexOf(command[0]) !== -1 ? times : 1);
    return command;
  }

  // Screen ki taraf ishara karne wali baatein
  const LOOK = new RegExp([
    "\\bscreen\\b.*(kya|kaun|dekh|dikh|likh|batao|what)", "(what|dekh|batao).*\\bscreen\\b",
    "what('?s| is) (on|this)", "^(dekho|dekh)( (ye|yeh|isme|ismein))?\\b",
    "^(ye|yeh|isme|ismein|ismai|yahan|yaha)\\b.*(kya|kaun).*(hai|he|dikh|likha)",
    "kya dikh (raha|rha)"
  ].join("|"));
  const GENERIC = /^(screen (par|pe) )?(kya (hai|he|dikh raha hai)|what('?s| is) on (the |my )?screen|screen dekho)$/i;

  // "jab main bolu X to Y" se apne shabd sikhao
  function aliases() {
    try { return JSON.parse(localStorage.getItem("airaAlias")) || {}; } catch (e) { return {}; }
  }
  const clean = function (text) { return text.trim().toLowerCase().replace(/[.!?]+$/, ""); };

  function teach(text) {
    const said = clean(text);
    const saved = aliases();
    if (/^(meri|mere) commands?( dikhao| batao)?$/.test(said)) {
      const list = Object.keys(saved).map(function (k) { return "'" + k + "' → " + saved[k]; });
      return list.length ? list.join("\n") : "Abhi koi apna command nahi hai.";
    }
    const forget = said.match(/^(?:bhool jao|bhul jao|command hatao) (.+)$/);
    if (forget) {
      if (!saved[forget[1]]) return "Aisa koi command yaad nahi.";
      delete saved[forget[1]];
      try { localStorage.setItem("airaAlias", JSON.stringify(saved)); } catch (e) { return "Hata nahi paayi."; }
      return "Bhool gayi: '" + forget[1] + "'.";
    }
    const m = said.match(/^jab (?:main|mai|me) (?:bolu|bolun|boloon|bolo|kahu|kahun) (.+?) (?:to|toh) (.+)$/);
    if (!m) return null;
    saved[m[1]] = m[2];
    try { localStorage.setItem("airaAlias", JSON.stringify(saved)); } catch (e) {
      return "Yaad nahi rakh paayi.";
    }
    return "Yaad rakh liya: '" + m[1] + "' matlab '" + m[2] + "'.";
  }

  function askGemma(prompt) {
    return new Promise(function (resolve, reject) {
      if (!window.AiraLiteRTLM) return reject("Gemma nahi mila");
      let answer = "";
      window.AiraLiteRTLM.initialize(function () {
        window.AiraLiteRTLM.sendMessage(prompt, function (chunk) {
          if (!chunk) return resolve(answer.trim());
          answer += chunk;
          if (answer.length > 500) window.AiraLiteRTLM.cancelGeneration();
        }, function (error) { return answer ? resolve(answer) : reject(error); });
      }, reject);
    });
  }

  // API na ho to screen ka likha hua text padho; photo Gemma nahi dekh sakta
  async function readScreen(question) {
    const words = await run(["screen", ""], false);
    if (/^(Accessibility|Screen par padhne)/.test(words)) return words;
    const plain = "Screen par ye likha hai:\n" + words;
    if (GENERIC.test(clean(question))) return plain;
    try {
      return await askGemma("Sirf neeche likhe screen text se chhota jawab do.\n" +
        words.slice(0, 1200) + "\nSawal: " + question) || plain;
    } catch (e) {
      return plain;
    }
  }

  async function look(question) {
    const api = window.AiraApi && await window.AiraApi.enabled();
    if (!api) return readScreen(question);
    return new Promise(function (resolve) {
      cordova.exec(resolve, function (error) {
        readScreen(question).then(function (text) {
          resolve("Screenshot nahi dekh paayi (" + error + ").\n" + text);
        });
      }, "AiraShell", "look", [question]);
    });
  }

  // Akela button wala shabd (galat suna ho to bhi)
  const BUTTONS = { play: "Play", plat: "Play", pley: "Play", pause: "Pause", paus: "Pause", next: "Next",
    skip: "Skip", search: "Search", serch: "Search", like: "Like", share: "Share", ok: "OK", cancel: "Cancel" };

  function parseOne(text) {
    const word = text.toLowerCase().replace(/[.!?]+$/, "").replace(/ (karo|kar do|dabao)$/, "").trim();
    if (BUTTONS.hasOwnProperty(word)) return ["tap", BUTTONS[word]];
    const t = text.trim().replace(/[.!?]+$/, "");
    const low = t.toLowerCase();
    let m;
    if (/^phone (on|control)$/.test(low)) return ["setup", ""];
    if (/\b(mera|meri|my)\b.*\b(reaction|expression|mood|chehra|face)\b/.test(low)) return ["camera", true, t];
    if (/\b(camera|selfie)\b.*\b(dekh|dekho|batao|kya|see|look)\b|\b(dekh|dekho|see|look)\b.*\b(camera|selfie)\b|^mujhe dekho/.test(low)) {
      return ["camera", /front|selfie|mujhe/.test(low), t];
    }
    if (/^(go )?back( jao| karo)?$/.test(low)) return ["back", ""];
    if (/^(go )?home( jao| par jao| screen)?$/.test(low)) return ["home", ""];
    if (/^recent( apps)?( kholo| dikhao)?$/.test(low)) return ["recents", ""];
    if (/^notifications?( kholo| dikhao)?$/.test(low)) return ["notifications", ""];
    if (/^(neeche|niche|down)( ki taraf)? scroll( karo)?$|^scroll down$/.test(low)) return ["down", ""];
    if (/^(upar|uper|up)( ki taraf)? scroll( karo)?$|^scroll up$/.test(low)) return ["up", ""];
    if (/^screen padho$/.test(low)) return ["screen", ""];
    if ((m = t.match(/^(?:open|kholo)\s+(.+)$/i) || t.match(/^(.+?)\s+(?:kholo|khol do|open karo)$/i))) return ["open", m[1]];
    if ((m = t.match(/^(?:tap|click)(?: on)?\s+(.+)$/i) || t.match(/^(.+?)\s+(?:par|pe)\s+(?:click|tap)(?: karo)?$/i) ||
      t.match(/^(.+?)\s+(?:dabao|daba do)$/i))) return ["tap", m[1]];
    if ((m = t.match(/^type\s+(.+)$/i) || t.match(/^(.+?)\s+(?:likho|type karo)$/i))) return ["type", m[1]];
    if (LOOK.test(low)) return ["look", t];
    return null;
  }

  function run(command, confirmed) {
    return new Promise(function (resolve) {
      cordova.exec(resolve, function (error) { resolve(String(error)); },
        "AiraShell", "phone", [command[0], command[1], confirmed]);
    });
  }

  async function repeat(command, confirmed) {
    let result = "";
    for (let i = 0; i < command[2]; i++) {
      if (i) await new Promise(function (r) { setTimeout(r, 800); });
      result = await run(command, confirmed);
      // Fail ya setup message aaye to ruk jao
      if (!/^(Scroll kiya|Back)\./.test(result)) break;
    }
    if (result === "CONFIRM") {
      pending = command;
      return "Ye '" + command[1] + "' wala action hai. Karun? 'haan' bolo.";
    }
    return command[2] > 1 && /^(Scroll kiya|Back)\./.test(result) ? result + " (" + command[2] + " baar)" : result;
  }

  // Command na ho to null, warna jawab ka promise
  function handle(text) {
    if (!window.cordova || !window.AiraShell) return null;
    if (/^voice install$/i.test(text.trim())) {
      return new Promise(function (resolve) {
        window.AiraShell.exec("voice install", "", function (r) { resolve(r.output); },
          function (e) { resolve(String(e)); });
      });
    }
    const link = window.AiraLinks && window.AiraLinks.handle(text);
    if (link) return link;
    const learned = teach(text);
    if (learned) return Promise.resolve(learned);
    text = aliases()[clean(text)] || text;
    if (window.AiraAgent && /^(ruko|ruk jao|stop)$/.test(clean(text)) && window.AiraAgent.running()) {
      window.AiraAgent.stop();
      return Promise.resolve("Rok rahi hoon.");
    }
    if (window.AiraAgent && window.AiraAgent.planning()) return window.AiraAgent.answer(text);
    const memory = function (op, value) {
      return new Promise(function (resolve) {
        cordova.exec(resolve, function (error) { resolve(String(error)); }, "AiraShell", "memory", [op, value]);
      });
    };
    const drop = clean(text).match(/^yaad (\d+) (?:hatao|bhool jao|delete karo)$/);
    if (drop) return memory("remove", drop[1]);
    if (/^(meri yaadein|yaad kya hai|kya yaad hai|yaad batao|kya yaad rakha)( dikhao| batao)?$/.test(clean(text))) {
      return memory("read", "").then(function (list) {
        return list ? list.split("\n").map(function (l, i) { return (i + 1) + ". " + l; }).join("\n") : "Abhi kuch yaad nahi.";
      });
    }
    // "number batao", "jo number/code yaad rakha", "mera code kya hai" — native memory se seedha jawab
    if (/\b(number|code|password|pin|key)\b.*(batao|kya hai|yaad|bolo|tell)|jo\s+(number|code|password|pin).*(yaad|rakha)/i.test(text) ||
        /^(number|code|password|pin)\s*(batao|bolo|kya hai)?$/i.test(clean(text))) {
      return memory("read", "").then(function (list) {
        if (!list) return "Abhi koi number/code yaad nahi.";
        const lines = list.split("\n").filter(Boolean);
        const relevant = lines.filter(function (l) {
          return /\b(number|code|password|pin|key|[a-z0-9]{3,})\b/i.test(l);
        });
        const pick = (relevant.length ? relevant : lines).slice(-3);
        if (pick.length === 1) {
          const m = pick[0].match(/(?:remember|yaad\s+(?:rakh\w*|rakho))\s*[:\-]?\s*(.+)/i);
          const val = m ? m[1].trim() : pick[0];
          return "Yaad rakha hua: " + val;
        }
        return pick.map(function (l, i) { return (i + 1) + ". " + l; }).join("\n");
      });
    }
    if (/\byaad (rakh(na|o|ana|lo|na ki)?|rakho)\b|\b(agli baar|aage se|aise nahi|galat (kiya|tha|kar diya))\b/i.test(text)) {
      return memory("add", text).then(function () { return "Yaad rakh liya: " + text; });
    }
    if (window.AiraAgent && window.AiraAgent.waiting()) {
      if (window.AiraAgent.isYes(text)) return window.AiraAgent.confirm(true);
      if (/^(na|naa|nahi|nahin|no|mat bhejo|cancel)$/.test(clean(text))) return window.AiraAgent.confirm(false);
    }
    // Akela "play" screen ka button hai, lamba kaam nahi
    const lone = text.toLowerCase().replace(/[.!?]+$/, "").replace(/ (karo|kar do|dabao)$/, "").trim();
    if (window.AiraAgent && !BUTTONS.hasOwnProperty(lone) && window.AiraAgent.wants(text)) {
      pending = null;
      return window.AiraAgent.run(text);
    }
    let command = parse(text);
    let confirmed = false;
    if (pending && /^(haan|han|yes|ha)( karo)?[.!]?$/i.test(text.trim())) {
      command = pending;
      confirmed = true;
    }
    pending = null;
    if (command && command[0] === "look") return look(command[1]);
    if (command && command[0] === "camera") {
      return new Promise(function (resolve) {
        cordova.exec(resolve, function (error) { resolve(String(error)); },
          "AiraShell", "camera", [command[1], command[2]]);
      });
    }
    if (command) return repeat(command, confirmed);
    // Phone wali baat ho par samajh na aaye, to model ko jhooth bolne mat do
    if (/\b(scro+l+|swipe|click|tap)\b/i.test(text) && /\b(karo|kar do|down|up)\b/i.test(text)) {
      return Promise.resolve("Ye command samajh nahi aayi, maine kuch nahi kiya. Aise bolo: 'neeche scroll karo 3 baar'.");
    }
    return null;
  }

  window.AiraControl = { handle: handle };
})();
