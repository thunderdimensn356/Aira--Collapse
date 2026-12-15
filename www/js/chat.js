(function () {
  const input = document.getElementById('chat-input');
  const send = document.getElementById('send-btn');
  const messages = document.getElementById('chat-messages');

  if (!input || !send || !messages) return;

  const GREETING = "Hi! I'm Aira.";
  const demoReply =
    'My interface is working. The local AI brain is still under development.';
  const TYPE_SPEED = 24;

  let busy = false;

  function scrollBottom() {
    messages.scrollTop = messages.scrollHeight;
  }

  function addUserMessage(text) {
    const row = document.createElement('div');
    row.className = 'chat-message user-message';

    const box = document.createElement('div');
    box.className = 'user-message-box';

    const arrow = document.createElement('span');
    arrow.className = 'arrow';
    arrow.textContent = '>';

    const paragraph = document.createElement('p');
    paragraph.textContent = text;

    box.append(arrow, paragraph);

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

    const cursor = document.createElement('span');
    cursor.className = 'term-cursor';

    row.append(label, paragraph);
    messages.appendChild(row);
    scrollBottom();

    return { paragraph, cursor };
  }

  function typeText(target, text) {
    return new Promise(resolve => {
      let index = 0;
      target.paragraph.appendChild(target.cursor);

      function next() {
        if (index >= text.length) {
          target.cursor.remove();
          resolve();
          return;
        }

        target.cursor.before(text[index++]);
        scrollBottom();
        setTimeout(next, TYPE_SPEED);
      }

      next();
    });
  }

  async function sendMessage() {
    const value = input.value.trim();
    if (!value || busy) return;

    busy = true;
    send.disabled = true;

    addUserMessage(value);
    input.value = '';

    const typing = addTyping();
    await new Promise(resolve => setTimeout(resolve, 850));
    typing.remove();

    await typeText(addAIMessage(), demoReply);

    busy = false;
    send.disabled = false;
    input.focus();
  }

  async function greet() {
    busy = true;
    await new Promise(resolve => setTimeout(resolve, 350));
    await typeText(addAIMessage(), GREETING);
    busy = false;
  }

  send.addEventListener('click', sendMessage);

  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      sendMessage();
    }
  });

  greet();
})();
