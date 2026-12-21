(function () {
  "use strict";

  var terminal = null;
  var fitAddon = null;
  var initialized = false;

  function writePrompt() {
    terminal.write("\r\n\x1b[36maira\x1b[0m:\x1b[90m~\x1b[0m$ ");
  }

  function initialize() {
    if (initialized) return true;

    var viewport = document.getElementById("airaTerminalViewport");

    if (!viewport) return false;

    if (!window.Terminal || !window.FitAddon) {
      viewport.textContent = "Terminal assets could not be loaded.";
      return false;
    }

    terminal = new window.Terminal({
      cursorBlink: true,
      cursorStyle: "block",
      fontSize: 13,
      lineHeight: 1.35,
      scrollback: 2000,
      convertEol: true,
      theme: {
        background: "#0b0e11",
        foreground: "#d7e0e8",
        cursor: "#e6edf3",
        cursorAccent: "#0b0e11",
        selectionBackground: "#34495e",
        black: "#161b22",
        red: "#ff6b6b",
        green: "#62d995",
        yellow: "#e5c07b",
        blue: "#61afef",
        magenta: "#c678dd",
        cyan: "#56b6c2",
        white: "#d7e0e8"
      }
    });

    fitAddon = new window.FitAddon.FitAddon();

    terminal.loadAddon(fitAddon);
    terminal.open(viewport);

    terminal.writeln("\x1b[36mAIRA TERMINAL\x1b[0m");
    terminal.writeln("\x1b[90mInterface initialized.\x1b[0m");
    terminal.writeln("\x1b[33mNative execution backend is not connected.\x1b[0m");
    terminal.writeln("\x1b[90mCommands will not be executed in this stage.\x1b[0m");
    writePrompt();

    var inputBuffer = "";

    terminal.onData(function (data) {
      for (var i = 0; i < data.length; i++) {
        var char = data[i];
        var code = char.charCodeAt(0);

        if (code === 13) {
          terminal.write("\r\n");
          if (inputBuffer.trim()) {
            terminal.writeln("\x1b[33m[BACKEND OFFLINE] Command not executed.\x1b[0m");
          }
          inputBuffer = "";
          writePrompt();
        } else if (code === 127 || code === 8) {
          if (inputBuffer.length > 0) {
            inputBuffer = inputBuffer.slice(0, -1);
            terminal.write("\b \b");
          }
        } else if (code === 3) {
          inputBuffer = "";
          terminal.write("^C");
          writePrompt();
        } else if (code >= 32 && code !== 127) {
          inputBuffer += char;
          terminal.write(char);
        }
      }
    });

    initialized = true;
    fit();

    return true;
  }

  function fit() {
    if (!terminal || !fitAddon) return;

    try {
      fitAddon.fit();
    } catch (error) {
      console.warn("[AIRA Terminal] Fit failed:", error);
    }
  }

  function activate() {
    if (!initialize()) return;

    requestAnimationFrame(function () {
      fit();
      terminal.focus();
    });
  }

  function clear() {
    if (!terminal) return;

    terminal.clear();
    terminal.writeln("\x1b[36mAIRA TERMINAL\x1b[0m");
    writePrompt();
  }

  window.AiraTerminalUI = {
    activate: activate,
    fit: fit,
    clear: clear
  };

  window.addEventListener("resize", fit);

  document.addEventListener("DOMContentLoaded", initialize);
})();
