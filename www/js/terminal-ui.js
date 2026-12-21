(function () {
  "use strict";

  var terminal = null;
  var fitAddon = null;
  var initialized = false;

  var C = {
    rst: "\x1b[0m",
    dim: "\x1b[38;2;138;144;155m",
    acc: "\x1b[38;2;47;75;255m",
    ok: "\x1b[38;2;30;142;90m",
    err: "\x1b[38;2;210;59;59m",
    warn: "\x1b[38;2;194;122;0m",
    bold: "\x1b[1m",
    user: "\x1b[48;2;20;22;26m\x1b[38;2;255;255;255m"
  };

  function printUser(text) {
    var lines = String(text).split("\n");

    lines.forEach(function (line) {
      terminal.writeln(C.user + " " + line + " " + C.rst);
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
      printAI("AIRA terminal ready.");
      return;
    }

    printUser(text);

    if (text.toLowerCase() === "/help") {
      printTool("/help   Show available commands");
      printTool("/clear  Clear terminal output");
      printTool("Native command execution is not connected.");
      terminal.writeln("");
      return;
    }

    if (text.startsWith("/")) {
      printError("Unknown command: " + text.split(/\s+/)[0]);
      return;
    }

    printTool("BACKEND OFFLINE · Command not executed.");
    terminal.writeln("");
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
      fontFamily: "'JetBrains Mono','Roboto Mono',monospace",
      fontSize: 13,
      lineHeight: 1.45,
      letterSpacing: 0,
      cursorBlink: false,
      cursorStyle: "bar",
      scrollback: 5000,
      convertEol: true,
      disableStdin: true
    });

    fitAddon = new window.FitAddon.FitAddon();

    terminal.loadAddon(fitAddon);
    terminal.open(viewport);

    printAI("AIRA ready.");
    printTool("Interface initialized.");
    printTool("Native execution backend is not connected.");
    terminal.writeln("");

    function sendCommand() {
      var value = input.value;
      input.value = "";
      handleCommand(value);
      input.focus();
    }

    send.addEventListener("click", sendCommand);

    input.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        sendCommand();
      }
    });

    initialized = true;
    fit();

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
    printAI("AIRA terminal ready.");
  }

  window.AiraTerminalUI = {
    activate: activate,
    fit: fit,
    clear: clear
  };

  window.addEventListener("resize", fit);
  document.addEventListener("DOMContentLoaded", initialize);
})();
