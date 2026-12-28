(function () {
  "use strict";

  var terminal = null;
  var fitAddon = null;
  var initialized = false;

  var C = {
    rst: "\x1b[0m",
    dim: "\x1b[38;2;138;144;155m",
    acc: "\x1b[38;2;47;75;255m",
    err: "\x1b[38;2;210;59;59m",
    bold: "\x1b[1m",
    user: "\x1b[48;2;20;22;26m\x1b[38;2;255;255;255m"
  };

  function printUser(text) {
    var width = terminal.cols || 80;

    String(text).split("\n").forEach(function (line) {
      var output = (" " + line + " ").padEnd(width - 1).slice(0, width - 1);
      terminal.writeln(C.user + output + C.rst);
    });

    terminal.writeln("");
  }

  function printAI(text) {
    terminal.writeln(
      C.acc + C.bold + "aira" + C.rst +
      C.dim + " ›" + C.rst + " " + text
    );
    terminal.writeln("");
  }

  function printTool(text) {
    terminal.writeln(C.dim + "  ⎿ " + text + C.rst);
  }

  function printError(text) {
    terminal.writeln(C.err + "  ✕ " + text + C.rst);
    terminal.writeln("");
  }

  function fit() {
    if (!terminal || !fitAddon) return;

    try {
      fitAddon.fit();
    } catch (error) {
      console.warn("[AIRA Terminal] Fit failed:", error);
    }
  }

  function handleCommand(value) {
    var text = value.trim();

    if (!text || !terminal) return;

    if (text.toLowerCase() === "/clear") {
      terminal.clear();
      printAI("AIRA ready. /help likho.");
      return;
    }

    if (history[history.length - 1] !== text) history.push(text);
    at = history.length;
    printUser((cwd.startsWith("/root") ? "~" + cwd.slice(5) : cwd) + " $ " + text);

    if (text.toLowerCase() === "/help") {
      printTool("/help  /clear  · shell: ls, cd, pwd, cat, mkdir, rm");
      terminal.writeln("");
      return;
    }

    if (/^\/(clear|help)\b/i.test(text)) {
      printError("Unknown command: " + text.split(/\s+/)[0]);
      return;
    }

    const link = window.AiraLinks && window.AiraLinks.handle(text);
    if (link) {
      link.then(function (reply) { terminal.writeln(reply); });
      return;
    }
    runShell(text);
  }

  var cwd = "";
  var busy = false;

  function runShell(text) {
    if (!window.AiraShell) {
      printError("Shell sirf APK ke andar chalta hai.");
      return;
    }
    if (busy) {
      printError("Pichli command abhi chal rahi hai.");
      return;
    }
    window.AiraShell.resize(terminal.cols, terminal.rows);
    setBusy(true);
    // simple ls ko rangeen banao
    var command = /^ls\b[^|>;&]*$/.test(text) ? text.replace(/^ls/, "ls --color=always -C") : text;
    window.AiraShell.stream(command, cwd, function (result) {
      if (typeof result.chunk === "string") {
        terminal.write(result.chunk);
        return;
      }
      setBusy(false);
      cwd = result.cwd;
      if (result.output) terminal.writeln(result.output.replace(/\n$/, ""));
      if (result.code !== 0) printError("exit " + result.code);
      else terminal.writeln("");
    }, function (message) {
      setBusy(false);
      printError(String(message));
    });
  }

  var history = [];
  var at = 0;

  function setBusy(value) {
    busy = value;
    var keys = document.getElementById("airaTerminalKeys");
    if (keys) keys.hidden = !value;
    // Program chalte waqt terminal par seedha type kar sakte hain
    terminal.options.disableStdin = !value;
    requestAnimationFrame(fit);
  }

  function recall(step) {
    var input = document.getElementById("airaTerminalInput");
    at = Math.max(0, Math.min(history.length, at + step));
    input.value = history[at] || "";
    input.focus();
  }

  function initialize() {
    if (initialized) return true;

    var viewport = document.getElementById("airaTerminalViewport");
    var input = document.getElementById("airaTerminalInput");
    var send = document.getElementById("airaTerminalSend");

    if (!viewport || !input || !send) return false;

    if (!window.Terminal || !window.FitAddon) {
      viewport.textContent = "Terminal assets could not be loaded.";
      return false;
    }

    terminal = new window.Terminal({
      theme: {
        background: "#FBFBFC",
        foreground: "#14161A",
        cursor: "#2F4BFF",
        cursorAccent: "#FBFBFC",
        selectionBackground: "rgba(47,75,255,.18)",
        black: "#14161A",
        red: "#D23B3B",
        green: "#1E8E5A",
        yellow: "#C27A00",
        blue: "#2F4BFF",
        magenta: "#8A3FD1",
        cyan: "#0C8FA3",
        white: "#8A909B",
        brightBlack: "#8A909B",
        brightWhite: "#FFFFFF"
      },
      fontFamily: "'JetBrains Mono','Roboto Mono',ui-monospace,Menlo,Consolas,monospace",
      fontSize: 13,
      lineHeight: 1.45,
      letterSpacing: 0,
      cursorBlink: true,
      cursorStyle: "bar",
      scrollback: 5000,
      convertEol: true,
      disableStdin: true
    });

    fitAddon = new window.FitAddon.FitAddon();

    terminal.loadAddon(fitAddon);
    terminal.open(viewport);
    fit();

    terminal.writeln(C.dim + "AIRA ready. /help likho." + C.rst);
    terminal.writeln("");

    function sendCommand() {
      var value = input.value;
      input.value = "";
      if (busy) {
        window.AiraShell.input(value + "\r");
        return;
      }
      handleCommand(value);
      input.focus();
    }

    send.addEventListener("click", sendCommand);
    terminal.onData(function (data) {
      if (busy) window.AiraShell.input(data);
    });

    var KEYS = {
      esc: "\x1b", tab: "\t", enter: "\r", up: "\x1b[A", down: "\x1b[B",
      right: "\x1b[C", left: "\x1b[D", c: "\x03", d: "\x04", o: "\x0f", x: "\x18"
    };
    var keys = document.getElementById("airaTerminalKeys");
    // Button dabane par keyboard band na ho
    keys.addEventListener("pointerdown", function (event) { event.preventDefault(); });
    keys.addEventListener("click", function (event) {
      var key = event.target.getAttribute("data-key");
      if (!key) return;
      if (key === "stop") window.AiraShell.stop();
      else window.AiraShell.input(KEYS[key]);
    });
    document.getElementById("airaTerminalUp").addEventListener("click", function () {
      recall(-1);
    });

    input.addEventListener("keydown", function (event) {
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        recall(event.key === "ArrowUp" ? -1 : 1);
      }
      if (event.key === "Enter") {
        event.preventDefault();
        sendCommand();
      }
    });

    initialized = true;
    return true;
  }

  function activate() {
    if (!initialize()) return;

    requestAnimationFrame(function () {
      fit();

      var input = document.getElementById("airaTerminalInput");
      if (input) input.focus();
    });
  }

  function clear() {
    if (!terminal) return;

    terminal.clear();
    printAI("AIRA ready. /help likho.");
  }

  window.AiraTerminalUI = {
    activate: activate,
    fit: fit,
    clear: clear
  };

  window.addEventListener("resize", fit);
})();
