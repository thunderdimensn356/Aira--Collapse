// API settings screen aur chat helper
(function () {
  const names = { gemini: "Gemini", openai: "OpenAI", xai: "xAI" };
  const call = function (action, args) {
    return new Promise(function (resolve, reject) {
      if (!window.cordova || !window.AiraShell) return reject("API sirf APK mein chalti hai.");
      cordova.exec(resolve, reject, "AiraShell", action, args || []);
    });
  };

  function open() {
    call("apiConfig").then(function (config) {
      const box = document.createElement("div");
      box.style.cssText = "position:fixed;inset:0;z-index:100;overflow:auto;background:#fff;color:#14161a;" +
        "padding:calc(env(safe-area-inset-top,0px) + 40px) 16px 40px;font:14px system-ui,sans-serif";
      const field = "display:block;width:100%;box-sizing:border-box;margin:6px 0;padding:10px;" +
        "border:1px solid #d9dce2;border-radius:10px;font:inherit";
      const button = "margin:6px 8px 6px 0;padding:10px 14px;border:0;border-radius:10px;background:#14161a;color:#fff";
      box.innerHTML = "<h3>API settings</h3>" +
        "<label><input type='checkbox' id='apiOn'> Chat aur ball ke liye API use karo</label>" +
        "<p>Pehle kaunsa:</p><select id='apiFirst' style='" + field + "'></select>" +
        Object.keys(names).map(function (n) {
          return "<h4>" + names[n] + (config.providers[n].hasKey ? " ✓ key saved" : "") + "</h4>" +
            "<input type='password' autocomplete='off' id='key-" + n + "' placeholder='API key' style='" + field + "'>" +
            "<input id='models-" + n + "' autocapitalize='none' placeholder='model1, model2' style='" + field + "'>" +
            "<button data-list='" + n + "' style='" + button + "'>Models dekho</button>" +
            "<button data-remove='" + n + "' style='" + button + "'>Key hatao</button>";
        }).join("") +
        "<pre id='apiInfo' style='white-space:pre-wrap'></pre>" +
        "<button id='apiSave' style='" + button + "'>Save</button>" +
        "<button id='apiClose' style='" + button + "'>Band karo</button>";
      document.body.appendChild(box);

      const $ = function (id) { return box.querySelector("#" + id); };
      Object.keys(names).forEach(function (n) {
        $("apiFirst").add(new Option(names[n], n));
        $("models-" + n).value = config.providers[n].models;
      });
      $("apiFirst").value = config.first;
      $("apiOn").checked = config.enabled;

      const removed = {};
      const save = function () {
        const providers = {};
        Object.keys(names).forEach(function (n) {
          providers[n] = { key: $("key-" + n).value, models: $("models-" + n).value, remove: !!removed[n] };
        });
        return call("apiSave", [{ enabled: $("apiOn").checked, first: $("apiFirst").value, providers: providers }]);
      };
      const info = function (text) {
        $("apiInfo").textContent = String(text);
        $("apiInfo").scrollIntoView();
      };

      box.addEventListener("click", function (event) {
        const t = event.target;
        if (t.id === "apiClose") box.remove();
        if (t.id === "apiSave") save().then(function () { box.remove(); }, info);
        if (t.dataset.remove) {
          removed[t.dataset.remove] = true;
          info("Save dabane par key hat jayegi.");
        }
        if (t.dataset.list) {
          info("La rahi hoon…");
          save().then(function () { return call("apiModels", [t.dataset.list]); }).then(info, info);
        }
      });
    }, function (error) { alert(String(error)); });
  }

  window.AiraApi = {
    open: open,
    enabled: function () {
      return call("apiConfig").then(function (c) { return c.enabled; }, function () { return false; });
    },
    chat: function (messages) { return call("apiChat", [messages]); }
  };
})();
