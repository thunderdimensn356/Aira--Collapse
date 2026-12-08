"use strict";

window.AIRAGemini = (() => {
    const CONFIG = {
        endpoint: "https://generativelanguage.googleapis.com/v1beta/interactions",
        model: "gemini-3.8-flash"
    };

    let apiKey = "";
    let previousInteractionId = null;

    function extractText(data) {
        if (typeof data.output_text === "string" && data.output_text.trim()) {
            return data.output_text.trim();
        }

        if (Array.isArray(data.steps)) {
            const parts = [];

            for (const step of data.steps) {
                if (step.type !== "model_output" || !Array.isArray(step.content)) {
                    continue;
                }

                for (const item of step.content) {
                    if (item.type === "text" && typeof item.text === "string") {
                        parts.push(item.text);
                    }
                }
            }

            if (parts.length) return parts.join("\n").trim();
        }

        return "";
    }

    async function request(input, continueConversation = false) {
        if (!apiKey) {
            throw new Error("API_KEY_MISSING");
        }

        const body = {
            model: CONFIG.model,
            input: input
        };

        if (continueConversation && previousInteractionId) {
            body.previous_interaction_id = previousInteractionId;
        }

        const response = await fetch(CONFIG.endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey
            },
            body: JSON.stringify(body)
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            const message = data.error && data.error.message
                ? data.error.message
                : "HTTP " + response.status;

            throw new Error(message);
        }

        if (data.status !== "completed") {
            throw new Error("INTERACTION_NOT_COMPLETED");
        }

        const text = extractText(data);

        if (!text) {
            throw new Error("EMPTY_GEMINI_RESPONSE");
        }

        if (continueConversation && data.id) {
            previousInteractionId = data.id;
        }

        return text;
    }

    return Object.freeze({
        setApiKey(key) {
            if (typeof key !== "string" || !key.trim()) {
                throw new Error("INVALID_API_KEY");
            }

            apiKey = key.trim();
            previousInteractionId = null;
        },

        hasApiKey() {
            return apiKey.length > 0;
        },

        clearApiKey() {
            apiKey = "";
            previousInteractionId = null;
        },

        async testConnection() {
            await request("Reply with only the word OK.");
            return true;
        },

        async sendMessage(message) {
            if (typeof message !== "string" || !message.trim()) {
                throw new Error("EMPTY_MESSAGE");
            }

            return await request(message.trim(), true);
        }
    });
})();
