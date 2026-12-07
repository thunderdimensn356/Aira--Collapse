"use strict";

const AIRA = {
    initialized: false,

    init() {
        if (this.initialized) return;
        this.initialized = true;

        this.setStatus("ONLINE");
        this.setMessage("Hello. I'm AIRA. Systems are ready.");

        console.log("AIRA COLLAPS initialized successfully.");
    },

    setStatus(value) {
        const status = document.getElementById("status");
        if (status) status.textContent = value;
    },

    setMessage(value) {
        const message = document.getElementById("message");
        if (message) message.textContent = value;
    }
};

document.addEventListener("DOMContentLoaded", () => {
    AIRA.init();
});

document.addEventListener("deviceready", () => {
    AIRA.setStatus("DEVICE CONNECTED");
    console.log("Cordova device ready.");
}, false);
