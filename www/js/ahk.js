// A-h-k: desktop jaisi jagah. Area khincho -> app chuno -> tile ban jayegi
(function () {
  const call = function (action, args) {
    return new Promise(function (resolve, reject) {
      if (!window.cordova) return reject("Sirf APK mein chalta hai.");
      cordova.exec(resolve, reject, "AiraShell", action, args || []);
    });
  };
  const load = function () {
    try { return JSON.parse(localStorage.getItem("airaAhk")) || []; } catch (e) { return []; }
  };
  const make = function (tag, cls, text) {
    const node = document.createElement(tag);
    node.className = cls;
    if (text) node.textContent = text;
    return node;
  };

  function open() {
    let tiles = load();
    const root = make("div", "ahk");
    const bar = make("div", "ahk-bar");
    const desk = make("div", "ahk-desk");
    const close = make("button", "", "✕");
    close.onclick = function () { root.remove(); };
    const link = make("button", "", "◎ Link");
    link.onclick = function () { call("pick").catch(function (e) { alert(String(e)); }); };
    bar.append(make("b", "", "AUE"), make("small", "", "Ungli se area khincho"), link, close);
    // Cursor aur touchpad: ungli khiskao = cursor chale, halka tap = click
    const cursor = make("div", "ahk-cursor");
    cursor.innerHTML = "<svg viewBox='0 0 24 24'><path d='M4 2l16 11-7 1 4 7-3 1-4-7-6 5z'/></svg>";
    const pad = make("div", "ahk-pad", "Touchpad: khiskao, click ke liye tap");
    root.append(bar, desk, pad, cursor);
    document.body.appendChild(root);

    let cx = window.innerWidth / 2;
    let cy = window.innerHeight / 3;
    const moveCursor = function (dx, dy) {
      cx = Math.max(0, Math.min(window.innerWidth - 2, cx + dx));
      cy = Math.max(0, Math.min(window.innerHeight - 2, cy + dy));
      cursor.style.transform = "translate(" + cx + "px," + cy + "px)";
    };
    moveCursor(0, 0);
    pad.onpointerdown = function (down) {
      let x = down.clientX;
      let y = down.clientY;
      let travelled = 0;
      pad.setPointerCapture(down.pointerId);
      pad.onpointermove = function (move) {
        const dx = move.clientX - x;
        const dy = move.clientY - y;
        x = move.clientX;
        y = move.clientY;
        travelled += Math.abs(dx) + Math.abs(dy);
        moveCursor(dx * 1.8, dy * 1.8);
      };
      pad.onpointerup = function () {
        pad.onpointermove = pad.onpointerup = null;
        if (travelled > 10) return;
        const target = document.elementFromPoint(cx, cy);
        const button = target && target.closest("button, input");
        if (!button || !root.contains(button)) return;
        if (button.tagName === "INPUT") button.focus();
        else button.click();
      };
    };

    const save = function () {
      try { localStorage.setItem("airaAhk", JSON.stringify(tiles)); } catch (e) { alert("Save nahi hua."); }
    };
    const place = function (node, t) {
      node.style.left = t.x + "px";
      node.style.top = t.y + "px";
      node.style.width = t.w + "px";
      node.style.height = t.h + "px";
    };

    function tile(t) {
      const node = make("div", "ahk-tile");
      const head = make("div", "ahk-head", t.label);
      const remove = make("button", "", "✕");
      const body = make("button", "ahk-open", t.label.charAt(0).toUpperCase());
      head.appendChild(remove);
      node.append(head, body);
      place(node, t);
      remove.onclick = function () {
        tiles = tiles.filter(function (x) { return x !== t; });
        node.remove();
        save();
      };
      body.onclick = function () {
        const r = node.getBoundingClientRect();
        call("launch", [t.pkg, r.left, r.top, r.right, r.bottom]).catch(function (e) { alert(String(e)); });
      };
      // Upar wali patti pakad kar khiskao
      head.onpointerdown = function (down) {
        if (down.target === remove) return;
        const x = t.x;
        const y = t.y;
        head.setPointerCapture(down.pointerId);
        head.onpointermove = function (move) {
          t.x = Math.max(0, Math.min(desk.clientWidth - t.w, x + move.clientX - down.clientX));
          t.y = Math.max(0, Math.min(desk.clientHeight - t.h, y + move.clientY - down.clientY));
          place(node, t);
        };
        head.onpointerup = head.onpointercancel = function () {
          head.onpointermove = null;
          save();
        };
      };
      desk.appendChild(node);
    }

    function pick(area) {
      call("apps").then(function (apps) {
        const list = make("div", "ahk-list");
        const search = make("input", "");
        search.placeholder = "App dhundo";
        const items = make("div", "");
        const cancel = make("button", "", "Cancel");
        cancel.onclick = function () { list.remove(); };
        const draw = function () {
          items.innerHTML = "";
          apps.filter(function (a) { return a.label.toLowerCase().includes(search.value.toLowerCase()); })
            .forEach(function (a) {
              const row = make("button", "ahk-row", a.label);
              row.onclick = function () {
                const t = Object.assign({ pkg: a.pkg, label: a.label }, area);
                tiles.push(t);
                tile(t);
                save();
                list.remove();
              };
              items.appendChild(row);
            });
        };
        search.oninput = draw;
        draw();
        list.append(cancel, search, items);
        root.appendChild(list);
      }, function (e) { alert(String(e)); });
    }

    desk.onpointerdown = function (down) {
      if (down.target !== desk) return;
      const base = desk.getBoundingClientRect();
      const x = down.clientX - base.left;
      const y = down.clientY - base.top;
      const box = make("div", "ahk-select");
      let area = null;
      desk.appendChild(box);
      desk.setPointerCapture(down.pointerId);
      desk.onpointermove = function (move) {
        const mx = Math.max(0, Math.min(base.width, move.clientX - base.left));
        const my = Math.max(0, Math.min(base.height, move.clientY - base.top));
        area = { x: Math.min(x, mx), y: Math.min(y, my), w: Math.abs(mx - x), h: Math.abs(my - y) };
        place(box, area);
      };
      desk.onpointerup = desk.onpointercancel = function () {
        desk.onpointermove = desk.onpointerup = desk.onpointercancel = null;
        box.remove();
        if (area && area.w >= 90 && area.h >= 90) pick(area);
      };
    };

    tiles.forEach(tile);
  }

  window.AiraAhk = { open: open };
})();
