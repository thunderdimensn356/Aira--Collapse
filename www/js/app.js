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

  drawer.addEventListener("click", function (event) {
    var item = event.target.closest("[data-view]");
    if (!item) return;

    drawer.querySelectorAll(".drawer-item").forEach(function (button) {
      button.classList.toggle("active", button === item);
    });

    var view = item.getAttribute("data-view");
    closeDrawer();

    if (view !== "Home") {
      showToast(view + " module will be built next.");
    }
  });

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
