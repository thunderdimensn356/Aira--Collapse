(function () {
  "use strict";

  var menuButton = document.getElementById("menuButton");
  var drawer = document.getElementById("drawer");
  var scrim = document.getElementById("scrim");
  var toast = document.getElementById("toast");
  var toastTimer = null;

  function openDrawer() {
    drawer.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    menuButton.setAttribute("aria-expanded", "true");
    scrim.hidden = false;
  }

  function closeDrawer() {
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
    menuButton.setAttribute("aria-expanded", "false");
    scrim.hidden = true;
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove("show");
    }, 1700);
  }

  menuButton.addEventListener("click", function () {
    if (drawer.classList.contains("open")) closeDrawer();
    else openDrawer();
  });

  scrim.addEventListener("click", closeDrawer);

  function showView(view) {
    var chatPanel = document.querySelector(".chat-panel");
    var terminalScreen = document.getElementById("airaTerminalScreen");

    if (view === "Settings" && window.AiraSettings) {
      window.AiraSettings.open();
      return;
    }
    if (window.AiraAce) window.AiraAce.show(view === "Home");
    if (window.AiraWorkspace) window.AiraWorkspace.toggle(view === "Workspace");
    if (view === "Workspace") {
      chatPanel.style.display = "none";
      chatPanel.setAttribute("aria-hidden", "true");
      terminalScreen.classList.remove("active");
      terminalScreen.setAttribute("aria-hidden", "true");
      return;
    }

    if (view === "Home") {
      chatPanel.style.display = "";
      chatPanel.setAttribute("aria-hidden", "false");
      terminalScreen.classList.remove("active");
      terminalScreen.setAttribute("aria-hidden", "true");
      return;
    }

    if (view === "Terminal") {
      chatPanel.style.display = "none";
      chatPanel.setAttribute("aria-hidden", "true");
      terminalScreen.classList.add("active");
      terminalScreen.setAttribute("aria-hidden", "false");

      if (window.AiraTerminalUI) {
        window.AiraTerminalUI.activate();
      }
      return;
    }

    showToast(view + " module will be built next.");
  }

  window.AiraApp = { showView: showView };

  drawer.addEventListener("click", function (event) {
    var item = event.target.closest("[data-view]");
    if (!item) return;

    drawer.querySelectorAll(".drawer-item").forEach(function (button) {
      button.classList.toggle("active", button === item);
    });

    var view = item.getAttribute("data-view");
    closeDrawer();
    showView(view);
  });

  var terminalClear = document.getElementById("airaTerminalClear");

  if (terminalClear) {
    terminalClear.addEventListener("click", function () {
      if (window.AiraTerminalUI) {
        window.AiraTerminalUI.clear();
      }
    });
  }

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeDrawer();
  });

  document.addEventListener("backbutton", function (event) {
    if (drawer.classList.contains("open")) {
      event.preventDefault();
      closeDrawer();
    }
  }, false);
})();
