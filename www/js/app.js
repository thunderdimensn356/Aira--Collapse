"use strict";

const AIRA = {
    initialized: false,

    init() {
        if (this.initialized) return;
        this.initialized = true;

        this.setStatus("ONLINE");
        this.setMessage("Hello. I'm AIRA. Systems are ready.");

        this.initNavigation();
        this.initApiSettings();

        console.log("AIRA COLLAPS initialized successfully.");
    },

    setStatus(value) {
        const status = document.getElementById("status");
        if (status) status.textContent = value;
    },

    setMessage(value) {
        const message = document.getElementById("message");
        if (message) message.textContent = value;
    },

    initNavigation() {
        const menuButton = document.getElementById("menuButton");
        const closeDrawer = document.getElementById("closeDrawer");
        const drawerOverlay = document.getElementById("drawerOverlay");
        const settingsButton = document.getElementById("settingsButton");
        const backFromSettings = document.getElementById("backFromSettings");
        const settingsPanel = document.getElementById("settingsPanel");

        if (
            !menuButton ||
            !closeDrawer ||
            !drawerOverlay ||
            !settingsButton ||
            !backFromSettings ||
            !settingsPanel
        ) {
            console.error("AIRA navigation elements are missing.");
            return;
        }

        menuButton.addEventListener("click", () => this.openDrawer());
        closeDrawer.addEventListener("click", () => this.closeDrawer());
        drawerOverlay.addEventListener("click", () => this.closeDrawer());

        settingsButton.addEventListener("click", () => {
            this.closeDrawer();
            this.openSettings();
        });

        backFromSettings.addEventListener("click", () => {
            this.closeSettings();
        });

        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                if (settingsPanel.classList.contains("active")) {
                    this.closeSettings();
                } else {
                    this.closeDrawer();
                }
            }
        });

        document.addEventListener("backbutton", (event) => {
            if (settingsPanel.classList.contains("active")) {
                event.preventDefault();
                this.closeSettings();
                return;
            }

            if (document.body.classList.contains("drawer-open")) {
                event.preventDefault();
                this.closeDrawer();
            }
        }, false);
    },

    initApiSettings() {
        const keyInput = document.getElementById("geminiApiKey");
        const toggleButton = document.getElementById("toggleApiKey");
        const saveButton = document.getElementById("saveApiKey");
        const testButton = document.getElementById("testGemini");
        const apiStatus = document.getElementById("apiStatus");

        if (!keyInput || !toggleButton || !saveButton ||
            !testButton || !apiStatus) {
            console.error("AIRA API settings elements are missing.");
            return;
        }

        toggleButton.addEventListener("click", () => {
            const isHidden = keyInput.type === "password";
            keyInput.type = isHidden ? "text" : "password";
            toggleButton.textContent = isHidden ? "HIDE" : "SHOW";
        });

        saveButton.addEventListener("click", () => {
            const key = keyInput.value.trim();

            if (!key) {
                apiStatus.textContent = "Enter your API key first.";
                return;
            }

            if (!window.AIRAGemini) {
                apiStatus.textContent = "Gemini module is not loaded.";
                return;
            }

            AIRAGemini.setApiKey(key);
            keyInput.value = "";
            apiStatus.textContent =
                "Key stored in memory for this session.";
        });

        testButton.addEventListener("click", async () => {
            if (!window.AIRAGemini) {
                apiStatus.textContent = "Gemini module is not loaded.";
                return;
            }

            if (!AIRAGemini.hasApiKey()) {
                apiStatus.textContent = "Save an API key first.";
                return;
            }

            testButton.disabled = true;
            apiStatus.textContent = "Testing Gemini connection...";

            try {
                const result = await AIRAGemini.testConnection();
                apiStatus.textContent = result
                    ? "Gemini connection successful."
                    : "Connection test failed. Check the API key.";
            } catch (error) {
                console.error("Gemini test error:", error);
                apiStatus.textContent = "Connection failed. Check network and API key.";
            } finally {
                testButton.disabled = false;
            }
        });
    },

    openDrawer() {
        document.body.classList.add("drawer-open");

        const menuButton = document.getElementById("menuButton");
        if (menuButton) {
            menuButton.setAttribute("aria-expanded", "true");
        }
    },

    closeDrawer() {
        document.body.classList.remove("drawer-open");

        const menuButton = document.getElementById("menuButton");
        if (menuButton) {
            menuButton.setAttribute("aria-expanded", "false");
        }
    },

    openSettings() {
        const panel = document.getElementById("settingsPanel");

        if (panel) {
            panel.classList.add("active");
            panel.setAttribute("aria-hidden", "false");
        }
    },

    closeSettings() {
        const panel = document.getElementById("settingsPanel");

        if (panel) {
            panel.classList.remove("active");
            panel.setAttribute("aria-hidden", "true");
        }
    }
};

document.addEventListener("DOMContentLoaded", () => {
    AIRA.init();
});

document.addEventListener("deviceready", () => {
    AIRA.setStatus("DEVICE CONNECTED");
    console.log("Cordova device ready.");
}, false);
