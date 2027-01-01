// ACE: alag chats, har ek ka persona aur smart yaad
(function () {
  const box = document.getElementById("chat-messages");
  const send = document.getElementById("send-btn");
  const base = box.innerHTML;
  const blank = function () { return { persona: "", summary: "", msgs: [] }; };
  let data;
  try { data = JSON.parse(localStorage.getItem("airaAce")); } catch (e) { data = null; }
  if (!data || !data.chats) data = { active: "General", chats: { General: blank() } };
  if (!data.chats[data.active]) data.active = Object.keys(data.chats)[0];
  let fresh = true; // Gemma ko context dobara dena hai
  let turns = 0;

  const chat = function () { return data.chats[data.active]; };
  const save = function () {
    try { localStorage.setItem("airaAce", JSON.stringify(data)); } catch (e) { alert("Chat save nahi hui: jagah bhar gayi."); }
  };
  const cut = function (text, n) { return text.length > n ? text.slice(0, n) + "…" : text; };
  const TONE = "Tum AIRA ho, user ki dost. Seedhi aur natural baat karo. Spelling galat ho to bhi matlab samjho. Sawal ko jitni detail chahiye utni poori do, adhoora mat chhodo. Formal shabd, lambi bhoomika aur 'how can I assist you' mat bolo. User kuch yaad rakhne ko kahe to ek chhoti si haan kaafi hai.";
  const FOLLOW = /\b(iska|isko|isme|iske|uska|usko|usme|uske|ye|yeh|wo|woh|aur|phir|upar|pichh?la|pehle|it|its|this|that|these|those|more|continue|why|kyun|kyu|example|matlab)\b/i;
  const ABOUT_ME = /\b(my|me|mera|meri|mere|mujhe|main|mai|naam|name|birthday|yaad|remember|favou?rite|pasand)\b/i;
  const system = function (follow) {
    const c = chat();
    return "\n" + TONE + (window.AiraMemory ? window.AiraMemory.text() : "") +
      (c.persona ? "\nIs chat mein tumhara persona: " + c.persona : "") +
      (follow !== false && c.summary ? "\nPurani baaton ka saar:\n" + c.summary : "");
  };
  const recent = function () {
    return chat().msgs.slice(-8).map(function (m) {
      return { role: m.r === "u" ? "user" : "assistant", content: cut(m.t, 1500) };
    });
  };
  const reset = function () {
    fresh = true;
    turns = 0;
    if (window.AiraLiteRTLM && window.AiraLiteRTLM.reset) window.AiraLiteRTLM.reset(function () {}, function () {});
  };

  // 16 se zyada message hon to purane 8 ka saar banao
  async function compress(c) {
    if (c.msgs.length <= 16) return;
    const old = c.msgs.splice(0, 8);
    const text = old.map(function (m) { return (m.r === "u" ? "User: " : "AIRA: ") + cut(m.t, 400); }).join("\n");
    let summary = "";
    try {
      if (window.AiraApi && await window.AiraApi.enabled()) {
        summary = (await window.AiraApi.chat([{ role: "user", content:
          "Zaroori baatein 6 chhoti lines mein likho:\n" + c.summary + "\n" + text }])).text;
      }
    } catch (e) { summary = ""; }
    if (!summary) {
      summary = c.summary + old.filter(function (m) { return m.r === "u"; })
        .map(function (m) { return "\n- User ne pucha: " + cut(m.t, 100); }).join("");
    }
    c.summary = summary.slice(-900);
    save();
  }

  // Drive chuni ho to har chat ka folder: AIRA/my memory/<chat>/
  const onDrive = function () {
    try { return localStorage.getItem("airaStorage") === "drive" && !!window.AiraShell; } catch (e) { return false; }
  };
  const folder = function (name) { return name.replace(/[^\p{L}\p{M}\p{N} _-]/gu, "_"); };
  const encode = function (text) { return btoa(unescape(encodeURIComponent(text))); };
  const exec = function (command) {
    return new Promise(function (resolve, reject) {
      window.AiraShell.exec(command, "", function (r) { r.code === 0 ? resolve(r.output) : reject(r.output); }, reject);
    });
  };
  function upload(name) {
    const c = data.chats[name];
    if (!onDrive() || !c) return;
    const path = "gd:AIRA/my memory/" + folder(name);
    const readable = "Yaad:\n" + (c.facts || []).join("\n") + "\n\nSaar:\n" + c.summary + "\n\nBaatein:\n" +
      c.msgs.map(function (m) { return (m.r === "u" ? "User: " : "AIRA: ") + m.t; }).join("\n");
    const put = function (file, text) {
      return "echo " + encode(text) + " | base64 -d | rclone rcat '" + path + "/" + file + "'";
    };
    exec(put("memory.json", JSON.stringify(Object.assign({ name: name }, c))) + " && " + put("memory.txt", readable))
      .catch(function () { chip.textContent = data.active + " ⚠ Drive"; });
  }
  async function download() {
    if (!onDrive()) return;
    try {
      const list = await exec("rclone lsf --dirs-only 'gd:AIRA/my memory/'");
      let changed = false;
      for (const line of list.split("\n")) {
        const dir = folder(line.replace(/\/$/, "").trim());
        if (!dir) continue;
        const saved = JSON.parse(await exec("rclone cat 'gd:AIRA/my memory/" + dir + "/memory.json'"));
        const name = saved.name;
        delete saved.name;
        if (name && (!data.chats[name] || (saved.updated || 0) > (data.chats[name].updated || 0))) { data.chats[name] = saved; if (name === data.active) changed = true; }
      }
      save();
      if (changed && !send.disabled) { render(); reset(); }
    } catch (e) { /* internet na ho to phone wali copy */ }
  }

  function render() {
    box.innerHTML = base;
    chat().msgs.forEach(function (m) {
      const row = document.createElement("div");
      const p = document.createElement("p");
      p.textContent = m.t;
      if (m.r === "u") {
        row.className = "chat-message user-message";
        const inner = document.createElement("div");
        inner.className = "user-message-box";
        const arrow = document.createElement("span");
        arrow.className = "arrow";
        arrow.textContent = ">";
        inner.append(arrow, p);
        row.appendChild(inner);
      } else {
        row.className = "chat-message ai-message";
        const label = document.createElement("small");
        label.textContent = "AIRA";
        p.className = "ai-response-text";
        row.append(label, p);
        if (window.AiraFormatter) window.AiraFormatter.renderMarkdown(p, m.t);
        if (m.x && window.AiraFormatter) {
          window.AiraFormatter.renderImages(p, m.x.images);
          window.AiraFormatter.renderSources(p, m.x.results, 8);
        }
      }
      box.appendChild(row);
    });
    box.scrollTop = box.scrollHeight;
  }

  // Jawab poora hote hi (send button wapas chalu) baatcheet save karo
  let last = null;
  new MutationObserver(function () {
    if (send.disabled) return;
    const row = box.lastElementChild;
    const users = box.querySelectorAll(".user-message p");
    const user = users[users.length - 1];
    if (!row || row === last || !row.classList.contains("ai-message") || !user) return;
    const reply = row.querySelector(".ai-response-text");
    if (!reply) return;
    last = row;
    const c = chat();
    c.msgs.push({ r: "u", t: user.textContent }, { r: "a", t: reply.airaSource || reply.innerText, x: row.airaData });
    // Jagah bachane ke liye photos sirf haal ke messages mein
    c.msgs.slice(0, -10).forEach(function (m) { delete m.x; });
    c.updated = Date.now();
    save();
    const name = data.active;
    compress(c).then(function () { upload(name); });
    if (++turns >= 8) reset();
  }).observe(send, { attributes: true, attributeFilter: ["disabled"] });

  const chip = document.createElement("button");
  chip.className = "ace-chip";
  document.querySelector(".topbar").appendChild(chip);
  const label = function () { chip.textContent = data.active + " ▾"; };

  function open() {
    if (send.disabled) return;
    const back = document.createElement("div");
    back.className = "ws-sheet";
    back.innerHTML = "<div class='ws-sheet-body'><button class='ws-close'>✕</button><h3>Chats</h3><div class='ws-grid'></div>" +
      "<input class='ws-search' placeholder='Nayi chat ka naam' style='margin-top:12px'>" +
      "<h4>Is chat ka persona</h4><textarea class='ws-search' rows='3' placeholder='Jaise: tum mere physics teacher ho'></textarea>" +
      "<button class='ws-card' data-do='save'><b>Save</b></button> <button class='ws-card' data-do='delete'><b>Ye chat hatao</b></button></div>";
    const input = back.querySelector("input");
    const persona = back.querySelector("textarea");
    persona.value = chat().persona;
    Object.keys(data.chats).forEach(function (name) {
      const b = document.createElement("button");
      b.className = "ws-card";
      b.dataset.chat = name;
      b.textContent = (name === data.active ? "✓ " : "") + name;
      back.querySelector(".ws-grid").appendChild(b);
    });
    const go = function (name) {
      data.active = name;
      save();
      reset();
      render();
      label();
      back.remove();
    };
    back.onclick = function (event) {
      if (event.target === back || event.target.closest(".ws-close")) return back.remove();
      const picked = event.target.closest("[data-chat]");
      if (picked) return go(picked.dataset.chat);
      const action = event.target.closest("[data-do]");
      if (!action) return;
      if (action.dataset.do === "save") {
        const name = input.value.trim().slice(0, 30);
        if (name) {
          if (!Object.prototype.hasOwnProperty.call(data.chats, name)) data.chats[name] = blank();
          if (persona.value !== chat().persona) data.chats[name].persona = persona.value.trim();
          chat().updated = data.chats[name].updated = Date.now();
          go(name);
          return upload(name);
        }
        chat().persona = persona.value.trim();
        chat().updated = Date.now();
        go(data.active);
        return upload(data.active);
      }
      if (confirm("'" + data.active + "' chat hamesha ke liye hatayein?")) {
        if (onDrive()) exec("rclone purge 'gd:AIRA/my memory/" + folder(data.active) + "'").catch(function () {});
        delete data.chats[data.active];
        if (!Object.keys(data.chats).length) data.chats.General = blank();
        go(Object.keys(data.chats)[0]);
      }
    };
    document.body.appendChild(back);
  }
  chip.onclick = open;
  document.addEventListener("deviceready", download, false);
  label();
  render();

  window.AiraAce = {
    system: system,
    refresh: reset,
    hasHistory: function () { return chat().msgs.length > 0; },
    recent: recent,
    show: function (visible) { chip.hidden = !visible; },
    // Gemma ke liye: chat badalne ke baad pehle sawal ke saath context
    // Pakki yaad (facts) har sawal ke saath model ko di jayegi
    // Chhota model instructions ka hi jawab dene lagta hai, isliye sirf sawal bhejo.
    // Saath mein kuch tabhi, jab sawal ko uski zarurat ho
    prompt: function (value) {
      const extra = [];
      const facts = window.AiraMemory ? window.AiraMemory.facts().filter(function (f) { return f.indexOf(" = ") === -1; }) : [];
      if (facts.length && ABOUT_ME.test(value)) extra.push("About the user: " + facts.slice(-10).join("; "));
      if (chat().persona) extra.push("Act as: " + chat().persona);
      if (value.length < 90 && FOLLOW.test(value)) {
        const past = recent().slice(-2);
        if (past.length) extra.push("Earlier question: " + cut(past[0].content, 200) + "\nEarlier answer: " + cut(past[past.length - 1].content, 400));
      }
      return extra.length ? extra.join("\n") + "\n\n" + value : value;
    }
  };
})();
