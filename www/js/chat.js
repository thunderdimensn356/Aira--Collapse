"use strict";

const AIRAChat = {
    messages: [],

    init() {
        this.input = document.getElementById("chatInput");
        this.sendButton = document.getElementById("sendButton");
        this.container = document.getElementById("chatMessages");

        if (!this.input || !this.sendButton || !this.container) {
            console.error("AIRA Chat elements not found.");
            return;
        }

        this.sendButton.addEventListener("click", () => this.send());

        this.input.addEventListener("keydown", (event) => {
            if (event.key === "Enter") this.send();
        });
    },

    send() {
        const message = this.input.value.trim();
        if (!message) return;

        this.addMessage("user", message);
        this.input.value = "";

        this.addMessage("aira", "Message received. AI connection is not configured yet.");
    },

    addMessage(sender, text) {
        const bubble = document.createElement("div");
        bubble.className = "chat-message " + sender;
        bubble.textContent = text;

        this.container.appendChild(bubble);
        this.container.scrollTop = this.container.scrollHeight;

        this.messages.push({ sender, text });
    }
};

document.addEventListener("DOMContentLoaded", () => {
    AIRAChat.init();
});
