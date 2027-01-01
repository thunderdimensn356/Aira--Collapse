(function (global) {
  "use strict";
  // AIRA ki yaad: sab chats mein ek, aur phone / Drive par copy
  const KEY = "airaMemory";
  let data = { facts: [], updated: 0, synced: false };
  try {
    const old = JSON.parse(localStorage.getItem(KEY));
    if (old && Array.isArray(old.facts)) data = old;
    else {
      // Purani har-chat wali yaad ko ek jagah lao
      const ace = JSON.parse(localStorage.getItem("airaAce"));
      Object.values((ace && ace.chats) || {}).forEach(function (c) { (c.facts || []).forEach(push); });
    }
  } catch (e) { /* khali yaad se shuru */ }

  function push(fact) {
    if (fact && !data.facts.some(function (f) { return f.toLowerCase() === fact.toLowerCase(); })) {
      data.facts = data.facts.concat(fact).slice(-60);
      return true;
    }
    return false;
  }
  const store = function () { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* jagah bhar gayi */ } };
  const mode = function () { try { return localStorage.getItem("airaStorage"); } catch (e) { return null; } };
  const readable = function () { return data.facts.map(function (f) { return "- " + f; }).join("\n"); };
  const encode = function (t) { return btoa(unescape(encodeURIComponent(t))); };
  const sh = function (command) {
    return new Promise(function (resolve, reject) {
      global.AiraShell.exec(command, "", function (r) { r.code === 0 ? resolve(r.output) : reject(r.output); }, reject);
    });
  };

  async function pullDrive() {
    const list = await sh("rclone lsf gd:AIRA/"); // net na ho to yahin ruk jao
    if (list.split("\n").indexOf("memory.json") !== -1) {
      const remote = JSON.parse(await sh("rclone cat gd:AIRA/memory.json"));
      if (!data.synced) remote.facts.forEach(push);
      else if (remote.updated > data.updated) data.facts = remote.facts, data.updated = remote.updated;
    }
    data.synced = true;
    store();
  }

  let queue = Promise.resolve();
  // Ek ke baad ek, taaki do save aapas mein na takrayein
  function sync(changed) {
    queue = queue.then(async function () {
      if (mode() === "drive" && global.AiraShell) {
        await pullDriveOnce();
        if (changed) {
          await sh("echo '" + encode(JSON.stringify(data)) + "' | base64 -d | rclone rcat gd:AIRA/memory.json && echo '" +
            encode(readable()) + "' | base64 -d | rclone rcat gd:AIRA/memory.txt");
        }
      } else if (changed && mode() === "phone" && global.AiraWeb) {
        await new Promise(function (ok, no) { global.AiraWeb.saveFile("aira-memory.txt", encode(readable()), "text/plain", ok, no); });
      }
    }).catch(function (e) { console.warn("Memory sync:", e); });
    return queue;
  }
  let pulled = false;
  async function pullDriveOnce() {
    if (pulled) return;
    await pullDrive();
    pulled = true;
  }

  function changed() {
    data.updated = Date.now();
    store();
    sync(true);
  }

  const QUESTION = /\?|\b(kya|kaun|konsa|kaunsa|kab|kahan|kyun|kyon|kaise|what|who|when|where|why|how)\b/i;
  const ASK = /\b(?:remember(?: that)?|yaad\s+(?:rakhna|rakhana|rakho|rakh lo|rakh|karlo|kar lo)(?:\s+ki)?)\b/i;
  const ABOUT = /^(?:(?:mera|meri) (?:naam|name|favou?rite [\w ]+|pasandida [\w ]+) .{1,60}|my (?:name|favou?rite [\w ]+) is .{1,60}|mujhe .{1,60} pasand (?:hai|h))[.!]*$/i;

  // Baat mein yaad rakhne layak kuch ho to chupchaap save karo
  function capture(text) {
    let fact = "";
    if (ASK.test(text) && !QUESTION.test(text)) fact = text.replace(ASK, " ");
    else if (ABOUT.test(text.trim()) && !QUESTION.test(text)) fact = text;
    fact = fact.replace(/^[\s,:.-]*(aira|please|ki|ye|yeh)\b/i, "").replace(/\s+/g, " ").replace(/^[\s,:-]+|[\s,.:-]+$/g, "").slice(0, 200);
    if (fact.length < 3 || !push(fact)) return false;
    changed();
    return true;
  }

  // "memory dikhao" aur "bhool jao X" ka seedha jawab
  function command(text) {
    if (/^(memory|yaad) (dikhao|dikha do|batao|list)$|^show memory$/i.test(text)) {
      return data.facts.length ? readable() : "Abhi kuch yaad nahi rakha.";
    }
    const m = text.match(/^(?:bhool ja[oa]?|bhul ja[oa]?|forget)\s+(.{2,})$/i) || text.match(/^(.{2,}?)\s+(?:bhool ja[oa]?|bhul ja[oa]?)$/i);
    if (!m) return null;
    const words = m[1].toLowerCase().replace(/\b(wali|wala|baat|ko|that|about|my|mera|meri)\b/g, " ").split(/\s+/).filter(Boolean);
    const keep = data.facts.filter(function (f) { return !words.length || !words.every(function (w) { return f.toLowerCase().indexOf(w) !== -1; }); });
    const removed = data.facts.length - keep.length;
    if (!removed) return "Aisi koi baat yaad mein nahi mili.";
    data.facts = keep;
    changed();
    return "Ho gaya, bhool gayi.";
  }

  function text() {
    return data.facts.length
      ? "\nUser ke baare mein jo tum jaanti ho (sirf zarurat par, apne aap zikr mat karo):\n" + readable() + "\n"
      : "";
  }

  // ---------- seekhna: "diagram = image" ----------
  const W = "([\\p{L}\\p{M}\\p{N}]+(?: [\\p{L}\\p{M}\\p{N}]+){0,2}?)";
  const LESSONS = [
    new RegExp("^" + W + "\\s*=\\s*" + W + "$", "u"),
    new RegExp("^(?:jab (?:main|mai|mein) )?" + W + " (?:bolu[mn]?|likhu[mn]?|kahu[mn]?) (?:to|toh) (?:uska matlab )?" + W + " (?:samajh\\w*|samjh\\w*|samaj\\w*)(?: lena)?$", "iu"),
    new RegExp("^" + W + " (?:ka matlab|matlab|means) " + W + "(?: (?:hai|hota hai|samjho|samajhna))?$", "iu")
  ];
  // Ye shabd hon to asli shabd hatao mat, saath mein jodo
  const ACTION = /^(image|images|photo|photos|pic|search|link|links|file|zip)$/i;

  function teach(text) {
    const clean = text.trim().replace(/[.!]+$/, "");
    for (const pattern of LESSONS) {
      const m = clean.match(pattern);
      if (!m) continue;
      const from = m[1].toLowerCase(), to = m[2].toLowerCase();
      // "iska matlab kya hai" sawal hai, sabak nahi
      if (from === to || /^(iska|uska|is|us|ye|yeh|wo|woh|kya)\b/.test(from) || /^(kya|kuch|nahi)\b/.test(to)) return null;
      data.facts = data.facts.filter(function (f) { return f.toLowerCase().indexOf(from + " = ") !== 0; });
      push(from + " = " + to);
      changed();
      return "Samajh gayi: " + from + " = " + to + ". Aage se yahi maanungi.";
    }
    return null;
  }

  function apply(text) {
    return data.facts.reduce(function (out, fact) {
      const m = fact.match(/^(.+?) = (.+)$/);
      if (!m) return out;
      const from = m[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const word = new RegExp("(^|\\s)(" + from + ")(?=\\s|$|[?!.,])", "giu");
      return out.replace(word, function (all, gap, found) {
        return gap + (ACTION.test(m[2]) ? found + " " + m[2] : m[2]);
      });
    }, text);
  }

  global.AiraMemory = { teach: teach, apply: apply, capture: capture, command: command, text: text, facts: function () { return data.facts.slice(); } };
  document.addEventListener("deviceready", function () { sync(false); }, false);
})(window);
