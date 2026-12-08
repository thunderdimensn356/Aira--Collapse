"use strict";

const AIRAChat = {
    messages: [],
    busy: false,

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
            if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                this.send();
            }
        });
    },

    async send() {
        if (this.busy) return;

        const message = this.input.value.trim();
        if (!message) return;

        if (!window.AIRAGemini || !AIRAGemini.hasApiKey()) {
            this.addMessage(
                "aira",
                "Gemini API is not configured. Open Settings and add your API key."
            );
            return;
        }

        this.addMessage("user", message);
        this.input.value = "";
        this.busy = true;
        this.sendButton.disabled = true;

        const typing = this.addMessage("aira", "AIRA is thinking...");

        try {
            const reply = await AIRAGemini.sendMessage(message);
            typing.textContent = reply;
            this.messages.push({ sender: "aira", text: reply });
        } catch (error) {
            console.error("AIRA chat error:", error);

            typing.textContent =
                "I couldn't get a response. Check your connection and API settings, then try again.";
        } finally {
            this.busy = false;
            this.sendButton.disabled = false;
            this.input.focus();
            this.container.scrollTop = this.container.scrollHeight;
        }
    },

    addMessage(sender, text) {
        const bubble = document.createElement("div");
        bubble.className = "chat-message " + sender;
        bubble.textContent = text;

        this.container.appendChild(bubble);
        this.container.scrollTop = this.container.scrollHeight;

        this.messages.push({ sender, text });

        return bubble;
    }
};

document.addEventListener("DOMContentLoaded", () => {
    AIRAChat.init();
});
