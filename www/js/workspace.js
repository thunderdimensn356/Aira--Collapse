(function () {
  const root = document.createElement("section");
  root.className = "ws";
  root.hidden = true;
  const icon = function (d) { return "<svg viewBox='0 0 24 24'><path d='" + d + "'/></svg>"; };
  const bar = document.createElement("div");
  bar.className = "ws-actions";
  bar.hidden = true;
  bar.innerHTML = "<button data-do='area' aria-label='Area chuno'>" + icon("M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4") + "</button>" +
    "<button data-do='owner' aria-label='AIRA tools'>" + icon("M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z") + "</button>" +
    "<button data-do='store' aria-label='Sab tools'>" + icon("M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z") + "</button>";
  document.querySelector(".topbar").appendChild(bar);
  document.getElementById("mainContent").appendChild(root);

  // AIRA ke apne (owner) tools. action null matlab abhi bana nahi
  const OWNER = [
    ["area", "Area samjho", "Screen ka hissa chuno"],
    ["api", "API settings", "Models aur keys"],
    ["terminal", "Terminal", "Code likho aur chalao"],
    ["image", "AIRA Studio", "Photo banao"],
    ["ahk", "AUE", "AIRA Unified Environment"],
    ["colab", "Colab", "Notebook kholo"],
    [null, "Voice studio", "Jaldi aayega"]
  ];

  const exec = function (command) {
    return new Promise(function (resolve, reject) {
      if (!window.AiraShell) return reject("Sirf APK mein chalta hai.");
      window.AiraShell.exec(command, "", resolve, reject);
    });
  };
  const uses = function () {
    try { return JSON.parse(localStorage.getItem("airaUses")) || {}; } catch (e) { return {}; }
  };
  const used = function (name) {
    const all = uses();
    all[name] = (all[name] || 0) + 1;
    try { localStorage.setItem("airaUses", JSON.stringify(all)); } catch (e) { /* ginti zaruri nahi */ }
  };

  const el = function (tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  };
  const card = function (title, note, onTap) {
    const node = el("button", "ws-card");
    node.append(el("span", "ws-badge", title.charAt(0).toUpperCase()), el("b", "", title), el("small", "", note));
    if (onTap) node.onclick = onTap; else node.disabled = true;
    return node;
  };

  function sheet(title, fill) {
    const back = el("div", "ws-sheet");
    const body = el("div", "ws-sheet-body");
    const close = el("button", "ws-close", "✕");
    close.onclick = function () { back.remove(); };
    back.onclick = function (e) { if (e.target === back) back.remove(); };
    body.append(close, el("h3", "", title));
    fill(body, back);
    back.appendChild(body);
    document.body.appendChild(back);
  }

  const openTab = function (url) {
    cordova.exec(function () {}, function (error) { alert(String(error)); }, "AiraShell", "tab", [url]);
  };
  const HOME = "https://colab.research.google.com/";

  function imageCreator() {
    let link = "";
    try { link = localStorage.getItem("airaColab") || ""; } catch (e) { /* link na ho to home */ }
    sheet("Colab", function (body, back) {
      const input = el("input", "ws-search");
      input.placeholder = "Apni Colab notebook ka link";
      input.value = link;
      const open = card("Colab kholo", "AIRA ke andar", function () {
        const url = input.value.trim() || HOME;
        if (!/^https:\/\/colab\.(research\.)?google\.com\//.test(url)) return alert("Sirf Colab ka link daalo.");
        try { localStorage.setItem("airaColab", input.value.trim()); } catch (e) { /* agli baar dobara daalna */ }
        back.remove();
        openTab(url);
      });
      body.append(input, open);
    });
  }

  function ownerAction(id) {
    used(id);
    if (id === "image") window.AiraStudio.open();
    if (id === "colab") imageCreator();
    if (id === "ahk") window.AiraAhk.open();
    if (id === "api") window.AiraApi.open();
    if (id === "terminal") document.querySelector("[data-view='Terminal']").click();
    if (id === "area") {
      cordova.exec(function () {}, function (error) { alert(String(error)); }, "AiraShell", "area", []);
    }
  }

  function ownerGrid(close) {
    const grid = el("div", "ws-grid");
    OWNER.forEach(function (t) {
      grid.appendChild(card(t[1], t[2], t[0] && function () { close(); ownerAction(t[0]); }));
    });
    return grid;
  }

  // User ka tool sandbox mein chalta hai, app ke andar haath nahi daal sakta
  async function openTool(name) {
    used("tool:" + name);
    const result = await exec("cat /root/workspace/" + name + "/index.html");
    const view = el("div", "ws-run");
    const head = el("div", "ws-run-head");
    const close = el("button", "ws-close", "✕");
    close.onclick = function () { view.remove(); };
    head.append(el("b", "", name), close);
    const frame = el("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.srcdoc = result.output;
    view.append(head, frame);
    document.body.appendChild(view);
  }

  async function myTools() {
    const result = await exec("for d in /root/workspace/*/; do [ -f \"$d/index.html\" ] && basename \"$d\"; done; true");
    return result.output.split("\n").filter(function (n) { return /^[\w-]+$/.test(n); });
  }

  async function demo() {
    await exec("mkdir -p /root/workspace/counter && echo '<body style=\"font:20px sans-serif;text-align:center\"><h1 id=n>0</h1>" +
      "<button onclick=\"n.textContent=+n.textContent+1\" style=\"font-size:24px;padding:12px 32px\">+1</button></body>' > /root/workspace/counter/index.html");
    render();
  }

  async function render() {
    root.innerHTML = "";
    root.append(el("h2", "", "Mera workspace"), el("p", "ws-hint", "Tumhare banaye tools yahan dikhte hain."));
    const search = el("input", "ws-search");
    search.placeholder = "Tool dhundo";
    const grid = el("div", "ws-grid");
    root.append(search, grid);
    let names = [];
    try { names = await myTools(); } catch (e) { root.appendChild(el("p", "ws-hint", String(e))); }
    const draw = function () {
      grid.innerHTML = "";
      names.filter(function (n) { return n.includes(search.value.toLowerCase()); }).forEach(function (n) {
        grid.appendChild(card(n, "Mera tool", function () { openTool(n); }));
      });
      grid.appendChild(card("+ Naya", "Sample tool banao", demo));
    };
    search.oninput = draw;
    draw();
  }

  bar.onclick = function (event) {
    const button = event.target.closest("[data-do]");
    if (!button) return;
    const what = button.dataset.do;
    if (what === "area") ownerAction("area");
    if (what === "owner") {
      sheet("AIRA ke tools", function (body, back) { body.appendChild(ownerGrid(function () { back.remove(); })); });
    }
    if (what === "store") {
      sheet("Tools", function (body, back) {
        const count = uses();
        const top = OWNER.filter(function (t) { return t[0] && count[t[0]]; })
          .sort(function (a, b) { return count[b[0]] - count[a[0]]; }).slice(0, 4);
        body.appendChild(el("h4", "", "Zyada use kiye"));
        const grid = el("div", "ws-grid");
        top.forEach(function (t) {
          grid.appendChild(card(t[1], count[t[0]] + " baar", function () { back.remove(); ownerAction(t[0]); }));
        });
        body.appendChild(top.length ? grid : el("p", "ws-hint", "Abhi kuch use nahi kiya."));
        body.append(el("h4", "", "Free"), ownerGrid(function () { back.remove(); }),
          el("h4", "", "Premium"), el("p", "ws-hint", "Jaldi aayega."));
      });
    }
  };

  window.AiraWorkspace = {
    toggle: function (show) {
      root.hidden = !show;
      bar.hidden = !show;
      if (show) render();
    }
  };
})();
