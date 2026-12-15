#!/data/data/com.termux/files/usr/bin/bash
set -e

cd "$(dirname "$0")"

echo "================================"
echo "       AIRA CHAT INSTALLER"
echo "================================"

# Check required HTML elements
for item in 'id="chat-messages"' 'id="chat-input"' 'id="send-btn"' 'js/chat.js'; do
  if ! grep -q "$item" www/index.html; then
    echo "ERROR: Required HTML element missing: $item"
    exit 1
  fi
done

# Backup current files
BACKUP="backups/setup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP"
cp www/js/chat.js "$BACKUP/chat.js"
cp www/css/style.css "$BACKUP/style.css"

echo "[1/4] Updating chat engine..."

cat > www/js/chat.js <<'CHATJS'
(function () {
  const input = document.getElementById('chat-input');
  const send = document.getElementById('send-btn');
  const messages = document.getElementById('chat-messages');

  if (!input || !send || !messages) return;

  const demoReply =
    'My interface is working. The local AI brain is still under development.';

  let busy = false;

  function scrollBottom() {
    messages.scrollTop = messages.scrollHeight;
  }

  function addUserMessage(text) {
    const row = document.createElement('div');
    row.className = 'chat-message user-message';

    const box = document.createElement('button');
    box.type = 'button';
    box.className = 'message-content user-message-box collapsed';

    const label = document.createElement('small');
    label.textContent = 'YOU';

    const paragraph = document.createElement('p');
    paragraph.textContent = text;

    box.append(label, paragraph);

    box.addEventListener('click', () => {
      box.classList.toggle('collapsed');
      box.classList.toggle('expanded');
    });

    row.appendChild(box);
    messages.appendChild(row);
    scrollBottom();
  }

  function addTyping() {
    const row = document.createElement('div');
    row.className = 'chat-message ai-message typing-message';

    const label = document.createElement('small');
    label.textContent = 'AIRA · PROCESSING';

    const dots = document.createElement('div');
    dots.className = 'typing-dots';

    for (let i = 0; i < 3; i++) {
      dots.appendChild(document.createElement('span'));
    }

    row.append(label, dots);
    messages.appendChild(row);
    scrollBottom();

    return row;
  }

  function addAIMessage() {
    const row = document.createElement('div');
    row.className = 'chat-message ai-message';

    const label = document.createElement('small');
    label.textContent = 'AIRA';

    const paragraph = document.createElement('p');
    paragraph.className = 'ai-response-text';

    row.append(label, paragraph);
    messages.appendChild(row);
    scrollBottom();

    return paragraph;
  }

  function typeText(element, text) {
    return new Promise(resolve => {
      let index = 0;

      function next() {
        if (index >= text.length) {
          resolve();
          return;
        }

        element.textContent += text[index++];
        scrollBottom();
        setTimeout(next, 24);
      }

      next();
    });
  }

  async function sendMessage() {
    const value = input.value.trim();
    if (!value || busy) return;

    busy = true;
    send.disabled = true;

    const welcome = messages.querySelector('.chat-welcome');
    if (welcome) welcome.remove();

    addUserMessage(value);
    input.value = '';

    const typing = addTyping();
    await new Promise(resolve => setTimeout(resolve, 850));
    typing.remove();

    const response = addAIMessage();
    await typeText(response, demoReply);

    busy = false;
    send.disabled = false;
    input.focus();
  }

  send.addEventListener('click', sendMessage);

  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      sendMessage();
    }
  });
})();
CHATJS

echo "[2/4] Installing terminal appearance..."

if ! grep -q 'AIRA SETUP TERMINAL V1' www/css/style.css; then
cat >> www/css/style.css <<'CSS'

/* AIRA SETUP TERMINAL V1 */

.workspace {
  display: flex;
  flex-direction: column;
  min-height: calc(100vh - 64px);
  overflow: hidden;
}

.chat-panel {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 450px;
  margin: 14px;
  padding: 18px;
  gap: 14px;
  border: 1px solid #29332b;
  border-radius: 12px;
  background: #101310;
  box-shadow: 0 8px 30px rgba(0,0,0,.08);
}

.chat-panel::before {
  content: "●  AIRA LIVE CONSOLE  /  SESSION ACTIVE";
  display: block;
  padding-bottom: 14px;
  border-bottom: 1px solid #29332b;
  color: #78d88b;
  font: 11px monospace;
  letter-spacing: 1px;
}

.chat-messages {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 18px 8px;
  font-family: monospace;
}

.chat-message {
  display: flex;
  flex-direction: column;
  align-self: stretch;
  gap: 6px;
  max-width: 100%;
  animation: airaMessageIn .25s ease-out;
}

.user-message {
  align-items: flex-end;
}

.ai-message {
  align-items: flex-start;
  color: #8ee6a0;
}

.user-message-box {
  width: auto;
  max-width: 75%;
  padding: 11px 14px;
  text-align: left;
  cursor: pointer;
  color: #ffaaaa;
  background: #351719;
  border: 1px solid #a84444;
  border-radius: 7px;
  font-family: monospace;
}

.user-message-box p {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.user-message-box.collapsed p {
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.user-message-box.expanded p {
  display: block;
}

.message-content small,
.chat-message > small {
  display: block;
  margin-bottom: 7px;
  font: 700 10px monospace;
  letter-spacing: 1px;
  opacity: .75;
}

.ai-message > small {
  color: #73c986;
}

.ai-response-text {
  margin: 0;
  color: #8ee6a0;
  font: 14px/1.7 monospace;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.typing-dots {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 20px;
}

.typing-dots span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #65e881;
  animation: airaTyping 1s infinite ease-in-out;
}

.typing-dots span:nth-child(2) {
  animation-delay: .15s;
}

.typing-dots span:nth-child(3) {
  animation-delay: .3s;
}

.chat-welcome {
  margin: auto;
  text-align: center;
  color: #9eb4a1;
}

.chat-welcome h2 {
  color: #d9e9dc;
}

.welcome-mark {
  display: none;
}

.chat-composer {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px 10px 9px 15px;
  border: 1px solid #38483a;
  border-radius: 8px;
  background: #171d18;
}

#chat-input {
  flex: 1;
  min-width: 0;
  padding: 10px 0;
  border: 0;
  outline: none;
  color: #e0eee2;
  background: transparent;
  font: 14px monospace;
}

#chat-input::placeholder {
  color: #829184;
}

#send-btn {
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: 7px;
  background: #285d35;
  color: #c8ffd2;
  font-size: 23px;
}

#send-btn:disabled {
  opacity: .5;
}

@keyframes airaTyping {
  0%, 60%, 100% {
    transform: translateY(0);
    opacity: .3;
  }
  30% {
    transform: translateY(-6px);
    opacity: 1;
  }
}

@keyframes airaMessageIn {
  from { opacity: 0; transform: translateY(7px); }
  to { opacity: 1; transform: translateY(0); }
}

CSS
fi

echo "[3/4] Checking JavaScript..."
node --check www/js/chat.js

echo "[4/4] Installation complete!"
echo "Backup saved at: $BACKUP"
echo "Refresh your AIRA browser page to test."
