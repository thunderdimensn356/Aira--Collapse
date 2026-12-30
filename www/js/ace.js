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
  const system = function () {
    const c = chat();
    return (c.persona ? "\nIs chat mein tumhara persona: " + c.persona : "") +
      (c.summary ? "\nPurani baaton ka saar:\n" + c.summary : "");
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
    c.msgs.push({ r: "u", t: user.textContent }, { r: "a", t: reply.innerText });
    save();
    compress(c);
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
          return go(name);
        }
        chat().persona = persona.value.trim();
        return go(data.active);
      }
      if (confirm("'" + data.active + "' chat hamesha ke liye hatayein?")) {
        delete data.chats[data.active];
        if (!Object.keys(data.chats).length) data.chats.General = blank();
        go(Object.keys(data.chats)[0]);
      }
    };
    document.body.appendChild(back);
  }
  chip.onclick = open;
  label();
  render();

  window.AiraAce = {
    system: system,
    recent: recent,
    show: function (visible) { chip.hidden = !visible; },
    // Gemma ke liye: chat badalne ke baad pehle sawal ke saath context
    prompt: function (value) {
      if (!fresh) return value;
      fresh = false;
      const past = recent().slice(-4).map(function (m) { return m.role + ": " + cut(m.content, 300); }).join("\n");
      const context = system() + (past ? "\nHaal ki baatein:\n" + past : "");
      return context ? context + "\n\nSawal: " + value : value;
    }
  };
})();
