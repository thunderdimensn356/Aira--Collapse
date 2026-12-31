// Settings: ball chat kaisa dikhe
(function () {
  const style = function (value) {
    return new Promise(function (resolve, reject) {
      if (!window.cordova) return reject("Sirf APK mein chalta hai.");
      cordova.exec(resolve, reject, "AiraShell", "ballStyle", value ? [value] : []);
    });
  };

  const capture = function (on) {
    return new Promise(function (resolve, reject) {
      cordova.exec(resolve, reject, "AiraShell", "captureBlock", on === undefined ? [] : [on]);
    });
  };

  function open() {
    style().then(function (now) {
      const back = document.createElement("div");
      back.className = "ws-sheet";
      back.innerHTML = "<div class='ws-sheet-body'><button class='ws-close'>✕</button><h3>Settings</h3><h4>Ball chat</h4>" +
        "<div class='ws-grid'>" +
        "<button class='ws-card' data-style='card'><b>Chhota card</b><small>Ball ke bagal mein</small></button>" +
        "<button class='ws-card' data-style='sheet'><b>Neeche wali sheet</b><small>Neeche se upar slide</small></button>" +
        "</div><h4>Security</h4><button class='ws-card' data-lock='1'><b>App lock PIN</b></button><h4>Storage</h4><button class='ws-card' data-storage='1'><b>Phone ya Drive badlo</b></button>" +
        "<h4>General · Restrictions</h4><button class='ws-card' data-capture='1'><b>Screenshot aur recording rok</b><small>...</small></button></div>";
      const mark = function (value) {
        back.querySelectorAll("[data-style]").forEach(function (b) {
          b.style.borderColor = b.dataset.style === value ? "#2f4bff" : "";
          b.style.borderWidth = b.dataset.style === value ? "2px" : "";
        });
      };
      const toggle = back.querySelector("[data-capture]");
      let blocked = null;
      const shown = function (state) {
        blocked = state === "on";
        toggle.querySelector("small").textContent = blocked
          ? "ON: screenshot band, recording black"
          : "OFF: screenshot aur recording chalegi";
        toggle.style.borderColor = blocked ? "" : "#12a150";
      };
      capture().then(shown, function (e) { toggle.querySelector("small").textContent = String(e); });

      back.onclick = function (event) {
        if (event.target.closest("[data-capture]")) {
          if (blocked !== null) capture(!blocked).then(shown, function (e) { alert(String(e)); });
          return;
        }
        if (event.target === back || event.target.closest(".ws-close")) return back.remove();
        if (event.target.closest("[data-lock]")) { back.remove(); return window.AiraLock.change(); }
        if (event.target.closest("[data-storage]")) { back.remove(); return window.AiraStorage.open(); }
        const chosen = event.target.closest("[data-style]");
        if (chosen) style(chosen.dataset.style).then(mark);
      };
      document.body.appendChild(back);
      mark(now);
    }, function (error) { alert(String(error)); });
  }

  window.AiraSettings = { open: open };
})();
