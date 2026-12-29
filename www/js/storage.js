// Pehli baar: storage phone ya Drive. Drive mein rclone AIRA khud chalati hai.
(function () {
  const WRAPPER = [
    "_rel() { case \"$PWD\" in /root/drive) echo ;; /root/drive/*) echo \"${PWD#/root/drive/}/\" ;; *) return 1 ;; esac; }",
    "ls() { if [ $# -eq 0 ] && r=$(_rel); then rclone lsf \"gd:AIRA/$r\"; else command ls \"$@\"; fi; }",
    "cat() { if [ $# -eq 1 ] && [ ! -e \"$1\" ] && r=$(_rel); then rclone cat \"gd:AIRA/$r$1\"; else command cat \"$@\"; fi; }",
    "mkdir() { command mkdir \"$@\" && if r=$(_rel); then for d in \"$@\"; do case \"$d\" in -*|/*) ;; *) rclone mkdir \"gd:AIRA/$r$d\" ;; esac; done; fi; }",
    "get() { r=$(_rel) || { echo 'get sirf ~/drive mein'; return 1; }; rclone copy \"gd:AIRA/$r$1\" /root/phone && echo \"Phone par: ~/phone/$1\"; }",
    "drive_sync() { [ -n \"$(find /root/drive -type f 2>/dev/null | head -n 1)\" ] && rclone move /root/drive gd:AIRA; return 0; }"
  ].join("\n");

  const stream = function (command, onText) {
    return new Promise(function (resolve, reject) {
      window.AiraShell.stream(command, "", function (data) {
        if (data.chunk) return onText(data.chunk);
        if (data.output) onText(data.output);
        data.code === 0 ? resolve() : reject("Command fail hui (exit " + data.code + ")");
      }, reject);
    });
  };
  const save = function (value) {
    try { localStorage.setItem("airaStorage", value); } catch (e) { /* agli baar dobara poochenge */ }
  };

  async function connect(id, secret, log) {
    let opened = false;
    const show = function (text) {
      const url = text.match(/http:\/\/127\.0\.0\.1:\d+\/auth\?state=[\w-]+/);
      if (url && !opened) {
        opened = true;
        log("Browser mein Google account se Allow karo…");
        cordova.exec(function () {}, function (e) { log(String(e)); }, "AiraShell", "tab", [url[0]]);
        log(url[0]);
      }
    };
    log("Linux tayyar kar rahi hoon…");
    await stream("alpine install", function () {});
    log("Drive ka saaman laa rahi hoon…");
    await stream("command -v rclone >/dev/null || apk add rclone", function () {});
    await stream("rclone lsf gd: >/dev/null 2>&1 || rclone config create gd drive client_id=" + id + " client_secret=" + secret + " scope=drive.file", show);
    await stream("rclone mkdir gd:AIRA && mkdir -p /root/drive && cat > /root/.aira-drive.sh <<'AIRAEND'\n" +
      WRAPPER + "\nAIRAEND", function () {});
  }

  function open() {
    const box = document.createElement("div");
    box.className = "ws-sheet";
    box.innerHTML = "<div class='ws-sheet-body'><button class='ws-close'>✕</button><h3>Files kahan rakhein?</h3><div class='ws-grid'>" +
      "<button class='ws-card' data-pick='phone'><b>Phone storage</b><small>Tez, offline, phone ki jagah lagegi</small></button>" +
      "<button class='ws-card' data-pick='drive'><b>Google Drive</b><small>Phone ki jagah bachegi, internet chahiye</small></button></div>" +
      "<div id='stForm' hidden><input class='ws-search' id='stId' placeholder='Google client ID' autocapitalize='none'>" +
      "<input class='ws-search' id='stSecret' type='password' placeholder='Client secret'>" +
      "<button class='ws-card' data-pick='connect'><b>Drive jodo</b></button></div><pre id='stLog' style='white-space:pre-wrap'></pre></div>";
    document.body.appendChild(box);
    const $ = function (id) { return box.querySelector("#" + id); };
    const log = function (text) { $("stLog").textContent += text + "\n"; };
    let busy = false;

    box.onclick = async function (event) {
      if (event.target.closest(".ws-close")) return box.remove();
      const button = event.target.closest("[data-pick]");
      if (!button || busy) return;
      const pick = button.dataset.pick;
      if (pick === "drive") { $("stForm").hidden = false; return; }
      if (!window.AiraShell) return log("Sirf APK mein chalta hai.");
      if (pick === "phone") {
        save("phone");
        window.AiraShell.exec("rm -f /root/.aira-drive.sh", "", function () {}, function () {});
        return box.remove();
      }
      const id = $("stId").value.trim();
      const secret = $("stSecret").value.trim();
      if (!/^[\w.-]+$/.test(id) || !/^[\w-]+$/.test(secret)) return log("Client ID aur secret sahi se daalo.");
      busy = true;
      try {
        await connect(id, secret, log);
        save("drive");
        log("Drive jud gayi. Terminal mein: cd ~/drive");
        box.querySelector(".ws-close").scrollIntoView();
        setTimeout(function () { box.remove(); }, 4000);
      } catch (error) {
        log(String(error));
      }
      busy = false;
    };
  }

  window.AiraStorage = { open: open };
  document.addEventListener("deviceready", function () {
    let chosen = null;
    try { chosen = localStorage.getItem("airaStorage"); } catch (e) { return; }
    if (!chosen) open();
  }, false);
})();
