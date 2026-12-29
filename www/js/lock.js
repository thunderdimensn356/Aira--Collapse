// App lock screen
(function () {
  const call = function (action, args) {
    return new Promise(function (resolve, reject) {
      cordova.exec(resolve, reject, "AiraShell", action, args || []);
    });
  };
  let screen = null;
  let enabled = false;
  let leftAt = 0;

  // mode "unlock": PIN ya fingerprint. mode "set": (purana), naya, dobara
  function show(mode, hasOld) {
    if (screen) screen.remove();
    const root = document.createElement("div");
    screen = root;
    root.className = "lk";
    root.innerHTML = "<div class='lk-logo'>A</div><h2></h2><p></p><div class='lk-dots'></div><div class='lk-pad'>" +
      [1, 2, 3, 4, 5, 6, 7, 8, 9, "◉", 0, "⌫"].map(function (k) { return "<button data-k='" + k + "'>" + k + "</button>"; }).join("") +
      "</div><button class='lk-skip' hidden>Baad mein</button>";
    document.body.appendChild(root);
    const title = root.querySelector("h2");
    const note = root.querySelector("p");
    const bio = root.querySelector("[data-k='◉']");
    const skip = root.querySelector(".lk-skip");
    let pin = "";
    let old = "";
    let first = "";
    let step = mode === "set" ? (hasOld ? "old" : "new") : "unlock";
    let busy = false;

    const titles = { unlock: "PIN daalo", old: "Purana PIN", new: "Naya 6 digit PIN", again: "PIN dobara daalo" };
    const draw = function () {
      title.textContent = titles[step];
      root.querySelector(".lk-dots").innerHTML = [0, 1, 2, 3, 4, 5].map(function (i) {
        return "<i class='" + (i < pin.length ? "on" : "") + "'></i>";
      }).join("");
    };
    const close = function () {
      root.remove();
      screen = null;
    };
    const problem = function (result) {
      note.textContent = result === "wrong" ? "Galat PIN." :
        result.indexOf("wait:") === 0 ? "Bahut galat koshish. " + result.slice(5) + " second ruko." : result;
    };
    const fingerprint = function () {
      call("lockBio").then(close, function (e) { note.textContent = String(e); });
    };
    if (mode === "set") {
      bio.style.visibility = "hidden";
      skip.hidden = false;
      skip.onclick = close;
    }

    async function full() {
      busy = true;
      const entered = pin;
      pin = "";
      try {
        if (step === "unlock") {
          const result = await call("lockCheck", [entered]);
          if (result === "ok") return close();
          problem(result);
        } else if (step === "old") {
          const result = await call("lockCheck", [entered]);
          if (result === "ok") { old = entered; step = "new"; note.textContent = ""; } else problem(result);
        } else if (step === "new") {
          first = entered;
          step = "again";
          note.textContent = "";
        } else if (entered !== first) {
          step = "new";
          note.textContent = "PIN match nahi hua.";
        } else {
          const result = await call("lockSet", [old, entered]);
          if (result === "ok") {
            enabled = true;
            return close();
          }
          problem(result);
        }
      } catch (e) {
        note.textContent = String(e);
      }
      busy = false;
      draw();
    }

    root.querySelector(".lk-pad").onclick = function (event) {
      const key = event.target.dataset.k;
      if (!key || busy) return;
      if (key === "◉") return fingerprint();
      if (key === "⌫") pin = pin.slice(0, -1);
      else if (pin.length < 6) pin += key;
      draw();
      if (pin.length === 6) full();
    };
    draw();
    if (mode === "unlock") fingerprint();
  }

  window.AiraLock = {
    change: function () {
      call("lockStatus").then(function (s) { show("set", s.set); }, function (e) { alert(String(e)); });
    }
  };

  document.addEventListener("deviceready", function () {
    call("lockStatus").then(function (status) {
      enabled = status.set;
      show(status.set ? "unlock" : "set", false);
    }, function () {});
    document.addEventListener("pause", function () { leftAt = Date.now(); }, false);
    // 30 second se zyada bahar rahe to dobara lock
    document.addEventListener("resume", function () {
      if (enabled && leftAt && Date.now() - leftAt > 30000 && !screen) show("unlock");
      leftAt = 0;
    }, false);
  }, false);
})();
