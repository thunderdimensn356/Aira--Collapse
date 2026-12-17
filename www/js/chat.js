(function () {
  "use strict";

  document.addEventListener("deviceready", function () {
    const input = document.getElementById("chat-input");
    const send = document.getElementById("send-btn");
    const messages = document.getElementById("chat-messages");

    if (!input || !send || !messages) return;

    const GREETING = "Hi! I'm Aira.";
    const TYPE_SPEED = 24;

    let busy = false;
    let initialized = false;

    function scrollBottom() {
      messages.scrollTop = messages.scrollHeight;
    }

    function addUserMessage(text) {
      const row = document.createElement("div");
      row.className = "chat-message user-message";

      const box = document.createElement("div");
      box.className = "user-message-box";

      const arrow = document.createElement("span");
      arrow.className = "arrow";
      arrow.textContent = ">";

      const paragraph = document.createElement("p");
      paragraph.textContent = text;

      box.append(arrow, paragraph);
      row.appendChild(box);
      messages.appendChild(row);
      scrollBottom();
    }

    function addTyping() {
      const row = document.createElement("div");
      row.className = "chat-message ai-message typing-message";

      const label = document.createElement("small");
      label.textContent = "AIRA · PROCESSING";

      const dots = document.createElement("div");
      dots.className = "typing-dots";

      for (let i = 0; i < 3; i++) {
        dots.appendChild(document.createElement("span"));
      }

      row.append(label, dots);
      messages.appendChild(row);
      scrollBottom();

      return row;
    }

    function addAIMessage() {
      const row = document.createElement("div");
      row.className = "chat-message ai-message";

      const label = document.createElement("small");
      label.textContent = "AIRA";

      const paragraph = document.createElement("p");
      paragraph.className = "ai-response-text";

      row.append(label, paragraph);
      messages.appendChild(row);
      scrollBottom();

      return paragraph;
    }

    function typeText(target, text) {
      return new Promise(resolve => {
        let index = 0;

        function next() {
          if (index >= text.length) {
            resolve();
            return;
          }

          target.append(document.createTextNode(text[index++]));
          scrollBottom();
          setTimeout(next, TYPE_SPEED);
        }

        next();
      });
    }

    function initializeModel() {
      return new Promise((resolve, reject) => {
        if (initialized) {
          resolve();
          return;
        }

        AiraLiteRTLM.initialize(
          function () {
            initialized = true;
            resolve();
          },
          function (error) {
            const reason = String(error || "");

            if (!reason.includes("Select a model before initialization")) {
              reject(reason || "Model initialization failed.");
              return;
            }

            AiraLiteRTLM.selectModel(
              function () {
                AiraLiteRTLM.initialize(
                  function () {
                    initialized = true;
                    resolve();
                  },
                  function (initError) {
                    reject(String(initError || "Model initialization failed."));
                  }
                );
              },
              function (pickerError) {
                reject(String(pickerError || "Model selection cancelled."));
              }
            );
          }
        );
      });
    }

    function generateResponse(prompt, target, typing) {
      return new Promise((resolve, reject) => {
        let completed = false;

        AiraLiteRTLM.sendMessage(
          prompt,
          function (chunk) {
            if (chunk === "") {
              completed = true;
              typing.remove();
              resolve();
              return;
            }

            if (chunk !== null && chunk !== undefined) {
              target.appendChild(
                document.createTextNode(String(chunk))
              );
              scrollBottom();
            }
          },
          function (error) {
            if (!completed) {
              typing.remove();
              reject(String(error || "Generation failed."));
            }
          }
        );
      });
    }

    async function sendMessage() {
      const value = input.value.trim();
      if (!value || busy) return;

      busy = true;
      send.disabled = true;

      addUserMessage(value);
      input.value = "";

      const typing = addTyping();

      try {
        await initializeModel();

        const response = addAIMessage();
        await generateResponse(value, response, typing);

      } catch (error) {
        typing.remove();

        const response = addAIMessage();
        await typeText(
          response,
          "Error: " + String(error)
        );
      }

      busy = false;
      send.disabled = false;
      input.focus();
    }

    async function greet() {
      const response = addAIMessage();
      await typeText(response, GREETING);
    }

    send.addEventListener("click", sendMessage);

    input.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        sendMessage();
      }
    });

    greet();

  }, false);
})();
